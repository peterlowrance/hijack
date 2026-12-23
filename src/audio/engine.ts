// The sound engine: raw Web Audio. Buses into one limiter, positional one-shots
// with priorities and limits, keyed loops, slow-motion pitch, ducking and the
// muffled world outside a titan hull.
//
//   sfx world ─ muffle ─┐
//   sfx self  ──────────┴─ sfx duck ─ sfx volume ─┐
//   music ─ music duck ─ slow-mo filter ─ volume ─┼─ limiter ─ soft clip ─ out
//   voice ─ radio filter ─ voice volume ──────────┤
//   ui ───────────────────────────────────────────┘

import { createSeededRandom } from '../game/random';
import { filesFor, SFX, type SfxDef, type SfxId } from './sfx-table';
import { hear, type Ears, type Heard, type Point } from './spatial';
import { VoiceLimiter, type Voice } from './voices';

export type Bus = 'music' | 'sfx' | 'voice';

export interface PlayOptions {
  /** World position. Leave out for the player's own sounds. */
  at?: Point;
  gain?: number;
  /** Playback rate: 1 is as recorded. */
  pitch?: number;
  delay?: number;
  /** Seconds of the recording: where to come in, and where to stop short. */
  from?: number;
  until?: number;
}

export interface LoopOptions { at?: Point; gain?: number; pitch?: number }

interface Live extends Voice {
  def: SfxDef;
  src: AudioBufferSourceNode;
  amp: GainNode;
  lowpass: BiquadFilterNode | null;
  panner: StereoPannerNode | null;
  base: number;
  gain: number;
  at: Point | null;
}

interface Loop {
  id: SfxId;
  src: AudioBufferSourceNode;
  amp: GainNode;
  lowpass: BiquadFilterNode | null;
  panner: StereoPannerNode | null;
  gain: number;
  pitch: number;
  at: Point | null;
  /** Last values sent to the graph, so unchanged loops schedule nothing. */
  sent: [number, number, number, number];
}

const db = (d: number) => 10 ** (d / 20);
/** Semitones per steal in the chain. */
const CHAIN_STEP = 2;
const MAX_LOOPS = 12;

export class AudioEngine {
  readonly ctx: BaseAudioContext;
  /** Where the music player connects. */
  readonly musicInput: GainNode;
  /** Where crew lines connect: through the radio filter. */
  readonly voiceInput: BiquadFilterNode;

  private buffers = new Map<string, AudioBuffer>();
  private limiter = new VoiceLimiter<Live>(32);
  private loops = new Map<string, Loop>();
  private ears: Ears = { x: 0, y: 0, z: 0, fx: 0, fz: 1 };
  private heard: Heard = { gain: 1, pan: 0, cutoff: 20000 };
  private random = createSeededRandom(7);
  private variant = new Map<SfxId, number>();
  private timeScale = 1;
  private rate = 1;
  private inTitan = false;
  private ducks: Record<Bus, { db: number; until: number }> = {
    music: { db: 0, until: 0 }, sfx: { db: 0, until: 0 }, voice: { db: 0, until: 0 },
  };

  private master: GainNode;
  private world: BiquadFilterNode;
  private worldGain: GainNode;
  private self: GainNode;
  private uiBus: GainNode;
  private duckNode: Record<Bus, GainNode>;
  private volume: Record<Bus, GainNode>;
  private musicDull: BiquadFilterNode;

  /** Pass an OfflineAudioContext to render and measure the mix. */
  constructor(ctx: BaseAudioContext = new AudioContext({ latencyHint: 'interactive' })) {
    this.ctx = ctx;
    const gain = (to: AudioNode, value = 1) => {
      const g = ctx.createGain();
      g.gain.value = value;
      g.connect(to);
      return g;
    };
    const filter = (type: BiquadFilterType, f: number, to: AudioNode, q = 0.5) => {
      const n = ctx.createBiquadFilter();
      n.type = type;
      n.frequency.value = f;
      n.Q.value = q;
      n.connect(to);
      return n;
    };

    // Soft clip after the compressor: its attack lets the first millisecond of a blast through.
    const clip = ctx.createWaveShaper();
    const curve = new Float32Array(2049);
    for (let i = 0; i < curve.length; i++) {
      const x = i / 1024 - 1, a = Math.abs(x);
      curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28));
    }
    clip.curve = curve;
    clip.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -8;
    comp.knee.value = 4;
    comp.ratio.value = 16;
    comp.attack.value = 0.002;
    comp.release.value = 0.16;
    // The node adds make-up gain of its own; take it back out.
    const trim = gain(clip, db(-1.5));
    comp.connect(trim);
    this.master = gain(comp, 0.9);

    this.volume = { music: gain(this.master, 0.7), sfx: gain(this.master, 1), voice: gain(this.master, 1) };
    this.musicDull = filter('lowpass', 20000, this.volume.music);
    this.duckNode = { music: gain(this.musicDull), sfx: gain(this.volume.sfx), voice: gain(this.volume.voice) };
    this.musicInput = gain(this.duckNode.music);
    const presence = filter('peaking', 1800, this.duckNode.voice, 0.9);
    presence.gain.value = 4;
    this.voiceInput = filter('highpass', 260, filter('lowpass', 5200, presence));
    this.worldGain = gain(this.duckNode.sfx);
    this.world = filter('lowpass', 20000, this.worldGain);
    this.self = gain(this.duckNode.sfx);
    this.uiBus = gain(this.master);
  }

  /** Call from the first click or key press: browsers start audio suspended. */
  unlock(): Promise<void> {
    const ctx = this.ctx as AudioContext;
    return ctx.state === 'suspended' && ctx.resume ? ctx.resume() : Promise.resolve();
  }

  /** Fetch and decode the whole bank (under 3 MB). Returns the files that failed. */
  async load(base = 'audio/sfx/'): Promise<string[]> {
    const bank: Record<string, { file: string }> = await (await fetch(`${base}bank.json`)).json();
    const failed: string[] = [];
    const names = [...new Set((Object.keys(SFX) as SfxId[]).flatMap(filesFor))];
    await Promise.all(names.map(async (name) => {
      try {
        const res = await fetch(base + bank[name].file);
        if (!res.ok) throw new Error(String(res.status));
        this.buffers.set(name, await this.ctx.decodeAudioData(await res.arrayBuffer()));
      } catch {
        failed.push(name);
      }
    }));
    if (failed.length) console.warn(`sound bank: ${failed.length} missing: ${failed.join(', ')}`);
    return failed;
  }

  // --- listener, world state ------------------------------------------------

  /** Once per frame, with the camera position and its forward direction. */
  listener(pos: Point, forward: Point): void {
    const n = Math.hypot(forward.x, forward.z);
    const e = this.ears;
    e.x = pos.x; e.y = pos.y; e.z = pos.z;
    // Looking straight up or down keeps the last heading.
    if (n > 0.05) { e.fx = forward.x / n; e.fz = forward.z / n; }
    this.limiter.prune(this.ctx.currentTime);
    for (const v of this.limiter.voices) if (v.at && v.panner) this.place(v, v.def, v.at, v.gain);
    for (const l of this.loops.values()) this.updateLoop(l);
  }

  /** Slow motion drops the pitch of the world. Interface sounds and music keep theirs. */
  setTimeScale(scale: number): void {
    if (scale === this.timeScale) return;
    this.timeScale = scale;
    const rate = scale >= 1 ? 1 : Math.max(0.45, Math.sqrt(scale));
    const change = rate / this.rate;
    this.rate = rate;
    const now = this.ctx.currentTime;
    for (const v of this.limiter.voices) {
      if (v.def.ui) continue;
      v.src.playbackRate.setTargetAtTime(v.base * rate, now, 0.05);
      v.end = now + Math.max(0, v.end - now) / change;
    }
    for (const l of this.loops.values()) this.updateLoop(l);
    this.musicDull.frequency.setTargetAtTime(scale >= 1 ? 20000 : 1600, now, 0.08);
  }

  /** Inside a titan the outside world is muffled; your machine and warnings are not. */
  setInTitan(inside: boolean): void {
    if (inside === this.inTitan) return;
    this.inTitan = inside;
    const now = this.ctx.currentTime;
    this.world.frequency.setTargetAtTime(inside ? 900 : 20000, now, 0.12);
    this.worldGain.gain.setTargetAtTime(inside ? 0.8 : 1, now, 0.12);
    if (inside) this.loop('hull', 'titan_hum');
    else this.stopLoop('hull');
  }

  /** Volumes from the settings screen, 0..1. `sfx` also covers interface sounds. */
  setVolume(bus: Bus, v: number): void {
    const now = this.ctx.currentTime;
    this.volume[bus].gain.setTargetAtTime(v * (bus === 'music' ? 0.7 : 1), now, 0.03);
    if (bus === 'sfx') this.uiBus.gain.setTargetAtTime(v, now, 0.03);
  }

  /** Dip a bus by `decibels` (negative) for `seconds`. Overlapping dips keep the deepest. */
  duck(bus: Bus, decibels: number, seconds: number): void {
    const now = this.ctx.currentTime;
    const d = this.ducks[bus];
    const active = now < d.until;
    d.db = active ? Math.min(d.db, decibels) : decibels;
    d.until = Math.max(active ? d.until : 0, now + seconds);
    const g = this.duckNode[bus].gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(db(d.db), now, 0.04);
    g.setTargetAtTime(1, d.until, 0.2);
  }

  // --- one-shots ------------------------------------------------------------

  /** Returns false when the voice limits dropped it (or the bank is not loaded). */
  play(id: SfxId, o: PlayOptions = {}): boolean {
    const def: SfxDef = SFX[id];
    let name: string = def.file ?? id;
    if (def.variants > 1) {
      const n = ((this.variant.get(id) ?? 0) % def.variants) + 1;
      this.variant.set(id, n);
      name = `${id}_${n}`;
    }
    const buffer = this.buffers.get(name);
    if (!buffer) return false;
    const clock = this.ctx.currentTime, now = clock + (o.delay ?? 0);
    const gain = o.gain ?? 1;
    let level = gain;
    if (o.at) {
      level *= hear(this.ears, o.at, def.ref, def.clear, this.heard).gain;
      if (level < 0.02) return false;
    }
    const replaced = this.limiter.admit(clock, id, def.p, level, def.max, def.gap, now);
    if (replaced === false) return false;
    if (replaced) this.cut(replaced);

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const base = (o.pitch ?? 1) * (1 + (this.random() * 2 - 1) * def.jitter);
    const rate = def.ui ? 1 : this.rate;
    src.playbackRate.value = base * rate;
    const amp = this.ctx.createGain();
    const v: Live = {
      id, def, priority: def.p, level, start: now, end: now + ((o.until ?? buffer.duration) - (o.from ?? 0)) / (base * rate),
      src, amp, lowpass: null, panner: null, base, gain, at: null,
    };
    let out: AudioNode = def.ui ? this.uiBus : def.clear || !o.at ? this.self : this.world;
    if (o.at) {
      v.at = { x: o.at.x, y: o.at.y, z: o.at.z };
      v.panner = this.ctx.createStereoPanner();
      v.panner.connect(out);
      v.lowpass = this.ctx.createBiquadFilter();
      v.lowpass.Q.value = 0.5;
      v.lowpass.connect(v.panner);
      out = v.lowpass;
      amp.gain.value = level;
      v.panner.pan.value = this.heard.pan;
      v.lowpass.frequency.value = this.heard.cutoff;
    } else amp.gain.value = gain;
    amp.connect(out);
    src.connect(amp);
    src.onended = () => {
      this.limiter.remove(v);
      amp.disconnect();
      v.lowpass?.disconnect();
      v.panner?.disconnect();
    };
    src.start(now, o.from ?? 0, (o.until ?? buffer.duration) - (o.from ?? 0));
    this.limiter.add(v);
    if (def.duck) this.duck('music', def.duck[0], def.duck[1]);
    return true;
  }

  /** Cut your own ringing copies of one sound, booked ones too: a draw let go early. */
  stop(id: SfxId): void {
    for (let i = this.limiter.voices.length - 1; i >= 0; i--) {
      const v = this.limiter.voices[i];
      if (v.id === id && !v.at) this.cut(v);
    }
  }

  /** Metres from the listener. */
  distance(p: Point): number {
    return Math.hypot(p.x - this.ears.x, p.y - this.ears.y, p.z - this.ears.z);
  }

  /** Fade a voice out fast so stealing it does not click. */
  private cut(v: Live): void {
    const now = this.ctx.currentTime;
    v.amp.gain.cancelScheduledValues(now);
    v.amp.gain.setTargetAtTime(0, now, 0.008);
    v.src.stop(now + 0.05);
    this.limiter.remove(v);
  }

  private place(v: Live, def: SfxDef, at: Point, gain: number): void {
    const h = hear(this.ears, at, def.ref, def.clear, this.heard);
    const now = this.ctx.currentTime;
    // Future voices already have their values; only live ones follow the head.
    if (v.start > now) return;
    v.level = gain * h.gain;
    v.amp.gain.setTargetAtTime(v.level, now, 0.03);
    v.panner!.pan.setTargetAtTime(h.pan, now, 0.03);
    v.lowpass!.frequency.setTargetAtTime(h.cutoff, now, 0.03);
  }

  // --- loops ----------------------------------------------------------------

  /**
   * Start or update a continuous sound. `key` names the source ('flame:7'), so
   * call it as often as you like; end it with stopLoop(key).
   */
  loop(key: string, id: SfxId, o: LoopOptions = {}): void {
    let l = this.loops.get(key);
    if (l && l.id !== id) { this.stopLoop(key); l = undefined; }
    if (!l) {
      const buffer = this.buffers.get(id);
      // The cap is for the world: your own machine and alarms always start.
      if (!buffer || (o.at && this.loops.size >= MAX_LOOPS)) return;
      const def: SfxDef = SFX[id];
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.playbackRate.value = (o.pitch ?? 1) * this.rate;
      const amp = this.ctx.createGain();
      amp.gain.value = 0;
      src.connect(amp);
      let lowpass: BiquadFilterNode | null = null;
      let panner: StereoPannerNode | null = null;
      if (o.at) {
        lowpass = this.ctx.createBiquadFilter();
        lowpass.Q.value = 0.5;
        panner = this.ctx.createStereoPanner();
        amp.connect(lowpass);
        lowpass.connect(panner);
        panner.connect(def.clear ? this.self : this.world);
      } else amp.connect(this.self);
      src.start();
      l = { id, src, amp, lowpass, panner, gain: 1, pitch: 1, at: null, sent: [-1, 0, 20000, 0] };
      this.loops.set(key, l);
    }
    l.gain = o.gain ?? 1;
    l.pitch = o.pitch ?? 1;
    if (o.at) {
      if (l.at) { l.at.x = o.at.x; l.at.y = o.at.y; l.at.z = o.at.z; } else l.at = { x: o.at.x, y: o.at.y, z: o.at.z };
    }
    this.updateLoop(l);
  }

  stopLoop(key: string, fade = 0.08): void {
    const l = this.loops.get(key);
    if (!l) return;
    this.loops.delete(key);
    const now = this.ctx.currentTime;
    l.amp.gain.cancelScheduledValues(now);
    l.amp.gain.setTargetAtTime(0, now, fade / 4);
    l.src.stop(now + fade * 2);
    l.src.onended = () => { l.amp.disconnect(); l.lowpass?.disconnect(); l.panner?.disconnect(); };
  }

  /** Room change, death or quit: silence everything that is still ringing. */
  stopAll(): void {
    for (const key of [...this.loops.keys()]) this.stopLoop(key);
    for (const v of [...this.limiter.voices]) this.cut(v);
    this.inTitan = false;
    this.world.frequency.value = 20000;
    this.worldGain.gain.value = 1;
    this.setTimeScale(1);
  }

  private updateLoop(l: Loop): void {
    let gain = l.gain, pan = 0, cutoff = 20000;
    if (l.at && l.panner) {
      const h = hear(this.ears, l.at, SFX[l.id].ref, SFX[l.id].clear, this.heard);
      gain *= h.gain; pan = h.pan; cutoff = h.cutoff;
    }
    const rate = l.pitch * this.rate;
    const s = l.sent;
    const now = this.ctx.currentTime;
    if (Math.abs(gain - s[0]) > 0.01) { l.amp.gain.setTargetAtTime(gain, now, 0.03); s[0] = gain; }
    if (Math.abs(rate - s[3]) > 0.005) { l.src.playbackRate.setTargetAtTime(rate, now, 0.05); s[3] = rate; }
    if (!l.panner) return;
    if (Math.abs(pan - s[1]) > 0.02) { l.panner.pan.setTargetAtTime(pan, now, 0.03); s[1] = pan; }
    if (Math.abs(cutoff - s[2]) > s[2] * 0.05) { l.lowpass!.frequency.setTargetAtTime(cutoff, now, 0.03); s[2] = cutoff; }
  }

  // --- named moments --------------------------------------------------------

  /** Each steal in the chain sounds higher than the last. `count` starts at 1. */
  chain(count: number): void {
    this.play('chain', { pitch: 2 ** ((Math.min(count, 10) - 1) * CHAIN_STEP / 12) });
  }

  /** Each code direction has its own note. */
  codeKey(dir: 'up' | 'down' | 'left' | 'right'): void {
    this.play(`key_${dir}`);
  }

  /** The cockpit alarm that matches the titan's remaining health; call each frame. */
  alarm(hp01: number | null): void {
    const id = hp01 === null || hp01 > 0.6 ? null : hp01 > 0.35 ? 'alarm_low' : hp01 > 0.15 ? 'alarm_mid' : 'alarm_critical';
    if (id) this.loop('alarm', id);
    else this.stopLoop('alarm');
  }

  get stats(): { voices: number; loops: number; loaded: number } {
    this.limiter.prune(this.ctx.currentTime);
    return { voices: this.limiter.voices.length, loops: this.loops.size, loaded: this.buffers.size };
  }
}
