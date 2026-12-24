// One whole run, or one fight with a random build, played by a bot with no
// screen, checking on every tick that the game still makes sense.
import type { SimEvent } from '../core/events';
import { Content } from '../core/registry';
import { hashWorld } from '../core/hash';
import { CAPS, LIMITS, TICK_RATE } from '../core/tuning';
import type { Kind } from '../core/types';
import type { World } from '../core/world';
import { Bot, Keyboard, type BotKind } from '../bot';
import { NO_INPUT } from '../input';
import { Rng } from '../random';
import { MODES } from '../run/modes';
import { fits, take } from '../run/offers';
import { sub, yawOf } from '../core/vec';
import { BIOMES, type BiomeId } from '../core/vocab';
import { bossOf, isBossRoom, PER_BIOME, ROOMS, stageOf } from '../run/rooms';
import { newSave, type Save } from '../run/save';
import { Session } from '../run/session';
import { newCareer, type Career, type RunState } from '../run/state';

export interface Job {
  kind: 'run' | 'build' | 'sprint' | 'fight';
  bot: BotKind; seed: number; mode: number;
  /** Everything unlocked, or a first-timer's shelf. */
  veteran: boolean;
  /** Leave out to be given whatever the seed says. */
  room?: number;
  /** The places in this order, and not in the one the seed gives. */
  order?: BiomeId[];
  /** Straight from the third arena to the boss. */
  noSprints?: boolean;
  /** Which stretch, for kind 'sprint', and with a random build instead of none. */
  sprint?: string;
  builds?: boolean;
  /** Which arena, for kind 'fight': one fight with the first gun and nothing else. */
  arena?: string;
  /** Every arena changes before its last wave. */
  change?: boolean;
}
export interface Broken { what: string; room: number; tick: number; detail: string }
/** What became of a boss's parts: shot off, torn off for good, and grabbed without getting them off. */
export interface BossRow { id: string; broken: number; torn: number; failed: number; dead: boolean }
export interface Report {
  job: Job;
  won: boolean; rooms: number; seconds: number;
  /** Time in each room, and what the fight alone took. */
  rows: { room: number; seconds: number; fight: number; hp: number; boss?: BossRow }[];
  /** The same for the stretches before bosses. */
  sprints: { id: string; seconds: number; falls: number; hp: number; done: boolean }[];
  /** Share of the time in a titan. */
  seated: number;
  stolen: number; ults: number; kills: number; chain: number; rerolls: number;
  killedBy: string | null; endedIn: string;
  dealt: Record<string, number>; taken: Record<string, number>; hull: Record<string, number>;
  upgrades: RunState['upgrades'];
  broken: Broken[];
  /** Milliseconds a tick, on average and at worst; the most queued in one tick; answers that went unheard. */
  tickMs: number; worstMs: number; peak: number; muted: number;
  /** The same job must always end on this number. */
  hash: number;
}

/** A fight that takes this long is stuck, whoever is playing. */
const LONGEST_SPRINT = 3 * 60, LONGEST_ROOM = 6 * 60, LONGEST_BOSS = 9 * 60, IDLE_LIMIT = 10 * 60;

/** Someone who has opened everything. */
export function veteranCareer(): Career {
  const many = Object.fromEntries(['minigun', 'railgun', 'furnace', 'artillery', 'duelist', 'bulwark', 'tesla', 'bomber'].map((t) => [t, 99]));
  return {
    ...newCareer(), runs: 99, wins: 20, bestChain: 30, deepest: ROOMS - 1, kills: 9999, stolen: many,
    bossKills: { icebreaker: 20, distiller: 20, stormcaller: 20, colossus: 20 }, boonsTaken: { shock: 99, fire: 99, frost: 99, magnet: 99, overdrive: 99 },
  };
}

/** A build as deep as this room would have, from rewards that fit together. */
function randomBuild(seed: number, career: Career): Partial<RunState> {
  const rng = new Rng(seed, 'build'), room = rng.int(ROOMS), run = { upgrades: [] } as RunState;
  for (let n = 3 + Math.floor(room * 1.1); n > 0; n--) {
    const pool = Content.upgrades.all.filter((d) => d.kind !== 'elite' && (!d.unlock || d.unlock.when(career)) && fits(run, d));
    const next = rng.pick(pool);
    if (next) take(run, next.id);
  }
  const guns = rng.sample(Content.weapons.all, 2).map((g) => ({ id: g.id, mark: stageOf(room) + 1 }));
  return { room, upgrades: run.upgrades, guns, hand: 0 };
}

export function play(job: Job, clock: () => number = () => 0): Report {
  // The same first gun for both, or a career would be judged by it.
  const save: Save = { ...newSave(), career: job.veteran ? veteranCareer() : newCareer(), gun: 'burst', opened: MODES.length - 1 };
  const game = new Session(save), bot = new Bot(job.bot, job.seed), keys = new Keyboard();
  const from: Partial<RunState> = job.kind === 'build' || job.builds ? randomBuild(job.seed, save.career) : {};
  if (job.room !== undefined) Object.assign(from, { room: job.room });
  if (job.order) from.order = job.order;
  if (job.kind === 'sprint') {
    const def = job.sprint ? Content.sprints.get(job.sprint) : Content.sprints.all[0];
    Object.assign(from, { sprint: def.id, order: [...BIOMES], room: BIOMES.indexOf(def.biome) * PER_BIOME + PER_BIOME - 1 });
  }
  if (job.arena) Object.assign(from, { arena: job.arena, order: [...BIOMES], room: job.room ?? BIOMES.indexOf(Content.arenas.get(job.arena).biome) * PER_BIOME + 1 });
  game.begin({ seed: job.seed, mode: job.mode, opening: false, noSprints: job.noSprints, changes: job.change, from });

  const watch = new Watch(game), rows: Report['rows'] = [], sprints: Report['sprints'] = [];
  let events: readonly SimEvent[] = [], world: World | null = null, ticks = 0, seated = 0, spent = 0, worst = 0, peak = 0, muted = 0, ms = 0, hash = 0, stuck = false, lastRoom = 0;
  while (game.phase !== 'results' && !stuck) {
    if (game.world !== world) {
      if (world) { peak = Math.max(peak, world.peak); muted += world.muted; hash = (Math.imul(hash, 31) + hashWorld(world)) >>> 0; if (job.kind !== 'run') break; }
      world = game.world;
      keys.yaw = world.player.pilot.yaw; keys.pitch = 0;
      if (world.sprint) sprints.push({ id: world.sprint.id, seconds: 0, falls: 0, hp: 0, done: false });
      else rows.push({ room: game.run.room, seconds: 0, fight: 0, hp: 0, ...(isBossRoom(game.run.room) ? { boss: { id: bossOf(game.run, game.run.room), broken: 0, torn: 0, failed: 0, dead: false } } : {}) });
      lastRoom = game.run.room;
      spent = 0; events = [];
      watch.arrive(world);
    }
    for (const e of bot.play(game, events, keys.yaw, keys.pitch)) keys.push(e);
    // Reading cards takes real time, but not game time.
    if (!game.running) { if ((game.phase as string) === 'results') break; continue; }
    const input = bot.kind === 'idle' ? { ...NO_INPUT, yaw: keys.yaw } : keys.frame(), before = clock();
    events = game.step(input);
    const took = clock() - before;
    ms += took;
    // The first second is spent compiling, not playing.
    if (ticks > TICK_RATE) worst = Math.max(worst, took);
    ticks++; spent++;
    if (world.player.pilot.seat) seated++;
    const run = world.sprint, row = run ? sprints[sprints.length - 1] : rows[rows.length - 1];
    if (run) Object.assign(row, { falls: run.falls, done: run.doneAt !== null });
    // The game turns the view to the way on after a fall.
    if (run && events.some((e) => e.t === 'fell')) { keys.yaw = yawOf(sub(run.ways[run.reached + 1].at, world.player.pilot.pos)); keys.pitch = 0; }
    row.seconds = (run?.doneAt ?? spent) / TICK_RATE;
    row.hp = world.player.pilot.hp;
    if ('fight' in row && game.world === world && (game.phase === 'fight' || (game.phase as string) === 'down')) row.fight = row.seconds;
    if ('boss' in row) parts(row.boss, world, events);
    watch.tick(world, events);
    const limit = bot.kind === 'idle' ? IDLE_LIMIT : run ? LONGEST_SPRINT : isBossRoom(lastRoom) ? LONGEST_BOSS : LONGEST_ROOM;
    if (row.seconds > limit || watch.broken.length > 20) {
      stuck = true;
      const { body } = world.player.holder;
      watch.say('stuck', `${game.phase} for ${Math.round(row.seconds)} s; left: ${left(world)}; ${body.def || 'pilot'} at ${[body.pos.x, body.pos.y, body.pos.z].map((n) => n.toFixed(1)).join(', ')}`);
    }
    if ((job.kind === 'build' || job.kind === 'fight') && (game.phase === 'doors' || (game.phase as string) === 'cards')) break;
  }
  if (world) { peak = Math.max(peak, world.peak); muted += world.muted; hash = (Math.imul(hash, 31) + hashWorld(world)) >>> 0; }
  const { tally, run } = game, r = game.results;
  return {
    job, won: job.kind !== 'run' ? !stuck && !r : r?.won ?? false, rooms: run.cleared, seconds: ticks / TICK_RATE, rows, sprints, seated: seated / Math.max(1, ticks),
    stolen: Object.values(tally.stolen).reduce((a, b) => a + b, 0), ults: tally.ults, kills: tally.kills, chain: Math.max(run.bestChain, world?.player.bestChain ?? 0),
    rerolls: run.rerolls, killedBy: r?.killedBy ?? null, endedIn: isBossRoom(lastRoom) ? `${bossOf(run, lastRoom)}` : run.arena,
    dealt: tally.dealt, taken: tally.taken, hull: tally.hull, upgrades: run.upgrades, broken: watch.broken,
    tickMs: ms / Math.max(1, ticks), worstMs: worst, peak, muted, hash,
  };
}

function parts(row: BossRow, w: World, events: readonly SimEvent[]): void {
  for (const e of events) {
    if (e.t === 'bossPart' && e.kind === 'part' && e.stage === 'broken') row.broken++;
    // Every grab is a failure until the part is off.
    else if (e.t === 'tear' && e.stage === 'grab') row.failed++;
    else if (e.t === 'tear' && e.stage === 'torn') { row.torn++; row.failed--; }
  }
  row.dead ||= w.actors.some((a) => a.boss && !a.alive);
}

function left(w: World): string {
  const n = new Map<string, number>();
  for (const a of w.actors) if (a.alive && a.team === 'enemy') n.set(a.def, (n.get(a.def) ?? 0) + 1);
  return [...n].map(([id, c]) => `${c} ${id}`).join(', ') || 'nobody';
}

/** Rules that hold on every tick, whatever anybody picks. */
class Watch {
  readonly broken: Broken[] = [];
  private readonly said = new Set<string>();
  private readonly count: Record<Kind, number> = { pilot: 0, trooper: 0, swarm: 0, drone: 0, titan: 0, boss: 0 };
  private low = 0; private wide = 0; private high = 0;
  private muted = 0; private rising = 0;
  private room = 0;
  constructor(private readonly game: Session) {}

  arrive(w: World): void {
    const { size } = w.arena;
    this.wide = Math.max(size.x, size.z) / 2 + 45; this.high = size.y + 90; this.low = -60;
    this.muted = 0; this.rising = 0; this.room = this.game.run.room;
  }
  /** Once per kind of trouble in each room. */
  say(what: string, detail: string): void {
    const key = `${what} ${this.room}`;
    if (this.said.has(key)) return;
    this.said.add(key);
    this.broken.push({ what, room: this.room, tick: this.game.world?.tick ?? 0, detail });
  }
  tick(w: World, events: readonly SimEvent[]): void {
    const { count } = this;
    for (const k in count) count[k as Kind] = 0;
    for (const a of w.actors) {
      const { pos: p, vel: v } = a;
      if (!Number.isFinite(p.x + p.y + p.z + v.x + v.y + v.z + a.hp + a.yaw + a.pitch + a.stagger)) this.say('not a number', `${a.def} #${a.id}`);
      // A boss on its way in comes from outside.
      else if (a.alive && !a.seat && !a.boss?.arrival && (p.y < this.low || p.y > this.high || Math.abs(p.x) > this.wide || Math.abs(p.z) > this.wide)) this.say('out of bounds', `${a.def} at ${p.x.toFixed(0)}, ${p.y.toFixed(0)}, ${p.z.toFixed(0)}`);
      if (a.hp > a.maxHp + 0.01) this.say('too much health', `${a.def} has ${a.hp} of ${a.maxHp}`);
      if (a.alive) count[a.kind]++;
    }
    for (const k in count) if (count[k as Kind] > CAPS[k as Kind]) this.say('too many bodies', `${count[k as Kind]} ${k}`);
    if (w.shots.length > LIMITS.shots) this.say('too many shots', `${w.shots.length}`);
    if (w.zones.length > LIMITS.zones) this.say('too many zones', `${w.zones.length}`);
    if (w.timers.length > 2000) this.say('timers piling up', `${w.timers.length}`);
    if (w.queue.length) this.say('unsettled blows', `${w.queue.length}`);
    if (events.length > 1500) this.say('too many events', `${events.length} in one tick`);
    for (const ev of events) if (ev.t === 'hit' && !(ev.amount >= 0 && ev.amount < 1e7)) this.say('absurd damage', `${ev.amount} from ${ev.source}`);
    // Now and then is what the limit is for. Tick after tick means a build that feeds itself.
    this.rising = w.muted > this.muted ? this.rising + 1 : 0;
    this.muted = w.muted;
    if (this.rising > 20) this.say('dropped answers', `20 ticks running, ${w.muted} in all`);
    const { player } = w;
    if (player.pilot.seat && player.holder.body !== player.pilot.seat) this.say('build in the wrong body', player.mode.k);
    if (!player.pilot.seat && player.holder.body !== player.pilot) this.say('build in the wrong body', player.mode.k);
  }
}
