import { AudioCues, AudioEngine, MusicPlayer, type AudioEvent, type AudioFrame, type MusicManifest } from '../audio';
import { RUIN } from '../game/boss/ruin';
import type { SimEvent } from '../game/core/events';
import type { Actor } from '../game/core/types';
import { TITANS, type BiomeId, type BossId } from '../game/core/vocab';
import { TICK_RATE } from '../game/core/tuning';
import type { World, WorldView } from '../game/core/world';
import { floods, levelOf, wadingIn, type Liquid } from '../game/director/liquid';
import { harpoonedBy } from '../game/enemies/cable';
import { timeLeft } from '../game/player/lock';
import { PILOT } from '../game/player/tuning';
import type { Phase } from '../game/run/session';
import { newRide, rideAt, type RideNow } from '../game/sprint';
import { STAMP } from '../game/sprint/pieces';
import { codeOf } from '../game/titan';

const WAY = { W: 'up', A: 'left', S: 'down', D: 'right' } as const;
type Vec = { x: number; y: number; z: number };
/** The tracks, and the two short pieces that end a run. */
type Manifest = MusicManifest & { stings: Record<'victory' | 'defeat', { file: string; gain: number }> };
const MUSIC = 'audio/music/';
/** The steps in which the Colossus goes down, in order. */
const STEPS = ['buckle', 'crash', 'funnels', 'towers', 'leans', 'keep', 'dark', 'still'] as const;

/** Cubic metres. */
const HOUSE = 500;
/** The speed of a ship, in metres a second, that is as loud as it gets. */
const FULL_SPEED = 28;
/** Shares of a sprint after which its music goes all out: if the boss is there, and in any case. */
const WITH_BOSS = 0.4, LAST_STRETCH = 0.6;
/** A sprint is one long build-up: calm on the mark, a fight once everything moves, all out from the moment the boss shows itself, and silence when it hits. */
export function swell(ride: RideNow['stage'], s: Pick<WorldView['sprint'], 'progress' | 'doneAt' | 'cameos' | 'chase'>): 'explore' | 'fight' | 'rampage' | null {
  if (ride === 'hit' || s.doneAt !== null) return null;
  if (s.progress >= LAST_STRETCH || (s.progress >= WITH_BOSS && s.cameos.some((c) => c.from !== null && !c.over))) return 'rampage';
  return ride === 'still' && s.progress < LAST_STRETCH / 4 && s.chase?.from == null ? 'explore' : 'fight';
}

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
    weapon: '', charge: 0, reloading: false, doorsOpen: false, choosing: false, paused: false, ship: 0, aground: false,
    quake: 0, struggle: null, liquid: null, rush: 0, acid: false, steam: null,
  };
  /** The nearest water or acid. */
  private readonly shore: Vec = { x: 0, y: 0, z: 0 };
  private readonly ride = newRide();
  /** How many of them have been heard. */
  private fell = 0;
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
    this.fell = 0;
    this.w = w;
    for (const a of w.actors) this.names.set(a.id, a.def);
  }

  hear(events: readonly SimEvent[], w: WorldView): void {
    this.w = w;
    const boss = w.actors.find((a) => a.boss), over = !!boss && !boss.alive;
    for (const ev of events) {
      // Whoever drops dead with their boss was not the player's kill. The fanfare for the last one waits until it lies still.
      if (over && ev.t === 'died' && ev.kind !== 'boss') { this.cues.event({ ...ev, by: undefined } as AudioEvent); continue; }
      if (over && boss.boss.fortress && ev.t === 'arena') continue;
      if (ev.t === 'spawned') this.names.set(ev.who, ev.def);
      // Titans thump when the picture puts a foot down. See `footfall`.
      if (ev.t === 'footstep' && this.heavy(ev.who) && this.names.get(ev.who) !== 'colossus') continue;
      if (ev.t === 'password') { this.cues.event({ ...ev, dir: ev.key ? WAY[ev.key] : undefined } as AudioEvent); continue; }
      if (ev.t === 'code') { this.cues.event({ ...ev, dir: this.letter(ev.typed) } as AudioEvent); continue; }
      if (ev.t === 'piece' && this.piece(ev, w)) continue;
      const feet = ev.t === 'footstep' ? ev.at : ev.t === 'move' ? w.actors.find((a) => a.id === ev.who)?.pos : null;
      this.cues.event((feet && wadingIn(w as World, feet) ? { ...ev, wet: true } : ev) as AudioEvent);
    }
  }
  /** One of an arena that changes sounds as big as it is, and as wet. A giant's foot is heard when it comes down. False for any other. */
  private piece(ev: Extract<SimEvent, { t: 'piece' }>, w: WorldView): boolean {
    const def = (w.fight?.change ?? w.sprint)?.pieces.find((p) => p.def.id === ev.id)?.def;
    // On a run up to a boss only what is as big as a house sounds bigger than a crane.
    if (!def || (w.sprint && def.size.x * def.size.y * def.size.z < HOUSE)) return false;
    const { x, y, z } = def.size, sound: AudioEvent = { ...ev, amount: x * y * z, wet: def.look === 'ice' && floods(w as World, def.to.at) };
    // What was there all along makes no noise about it.
    if (def.seconds < 0.15) return true;
    if (def.curve !== 'stamp') this.cues.event(sound);
    else if (ev.stage === 'moves') this.cues.event({ ...sound, stage: 'stamps', at: def.to.at, seconds: def.seconds * STAMP.down });
    return true;
  }
  /** What an arena that changes sounds like from where you are. */
  private changing(w: WorldView, eye: Vec, paused: boolean): void {
    const s = this.state, c = w.fight?.change, l = c?.liquid, wet = !!l && l.from !== null && w.tick >= l.from;
    s.quake = !c || paused ? 0 : c.stage === 'warn' ? 0.35 : c.stage === 'moves' ? 1 : 0;
    s.liquid = s.steam = null;
    s.rush = wet && w.tick < l.until && !paused ? 1 : 0;
    if (wet && !paused) {
      const { area, look } = l.def, { shore } = this;
      shore.x = area ? Math.max(area.x - area.w / 2, Math.min(area.x + area.w / 2, eye.x)) : eye.x;
      shore.z = area ? Math.max(area.z - area.d / 2, Math.min(area.z + area.d / 2, eye.z)) : eye.z;
      shore.y = levelOf(l as Liquid, w.tick);
      s.liquid = shore;
      s.acid = look === 'acid';
    }
    this.rising(w, eye, paused);
    if (!c?.vents.length || c.movesAt === null || w.tick < c.movesAt || paused) return;
    let best = Infinity;
    for (const v of c.vents) { const d = Math.hypot(v.at.x - eye.x, v.at.y - eye.y, v.at.z - eye.z); if (d < best) { best = d; s.steam = v.at; } }
  }
  /** The same for what rises below on a run up to a boss: right under you, wherever you are. */
  private rising(w: WorldView, eye: Vec, paused: boolean): void {
    const chase = w.sprint?.chase, s = this.state, { shore } = this;
    if (chase?.def.way !== 'below' || chase.from === null || w.tick < chase.from || paused) return;
    shore.x = eye.x; shore.y = chase.at + chase.surge; shore.z = eye.z;
    s.liquid = shore; s.acid = true;
    s.rush = chase.at < chase.def.to ? 0.6 : 0; s.quake = s.rush / 2;
  }
  /** The Colossus coming apart, step by step. True while it does: nothing else plays over that. */
  private falling(w: WorldView, paused: boolean): boolean {
    const boss = w.actors.find((a) => a.boss), f = boss?.boss.fortress;
    if (f?.stage !== 'ruin' || w.sprint) return false;
    while (!paused && this.fell < STEPS.length && w.tick - f.since >= RUIN[STEPS[this.fell]] * TICK_RATE) {
      const stage = STEPS[this.fell++], { x, y, z } = boss.pos;
      this.cues.event(stage === 'still' ? { t: 'arena', stage: 'clear' } : { t: 'ruin', stage, at: { x, y: y + 6, z } });
    }
    return this.fell < STEPS.length;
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
    // The winch: your own, or that of whoever has a cable in your titan.
    s.reeling = !paused && ((mode.k === 'hooked' && w.tick - mode.since > PILOT.hookTravel) || (!!seat && !!harpoonedBy(w, seat.id)));
    s.airSpeed = seat || pilot.grounded || paused ? 0 : Math.hypot(pilot.vel.x, pilot.vel.y, pilot.vel.z);
    const held = seat ? seat.titan.weapon : w.player.guns[w.player.hand];
    s.weapon = held?.id ?? '';
    s.charge = held?.charge ?? 0;
    s.reloading = !seat && !!held && held.reloadUntil > w.tick;
    const lock = mode.k === 'latched' || mode.k === 'ripPart' ? mode.lock : null;
    s.struggle = lock && lock.openAt === null && !paused ? 1 - timeLeft(lock, w.tick) : null;
    s.doorsOpen = phase === 'doors';
    s.choosing = phase === 'cards';
    s.paused = paused && phase !== 'cards' && phase !== 'results';
    // In the frame that leaves the arena before it, the picture still shows that one.
    const { ride } = this, run = phase === 'sprint' ? w.sprint : null;
    if (run?.ride) rideAt(run.ride, w.tick, ride); else ride.stage = 'still';
    s.ship = ride.stage === 'still' || paused ? 0 : Math.min(1, ride.speed / FULL_SPEED);
    s.aground = ride.stage === 'slides' || ride.stage === 'hit';
    this.changing(w, eye, paused);
    this.cues.frame(s);

    // The song breaks off with the killing blow, and comes back quietly for the climb.
    if (this.falling(w, paused)) { if (this.playing) { this.playing = null; this.music.stop(0.35); } return; }
    this.start();
    if (!this.playing) return;
    const rising = run && swell(ride.stage, run);
    // Nothing but wind and steel until the boss's own song.
    if (run && !rising) { this.wanted = this.playing = null; this.music.stop(0.4); return; }
    const wild = seat !== null || holder.chain >= 3 || mode.k === 'ult';
    const fort = phase === 'fight' ? w.actors.find((a) => a.boss)?.boss.fortress : null;
    // The Colossus on its belly is the breath in the middle of its song.
    const level = rising ? rising : fort?.stage === 'down' ? 'breakdown' : phase === 'fight' ? (wild ? 'rampage' : 'fight') : phase === 'down' ? 'explore' : phase === 'won' ? 'fight' : 'explore';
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
