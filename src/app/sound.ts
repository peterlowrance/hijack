import { AudioCues, AudioEngine, MusicPlayer, type AudioEvent, type AudioFrame, type MusicManifest } from '../audio';
import type { SimEvent } from '../game/core/events';
import type { Actor } from '../game/core/types';
import { TITANS, type BiomeId, type BossId } from '../game/core/vocab';
import type { WorldView } from '../game/core/world';
import { PILOT } from '../game/player/tuning';
import type { Phase } from '../game/run/session';
import { codeOf } from '../game/titan';

const WAY = { W: 'up', A: 'left', S: 'down', D: 'right' } as const;
type Vec = { x: number; y: number; z: number };
/** The tracks, and the two short pieces that end a run. */
type Manifest = MusicManifest & { stings: Record<'victory' | 'defeat', { file: string; gain: number }> };
const MUSIC = 'audio/music/';

/** Connects the sound engine to the simulation. Silent until the first click, as browsers insist. */
export class Sound {
  readonly engine = new AudioEngine();
  private readonly music = new MusicPlayer(this.engine);
  private tracks: MusicManifest['tracks'] = {};
  private readonly endings = new Map<string, AudioBuffer>();
  private w: WorldView | null = null;
  private readonly names = new Map<number, string>();
  private readonly cues = new AudioCues(this.engine, {
    isPlayer: (id) => !!this.w && (id === this.w.player.pilot.id || id === this.w.player.holder.body.id),
    defOf: (id) => this.names.get(id),
    posOf: (id) => this.w?.actors.find((a) => a.id === id)?.pos,
  });
  private readonly state: Required<AudioFrame> = {
    inTitan: false, titanHp: null, sliding: false, wallrunning: false, reeling: false, airSpeed: 0,
    weapon: '', charge: 0, reloading: false, doorsOpen: false, choosing: false, paused: false,
  };
  private awake = false;
  private wanted: string | null = null;
  private playing: string | null = null;
  /** The phrase that ended the last run, while it rings. */
  private last: AudioBufferSourceNode | null = null;

  async load(): Promise<void> {
    const [missing, manifest] = await Promise.all([this.engine.load(), fetch(`${MUSIC}manifest.json`).then((r) => r.json() as Promise<Manifest>)]);
    if (missing.length) console.warn(`sounds missing: ${missing.join(', ')}`);
    await this.music.load(manifest);
    this.tracks = manifest.tracks;
    await Promise.all(Object.entries(manifest.stings).map(async ([name, { file }]) => {
      const { ctx } = this.engine;
      this.endings.set(name, await ctx.decodeAudioData(await (await fetch(MUSIC + file)).arrayBuffer()));
    }));
  }

  /** Call from a click or key press. */
  wake(): void {
    if (this.awake) return;
    this.awake = true;
    void this.engine.unlock().then(() => this.start());
  }

  /** The tab was hidden, or is back. Nothing sounds before the first click either way. */
  sleep(hidden: boolean): void {
    if (!this.awake) return;
    const ctx = this.engine.ctx as AudioContext;
    void (hidden ? ctx.suspend() : ctx.resume());
  }

  volumes(v: { music: number; sfx: number; voice: number }): void {
    for (const bus of ['music', 'sfx', 'voice'] as const) this.engine.setVolume(bus, v[bus]);
  }

  /** The music for a place. Areas and bosses without their own track borrow the nearest thing there is. */
  place(biome: BiomeId, boss: BossId | null): void {
    const own = boss ?? biome;
    this.wanted = own in this.tracks ? own : boss && 'icebreaker' in this.tracks ? 'icebreaker' : Object.keys(this.tracks)[0] ?? null;
    this.start();
  }
  private start(): void {
    if (!this.awake || !this.wanted || this.wanted === this.playing) return;
    this.last?.stop();
    this.last = null;
    this.playing = this.wanted;
    const levels = Object.keys(this.tracks[this.playing].intensities);
    void this.music.play(this.playing, levels[0]);
  }

  /** A new room: nothing from the last one may keep ringing. */
  enter(w: WorldView): void {
    this.engine.stopAll();
    this.names.clear();
    this.w = w;
    for (const a of w.actors) this.names.set(a.id, a.def);
  }

  hear(events: readonly SimEvent[], w: WorldView): void {
    this.w = w;
    for (const ev of events) {
      if (ev.t === 'spawned') this.names.set(ev.who, ev.def);
      // Titans thump when the picture puts a foot down. See `footfall`.
      if (ev.t === 'footstep' && this.heavy(ev.who) && this.names.get(ev.who) !== 'colossus') continue;
      if (ev.t === 'code') { this.cues.event({ ...ev, dir: this.letter(ev.typed) } as AudioEvent); continue; }
      this.cues.event(ev as AudioEvent);
    }
  }
  /** A word comes up on the screen for what the player just did: `size` 1 to 4, `count` how many it was. */
  cheer(size: number, count: number): void {
    this.cues.cheer(size, count);
  }
  private heavy(id: number): boolean {
    const def = this.names.get(id);
    return (TITANS as readonly string[]).includes(def) || this.w?.actors.find((a) => a.id === id)?.kind === 'boss';
  }
  private letter(typed: number): AudioEvent['dir'] {
    const seat = this.w.player.pilot.seat;
    return seat ? WAY[codeOf(seat as unknown as Actor)[typed - 1] as keyof typeof WAY] : undefined;
  }
  footfall(who: number, at: Vec): void {
    if (this.names.has(who)) this.cues.event({ t: 'footstep', who, at: { x: at.x, y: at.y, z: at.z } });
  }

  /** Once per drawn frame. */
  frame(w: WorldView, eye: Vec, ahead: Vec, phase: Phase, paused: boolean): void {
    this.w = w;
    const { pilot, mode, holder } = w.player, s = this.state, seat = pilot.seat;
    this.engine.listener(eye, ahead);
    this.engine.setTimeScale(paused ? 1 : w.timeScale);
    s.inTitan = seat !== null;
    s.titanHp = seat && !paused ? (seat.doomAt !== null ? 0 : seat.hp / seat.maxHp) : null;
    s.sliding = !paused && w.player.sliding > 0;
    s.wallrunning = !paused && w.player.wall !== null;
    s.reeling = !paused && mode.k === 'hooked' && w.tick - mode.since > PILOT.hookTravel;
    s.airSpeed = seat || pilot.grounded || paused ? 0 : Math.hypot(pilot.vel.x, pilot.vel.y, pilot.vel.z);
    const held = seat ? seat.titan.weapon : w.player.guns[w.player.hand];
    s.weapon = held?.id ?? '';
    s.charge = held?.charge ?? 0;
    s.reloading = !seat && !!held && held.reloadUntil > w.tick;
    s.doorsOpen = phase === 'doors';
    s.choosing = phase === 'cards';
    s.paused = paused && phase !== 'cards' && phase !== 'results';
    this.cues.frame(s);

    if (!this.playing) return;
    const wild = seat !== null || holder.chain >= 3 || mode.k === 'ult';
    const fort = phase === 'fight' ? w.actors.find((a) => a.boss)?.boss.fortress : null;
    // The Colossus on its belly is the breath in the middle of its song.
    const level = fort?.stage === 'down' ? 'breakdown' : phase === 'fight' ? (wild ? 'rampage' : 'fight') : phase === 'down' ? 'explore' : phase === 'won' ? 'fight' : 'explore';
    const has = this.tracks[this.playing].intensities;
    this.music.setIntensity(level in has ? level : 'fight' in has ? 'fight' : Object.keys(has)[0]);
  }

  /** The title screen has its own song. */
  title(): void {
    this.engine.stopAll();
    this.wanted = 'title';
    this.start();
  }

  /** The run is over: the song stops, and one last phrase says how it went. */
  ending(won: boolean): void {
    this.wanted = this.playing = null;
    this.music.stop(0.6);
    const buffer = this.endings.get(won ? 'victory' : 'defeat');
    if (!this.awake || !buffer) return;
    const { ctx, musicInput } = this.engine, last = ctx.createBufferSource();
    last.buffer = buffer;
    last.connect(musicInput);
    last.start(ctx.currentTime + 0.3);
    this.last = last;
  }
}
