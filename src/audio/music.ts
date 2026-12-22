// Adaptive music: one loop per intensity, all at the track's tempo. A change of
// intensity lands on the next bar line and keeps the song position.

import type { AudioEngine } from './engine';
import { barSeconds, beatSeconds, loopPosition, nextLine } from './music-clock';

/** One intensity of a track. */
export interface MusicLoop {
  /** File name beside manifest.json. */
  file: string;
  /** Linear. */
  gain: number;
}

/** The shape of public/audio/music/manifest.json: every intensity shares one grid. */
export interface MusicTrack {
  bpm: number;
  beatsPerBar: number;
  /** Length of the loop. */
  bars: number;
  /** Seconds into each file. */
  loopStart: number;
  loopEnd: number;
  intensities: Record<string, MusicLoop>;
}
export interface MusicManifest { tracks: Record<string, MusicTrack> }

interface Part { name: string; src: AudioBufferSourceNode; amp: GainNode; level: number; at: number }

const FADE = 0.06;

export class MusicPlayer {
  private manifest: MusicManifest = { tracks: {} };
  private buffers = new Map<string, AudioBuffer>();
  private trackName: string | null = null;
  private current: Part | null = null;
  private pending: Part | null = null;
  /** Context time of bar 0 of the song. */
  private origin = 0;
  /** Guards against a slow load finishing after a newer request. */
  private request = 0;

  constructor(private engine: AudioEngine, private base = 'audio/music/') {}

  /** Read the manifest. Pass one directly to skip the fetch (tests). */
  async load(manifest?: MusicManifest): Promise<void> {
    this.manifest = manifest ?? (await (await fetch(`${this.base}manifest.json`)).json());
  }

  /** Decode a track's loops and drop every other track's: about 15 MB a loop. */
  async prepare(track: string): Promise<void> {
    const t = this.manifest.tracks[track];
    if (!t) { console.warn(`music: no track '${track}'`); return; }
    const wanted = new Set(Object.values(t.intensities).map((l) => l.file));
    for (const file of this.buffers.keys()) if (!wanted.has(file)) this.buffers.delete(file);
    await Promise.all([...wanted].map(async (file) => {
      if (this.buffers.has(file)) return;
      try {
        const res = await fetch(this.base + file);
        if (!res.ok) throw new Error(String(res.status));
        this.buffers.set(file, await this.engine.ctx.decodeAudioData(await res.arrayBuffer()));
      } catch {
        console.warn(`music: cannot load ${file}`);
      }
    }));
  }

  /** Give a decoded buffer directly (tests). */
  provide(file: string, buffer: AudioBuffer): void {
    this.buffers.set(file, buffer);
  }

  /** Start a track from the top, replacing whatever plays. */
  async play(track: string, intensity: string): Promise<void> {
    const ticket = ++this.request;
    await this.prepare(track);
    if (ticket !== this.request) return;
    this.halt(0.4);
    this.trackName = track;
    this.origin = this.engine.ctx.currentTime + 0.1;
    this.current = this.start(intensity, this.origin);
  }

  /** Which loop is playing or about to. */
  get intensity(): string | null {
    return (this.pending ?? this.current)?.name ?? null;
  }

  /**
   * Switch loops on the next bar line ('beat' for a breakdown that cannot wait).
   * Cheap to call every frame. Returns when the change lands, in context time.
   */
  setIntensity(name: string, on: 'bar' | 'beat' = 'bar'): number | null {
    this.settle();
    const cur = this.current;
    if (!cur || name === this.intensity) return this.pending?.at ?? null;
    const now = this.engine.ctx.currentTime;
    if (this.pending) {
      // Changed our mind before it landed.
      this.pending.src.stop();
      this.pending.amp.disconnect();
      this.pending = null;
      cur.amp.gain.cancelScheduledValues(now);
      cur.amp.gain.setValueAtTime(cur.level, now);
      cur.src.stop(now + 1e6);
      if (name === cur.name) return null;
    }
    const t = this.manifest.tracks[this.trackName!];
    const at = nextLine(now + 0.05, this.origin, on === 'bar' ? barSeconds(t.bpm, t.beatsPerBar) : beatSeconds(t.bpm));
    const next = this.start(name, at);
    if (!next) return null;
    this.pending = next;
    cur.amp.gain.setValueAtTime(cur.level, at);
    cur.amp.gain.linearRampToValueAtTime(0, at + FADE);
    cur.src.stop(at + FADE + 0.01);
    return at;
  }

  stop(fade = 0.5): void {
    this.request++;
    this.halt(fade);
  }

  private halt(fade: number): void {
    const now = this.engine.ctx.currentTime;
    for (const p of [this.current, this.pending]) {
      if (!p) continue;
      p.amp.gain.cancelScheduledValues(now);
      p.amp.gain.setTargetAtTime(0, now, fade / 4);
      p.src.stop(Math.max(now, p.at) + fade);
    }
    this.current = this.pending = null;
    this.trackName = null;
  }

  private settle(): void {
    if (this.pending && this.engine.ctx.currentTime >= this.pending.at + FADE) {
      this.current!.amp.disconnect();
      this.current = this.pending;
      this.pending = null;
    }
  }

  private start(name: string, at: number): Part | null {
    const track = this.manifest.tracks[this.trackName!];
    const loop = track?.intensities[name];
    const buffer = loop && this.buffers.get(loop.file);
    if (!buffer) return null;
    const ctx = this.engine.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = track.loopStart;
    src.loopEnd = track.loopEnd;
    const amp = ctx.createGain();
    amp.gain.value = 0;
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(loop.gain, at + 0.02);
    src.connect(amp);
    amp.connect(this.engine.musicInput);
    src.start(at, track.loopStart + loopPosition(at, this.origin, track.bars * barSeconds(track.bpm, track.beatsPerBar)));
    return { name, src, amp, level: loop.gain, at };
  }
}
