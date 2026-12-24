import { newGuard } from './guard';
import { SolidGrid } from '../collision/solids';
import { newBossRig } from '../boss/rig';
import type { Fight } from '../director/fight';
import { newTroopRig } from '../enemies/rig';
import { newPlayer, type PlayerState } from '../player/state';
import { Rng } from '../random';
import type { Sprint } from '../sprint/state';
import { newTitanRig } from '../titan/rig';
import { newHolder } from './holder';
import type { SimEvent } from './events';
import { CAPS } from './tuning';
import type { Actor, ArenaLayout, BlowOptions, Cause, Facts, Holder, HitVolume, Intent, Kind, Land, Owned, Size, Team } from './types';
import { copy, vec, type Vec } from './vec';
import type { Element } from './vocab';

export interface Shot {
  readonly id: number;
  /** Weapon or upgrade id, so the view knows what to draw. */
  look: string; element: Element | null;
  pos: Vec; prev: Vec; vel: Vec;
  until: number; owner: Holder; radius: number;
  gravity: number;
  /** Radians per second it may turn towards a target. */
  homing: number;
  pierce: number; bounces: number;
  struck: Set<number>;
  /** What it does to a wall or a shield that stops it. */
  weight: number;
  land: Land;
}

export interface Zone {
  readonly id: number;
  look: string; element: Element | null;
  at: Vec; follow: Actor | null; radius: number;
  /** Metres per second it moves by itself. */
  drift: Vec | null;
  until: number; every: number; nextAt: number;
  owner: Holder;
  inside: (them: Actor[]) => void;
}

/** A circle that says something is about to happen there. It does nothing by itself: the view draws it, and enemies step out of yours. */
export interface Mark {
  readonly id: number;
  look: string; element: Element | null;
  at: Vec; follow: Actor | null; radius: number;
  from: number; until: number; owner: Holder;
}

export type Queued =
  | { k: 'blow'; from: Holder; target: Actor; amount: number; o: BlowOptions }
  | { k: 'fact'; me: Holder; ups: readonly Owned[]; name: keyof Facts; ev: any; cause: Cause };

/** Everything the simulation knows. Change it only through the functions in src/game. */
export interface World {
  tick: number; nextId: number;
  readonly rng: { combat: Rng; ai: Rng; spawn: Rng; password: Rng };
  solids: SolidGrid;
  arena: ArenaLayout | null;
  actors: Actor[];
  player: PlayerState;
  /** The fight in this arena. Null before `startFight`; only the director changes it. */
  fight: Fight | null;
  /** The stretch before a boss, while it is being run. Then there is no fight. Only src/game/sprint changes it. */
  sprint: Sprint | null;
  shots: Shot[]; zones: Zone[]; marks: Mark[];
  timers: { at: number; owner: Holder; source: string | null; run: () => void }[];
  queue: Queued[];
  /** Game speed the rules ask for. The frame loop runs fewer ticks; a tick is always 1/60 s. */
  timeScale: number;
  /** Share of the usual weight everybody has. An arena that changes may lower it for its last wave. */
  gravity: number;
  events: SimEvent[];
  /** Answers upgrades have given while this tick is being settled. */
  answers: number;
  /** Effects of effects that went unanswered because one tick had too many. See LIMITS.answers. */
  muted: number;
  /** Most blows and facts settled in one tick so far. */
  peak: number;
}

type Immutable<T> =
  T extends (...args: never[]) => unknown ? T
  : T extends Map<infer K, infer V> ? ReadonlyMap<K, Immutable<V>>
  : T extends Set<infer V> ? ReadonlySet<V>
  : T extends object ? { readonly [K in keyof T]: Immutable<T[K]> }
  : T;
/** What the view, audio, HUD and voice receive: the same world, read only. */
export type WorldView = Immutable<World>;

const SIZE: Record<Kind, Size> = { pilot: 'pilot', trooper: 'infantry', swarm: 'infantry', drone: 'infantry', titan: 'titan', boss: 'boss' };
const SHAPE: Record<Kind, { radius: number; height: number; step: number; eye: number; mass: number }> = {
  pilot: { radius: 0.4, height: 1.8, step: 0.45, eye: 1.65, mass: 1 },
  trooper: { radius: 0.4, height: 1.8, step: 0.45, eye: 1.6, mass: 1 },
  swarm: { radius: 0.35, height: 0.8, step: 0.6, eye: 0.6, mass: 0.5 },
  drone: { radius: 0.5, height: 1, step: 0, eye: 0.5, mass: 0.5 },
  titan: { radius: 1.6, height: 6, step: 1.2, eye: 5, mass: 40 },
  boss: { radius: 3, height: 11, step: 1.6, eye: 8, mass: 200 },
};

export const newIntent = (): Intent => ({
  moveX: 0, moveZ: 0, yaw: 0, pitch: 0, fire: false, arms: 0, power: false, dash: false, stomp: false, jump: false, slide: false,
});

export interface SpawnOptions {
  kind: Kind; def: string; team: Team; at: Vec; hp: number;
  yaw?: number; volumes?: readonly HitVolume[]; fitted?: Owned[];
  shape?: Partial<(typeof SHAPE)[Kind]>;
  /** Infantry: first brain state. */
  start?: string;
}

export const hasRoom = (w: World, kind: Kind): boolean => w.actors.filter((a) => a.alive && a.kind === kind).length < CAPS[kind];

/** Adds a body. Check `hasRoom` first: spawning past a cap is a bug, because the view has no slot for it. */
export function spawn(w: World, o: SpawnOptions): Actor {
  if (!hasRoom(w, o.kind)) throw new Error(`no room for another ${o.kind}: the cap is ${CAPS[o.kind]}`);
  const s = { ...SHAPE[o.kind], ...o.shape };
  const body: HitVolume = { part: 'body', a: vec(0, s.radius), b: vec(0, s.height - s.radius), r: s.radius };
  const a: Actor = {
    ...s, id: w.nextId++, kind: o.kind, size: SIZE[o.kind], def: o.def, team: o.team,
    pos: copy(o.at), prev: copy(o.at), vel: vec(), grounded: false, groundTicks: 0, airTicks: 0, groundNormal: vec(0, 1, 0), wall: null, lip: null,
    yaw: o.yaw ?? 0, pitch: 0, volumes: o.volumes ?? [body],
    hp: o.hp, maxHp: o.hp, alive: true, safeUntil: 0, hurtAt: -Infinity, stagger: 0, kneelUntil: 0, dazedUntil: 0, doomAt: null, ultAt: null, deflect: null, guard: newGuard(), lastBlow: null,
    status: new Map(), buildup: {}, resist: {}, holder: null, fitted: o.fitted ?? [], intent: newIntent(), seat: null, tow: null,
    act: { id: 'idle', at: w.tick, ticks: 0 },
    titan: o.kind === 'titan' || o.kind === 'boss' ? newTitanRig(o.def) : null,
    troop: SIZE[o.kind] === 'infantry' ? newTroopRig(o.start ?? 'idle') : null,
    boss: o.kind === 'boss' ? newBossRig() : null,
  };
  a.holder = newHolder(a, o.kind === 'pilot');
  w.actors.push(a);
  out(w, { t: 'spawned', who: a.id, def: a.def, at: copy(a.pos) });
  return a;
}

export function createWorld(o: { seed: number; arena?: ArenaLayout; pilotAt?: Vec; hp?: number }): World {
  const w: World = {
    tick: 0, nextId: 1,
    rng: { combat: new Rng(o.seed, 'combat'), ai: new Rng(o.seed, 'ai'), spawn: new Rng(o.seed, 'spawn'), password: new Rng(o.seed, 'password') },
    solids: new SolidGrid(o.arena?.solids), arena: o.arena ?? null,
    actors: [], player: null, fight: null, sprint: null, shots: [], zones: [], marks: [], timers: [], queue: [], timeScale: 1, gravity: 1, events: [], answers: 0, muted: 0, peak: 0,
  };
  const at = o.pilotAt ?? o.arena?.spawns.pilot[0] ?? vec();
  w.player = newPlayer(spawn(w, { kind: 'pilot', def: 'pilot', team: 'player', at, hp: o.hp ?? 100 }));
  return w;
}

/** Tell the outside world something happened. */
export function out(w: World, ev: SimEvent): void {
  w.events.push(ev);
}
/** The frame loop calls this once per tick or frame; nothing else may empty the list. */
export function drain(w: World): SimEvent[] {
  const events = w.events;
  w.events = [];
  return events;
}

export const eyeOf = (a: Actor): Vec => ({ x: a.pos.x, y: a.pos.y + a.eye, z: a.pos.z });
