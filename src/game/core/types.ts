// Every shape the simulation and its content share. Types only.
import type { BossRig } from '../boss/rig';
import type { SolidDef } from '../collision/solids';
import type { Mind } from '../enemies/mind';
import type { TroopRig } from '../enemies/rig';
import type { TitanRig } from '../titan/rig';
import type { Career } from '../run/state';
import type { Find } from './find';
import type { Verbs } from './verbs';
import type { Vec } from './vec';
import type { Action, BiomeId, BlowAction, BossId, Element, EnemyId, GunId, StatId, StatusId, Tag, TitanId } from './vocab';

// ---------- bodies ----------

/** An upright capsule: all that collision knows about anything that moves. */
export interface Capsule {
  /** The feet. */
  pos: Vec;
  /** Where the feet were last tick, for drawing between ticks. */
  prev: Vec;
  vel: Vec;
  radius: number; height: number;
  /** Tallest ledge it walks straight up. */
  step: number;
  grounded: boolean;
  groundTicks: number; airTicks: number;
  groundNormal: Vec;
  wall: { normal: Vec; solid: number } | null;
  /** Which way the ledge is that it has just stepped up to, until its middle is over it. */
  lip: Vec | null;
}

export type Team = 'player' | 'enemy';
export type Kind = 'pilot' | 'trooper' | 'swarm' | 'drone' | 'titan' | 'boss';
/** How big a body counts as when something tries to freeze or drag it. */
export type Size = 'pilot' | 'infantry' | 'titan' | 'boss';

/**
 * A target on a body, in body space (x right, y up, -z forward). Follows yaw
 * only; animation cannot move it. A 'shield' is a wall to shots and cones from
 * the other side; blasts go round it. To lower one, give the body `volumes` without it.
 */
export interface HitVolume {
  part: 'body' | 'head' | 'hatch' | 'shield' | 'arm' | 'core' | 'legs';
  a: Vec; b: Vec; r: number;
  weak?: boolean;
}

/** What a body is visibly doing. The view stretches the clip to fit; the sim never waits for one. */
export interface Act { id: string; at: number; ticks: number }

export interface Actor extends Capsule {
  /** Never reused, so the view can key on it. */
  readonly id: number;
  readonly kind: Kind; readonly size: Size;
  /** Content id: 'grunt', 'minigun', 'icebreaker'. */
  readonly def: string;
  team: Team;
  /** Height of the eye above the feet. Every shot starts there. */
  eye: number;
  yaw: number; pitch: number;
  mass: number;
  volumes: readonly HitVolume[];

  hp: number; maxHp: number; alive: boolean;
  /** Ignores damage until this tick. */
  safeUntil: number;
  /** Titans: damage towards kneeling, and the tick it gets up again. */
  stagger: number; kneelUntil: number;
  /** Soldiers and drones: reeling and flashing until this tick, open to a glory kill. */
  dazedUntil: number;
  /** Titans: hull is gone and it blows up on this tick. It can still fire its ult. */
  doomAt: number | null;
  /** Winding up an ult whose first strike is on this tick. A doomed titan holds together until then. */
  ultAt: number | null;
  /** Every shot that meets this body bounces off. Set by `act.deflect`. */
  deflect: Deflect | null;
  /** Gets the credit when a doomed titan blows. */
  lastBlow: Settled | null;

  status: Map<StatusId, ActiveStatus>;
  /** Doses of a status that has not taken hold yet, and the tick of the last one. Left alone, they wear off. */
  buildup: Partial<Record<StatusId, { amount: number; at: number }>>;
  /** Cannot be given this status again before this tick. */
  resist: Partial<Record<StatusId, number>>;

  /** Whose build applies to this body. */
  holder: Holder;
  /** Upgrades bolted to this body: a boss's three parts, an elite's special. They stay with it when stolen. */
  fitted: Owned[];
  /** What its driver wants this tick. */
  intent: Intent;
  /** The titan this pilot is sitting in. A seated pilot cannot be seen or hit. */
  seat: Actor | null;
  /** Something is dragging it. Its own controller must not move it while this is set. */
  tow: Tow | null;
  act: Act;

  titan: TitanRig | null;
  troop: TroopRig | null;
  boss: BossRig | null;
}

export type Land = (target: Actor | null, at: Vec, weak: boolean, part: HitVolume['part'] | null) => void;
/** What a turned-back projectile does when it lands. */
export interface Deflect { until: number; element: Element | null; land: Land }
export interface Tow { to: Actor | Vec; speed: number; stopAt: number; until: number }

/** Whoever has a build. The player keeps one Holder while `body` goes pilot, titan, pilot. */
export interface Holder {
  readonly isPlayer: boolean;
  team: Team;
  body: Actor;
  owned: Owned[];
  buffs: Buff[];
  /** Titans stolen without landing. */
  chain: number;
  /** What the chain was when a landing ended it, and the tick until which a steal can still win it back. */
  lostChain: number; lostUntil: number;
}

/**
 * What a driver asks of a body this tick. Input and AI both produce exactly
 * this, so a titan never knows who is driving.
 */
export interface Intent {
  /** World-space, length 0..1. */
  moveX: number; moveZ: number;
  yaw: number; pitch: number;
  fire: boolean;
  /** Bit per bolted-on arm. The player's key sets all of them; a boss picks one. */
  arms: number;
  power: boolean; dash: boolean; stomp: boolean;
  /** Space is down. Legs parts read this. */
  jump: boolean;
  slide: boolean;
}

// ---------- damage and statuses ----------

/** Which upgrades led here, newest first. Null means someone pulled a trigger. `depth` counts answers, so a boss arm fired by hand is 0. */
export type Cause = { readonly up: Owned; readonly parent: Cause; readonly depth: number } | null;

/** What a body did to die, for whoever draws it. A 'stomp' flattens, a 'blast' throws. */
export type How = 'shot' | 'blast' | 'stomp' | 'fall';

export interface BlowOptions {
  at?: Vec;
  how?: How;
  /** Weapon, titan or upgrade that made it. */
  source?: string | null;
  action?: BlowAction | null;
  element?: Element | null;
  /** 1 = a clean shot, 0.45 = one nail, 0 = damage over time or a copy, which never sets off `hit`. */
  proc?: number;
  /** How many bodies the same blast struck. */
  spread?: number;
  weak?: boolean;
  lastInMag?: boolean;
  push?: Vec;
  cause?: Cause;
}

/** A blow after it landed. */
export interface Settled {
  readonly target: Actor;
  /** Before the attacker's bonuses. Effects that pass damage on use THIS, or bonuses count twice. */
  readonly base: number;
  /** After every bonus. For display and thresholds. */
  readonly dealt: number;
  readonly at: Vec;
  readonly action: BlowAction | null; readonly element: Element | null;
  readonly proc: number; readonly spread: number; readonly weak: boolean;
  readonly lastInMag: boolean;
  readonly how: How; readonly source: string | null;
  readonly from: Holder; readonly cause: Cause;
}

export interface ActiveStatus {
  /** Tick it ends. */
  until: number;
  stacks: number;
  by: Holder; cause: Cause;
  /** What gave it, so its damage over time counts as that too. */
  action: BlowAction | null; source: string | null;
  /** Next tick of damage over time. */
  nextAt: number;
}

// ---------- facts: something happened. Read only; react with c.do ----------

export interface Facts {
  shot: { action: Action; at: Vec; aim: Vec; lastInMag: boolean };
  /** A blow with proc above 0 landed. */
  hit: Settled;
  /** Any blow landed, damage over time included. */
  damaged: Settled;
  kill: Settled & { had: readonly StatusId[] };
  /** You were struck, by `from`. */
  hurt: Settled;
  status: { target: Actor; status: StatusId };
  shatter: { target: Actor; at: Vec };
  pull: { targets: readonly Actor[]; at: Vec };
  dash: { from: Vec; to: Vec; passed: readonly Actor[] };
  /** Every 1.5 m of ground covered. */
  step: { at: Vec; mode: 'run' | 'slide' | 'wallrun' | 'dash' };
  /** On foot. 'wall' kicks off one; a jump off a titan's hull is a 'jump'. */
  jump: { at: Vec; what: 'jump' | 'double' | 'wall' };
  land: { at: Vec; speed: number };
  grapple: { target: Actor | null; at: Vec };
  /** `had`: its statuses when you took it. They are gone by now. */
  steal: { titan: Actor; at: Vec; chain: number; had: readonly StatusId[] };
  stomp: { at: Vec; radius: number; struck: readonly Actor[] };
  /** A strike begins. For who it hurts, now or seconds later, listen to `damaged` with action 'ult'. */
  ultStrike: { action: 'ult'; index: number; at: Vec; radius: number };
  /** You are out; the wreck blows in `fuse` seconds. */
  eject: { at: Vec; fuse: number };
  crash: { at: Vec; radius: number; struck: readonly Actor[] };
  arenaStart: object;
  arenaClear: object;
}

// ---------- plans: about to happen. Edit the numbers, cause nothing ----------

export interface Plans {
  hit: { readonly target: Actor; readonly action: BlowAction | null; readonly weak: boolean; readonly base: number; add: number; mul: number };
  shot: { readonly action: BlowAction | null; homing: number; count: number; pierce: number; speed: number };
  arc: { jumps: number; range: number };
  pull: { radius: number; speed: number };
  status: { readonly target: Actor; readonly status: StatusId; buildup: number; seconds: number };
  ult: { strikes: number; gap: number; radius: number };
  eject: { height: number; slowmo: number; fuse: number };
  /** You are taking a titan. `had` is its statuses, `lost` the chain a landing ended in the last few seconds (0 if none). */
  steal: { readonly titan: Actor; readonly had: readonly StatusId[]; readonly lost: number; chain: number };
  /** The pilot has landed. Whoever sets breaksChain to false keeps the steal chain alive. */
  touch: { readonly at: Vec; breaksChain: boolean };
}

// ---------- upgrades: boons, duos, glue, boss parts, elites and gambles are all this ----------

export interface Scale { base: number; per: number; cap: number }
export type Values = Record<string, Scale>;
export type Nums<V> = { readonly [K in keyof V]: number };
export type Mods = Partial<Record<StatId, { add?: number; mul?: number }>>;
export type UpgradeKind = 'boon' | 'duo' | 'glue' | 'part' | 'elite' | 'gamble';

/** What a plan handler gets: it can look but not act. */
export interface Look<V, S> {
  v: Nums<V>; state: S; level: number;
  me: Holder; body: Actor; find: Find;
  /** Seconds since this arena began. For a cooldown, keep the time it is over in `state`. */
  now: number;
}
/** What a fact handler gets. `do` already carries the cause, so nobody can forget it. */
export interface Ctx<V, S> extends Look<V, S> { do: Verbs; random(): number }

export interface UpgradeDef<V extends Values = any, S = any> {
  /** The file name, filled in by the registry. */
  id: string;
  kind: UpgradeKind;
  name: string;
  /** Card text. {name} prints a value at the offered level, {name%} as a percentage. */
  text: string;
  action: Action | null;
  elements: Element[];
  values: V;
  gives?: Tag[];
  /** Only offered to a build that can do all of `needs`, and at least one of `needsAny`. */
  needs?: Tag[]; needsAny?: Tag[];
  /** Chance of being offered, 1 by default. */
  weight?: number;
  unlock?: Unlock;
  /** Private memory, rebuilt at the start of every arena. */
  state?: () => S;
  /** 0 to 1: how close it is to going off, or how much it has stored. The HUD shows it as a small bar. */
  meter?: (c: Look<V, S>) => number;
  stats?: (v: Nums<V>) => Mods;
  on?: { [K in keyof Facts]?: (c: Ctx<V, S>, ev: Readonly<Facts[K]>) => void };
  change?: { [K in keyof Plans]?: (c: Look<V, S>, plan: Plans[K]) => void };
}

/** One upgrade somebody has. Its identity is what loop protection compares, so level it in place. */
export interface Owned {
  readonly def: UpgradeDef;
  level: number;
  v: Record<string, number>;
  mods: Mods;
  state: any;
}
export interface Buff { from: Owned; stat: StatId; mul: number; add: number; stacks: number; until: number }

export interface Unlock { how: string; when(career: Career): boolean }

// ---------- weapons ----------

export interface WeaponDef<U extends Use = Use> {
  /** 'auto' repeats while held, 'charge' fires on release. Flames and beams are 'auto' at about 10 a second; the view keeps the flame lit in between. */
  trigger: 'auto' | 'charge';
  /** Shots per second, at most 15, because upgrades can make it four times that. For 'charge', how many full charges fit in a second. */
  rate: number;
  mag?: number;
  reload?: number;
  /** Share of the heat bar per shot. A full bar locks the weapon until it cools. */
  heat?: number;
  damage: number;
  proc: number;
  /** One shot, for whoever holds it. Never ask who that is. */
  fire(use: U): void;
}
export interface Use {
  do: Verbs; find: Find;
  body: Actor; muzzle: Vec; aim: Vec;
  /** 0..1 for charge weapons, otherwise 1. */
  charge: number;
  damage: number; proc: number;
}
/** What a boss arm gets as well: its own values and memory. */
export interface ArmUse<V, S> extends Use { v: Nums<V>; state: S; level: number }

/** A weapon somebody is carrying. */
export interface WeaponState { id: string; ammo: number; heat: number; charge: number; readyAt: number; reloadUntil: number }

// ---------- boss parts ----------

/** When a boss uses an attack: how far away, seconds of warning, seconds between goes. Only its brain reads this. */
export interface AttackAi { range: [number, number]; warn: number; cooldown: number }
export type PartSlot = 'arm' | 'core' | 'legs';
export interface PartDef<V extends Values = any, S = any> extends UpgradeDef<V, S> {
  kind: 'part';
  boss: BossId;
  slot: PartSlot;
  /** Arms. Levels change `v`, so damage that grows belongs in `values`. */
  weapon?: WeaponDef<ArmUse<V, S>>;
  /** Legs: runs every tick for whichever body has them. */
  move?: (c: Ctx<V, S>, intent: Intent) => void;
  /** Legs that use Space while it is held. In a titan the stomp then waits until you let go. */
  holdsJump?: boolean;
  /** Cores leave it out: they change the ult instead. */
  ai?: AttackAi;
}

// ---------- titans, enemies, bosses, arenas ----------

export interface UltDef {
  radius: number;
  /** May move the titan. Runs once however many strikes follow. Returns seconds until the first strike. */
  windup?(u: UltUse): number;
  /** Use only u.at and u.aim: by a second strike the titan is already gone. May go on for seconds with `u.do.after`. */
  strike(u: UltUse): void;
}
export interface UltUse { do: Verbs; find: Find; body: Actor; at: Vec; aim: Vec; radius: number; index: number }

export interface TitanDef {
  id: TitanId;
  name: string;
  hp: number; speed: number; dashCooldown: number;
  /** Letters of WASD, never changed, so players learn them. Four normally, six on an elite. */
  code: string; eliteCode: string;
  /** Body space. */
  hatch: Vec; seat: Vec;
  volumes: readonly HitVolume[];
  weapon: WeaponDef;
  power: { cooldown: number; use(u: Use): void };
  ult: UltDef;
  ai: { prefer: [number, number]; burst: number; rest: number };
  unlock?: Unlock;
}

export interface GunDef extends WeaponDef { id: GunId; name: string; text: string; unlock?: Unlock }

export interface EnemyDef {
  id: EnemyId;
  name: string;
  /** Decides its size cap and how it is drawn. */
  kind: 'trooper' | 'swarm' | 'drone';
  hp: number; speed: number;
  /** Targets on it, such as a shield. Left out: one plain capsule. */
  volumes?: readonly HitVolume[];
  /** What the director pays for one, and the first biome it may appear in. */
  cost: number; from: BiomeId;
  weapon?: WeaponDef;
  start: string;
  /** Named states. Fill in b.intent; return another state's name to change to it. */
  brain: Record<string, (b: Mind) => string | void>;
}
export interface BossDef {
  id: BossId;
  name: string; biome: BiomeId;
  hp: number; speed: number;
  volumes: readonly HitVolume[];
  /** What it always has, whatever it rolls. Fired by `intent.fire`. */
  weapon: WeaponDef; ai: AttackAi;
  /** How many parts it rolls from its pool. */
  parts: number;
  ult: UltDef; ultCooldown: number;
  phases: { below: number; speed: number; rest: number; reinforce?: Partial<Record<EnemyId, number>> }[];
}

export interface ArenaDef {
  id: string;
  biome: BiomeId;
  name: string;
  size: Vec;
  build(b: ArenaBuilder): void;
  waves: { budget: number; titans: number; when: 'start' | 'half' | 'clear' }[];
}
export type SpawnKind = 'pilot' | 'infantry' | 'titan' | 'air';
/** `at` is always the middle of the footprint at floor level; `size` is the full size. */
export interface ArenaBuilder {
  floor(at: Vec, size: Vec): void;
  block(at: Vec, size: Vec, look?: string, yaw?: number): void;
  /** A wall with a promise: it never breaks and is always runnable. */
  wallrun(from: Vec, to: Vec, height: number, look?: string): void;
  ramp(at: Vec, size: Vec, yaw: number, pitch: number): void;
  breakable(at: Vec, size: Vec, hp: number, look: string, yaw?: number): void;
  /** Scenery nothing collides with. */
  prop(look: string, at: Vec, yaw?: number): void;
  spawn(kind: SpawnKind, at: Vec): void;
  door(at: Vec, yaw: number): void;
}
/** What building an arena produces. Collision and the renderer read the same pieces. */
export interface ArenaLayout {
  id: string; biome: BiomeId; size: Vec;
  /** solids[i] is drawn as looks[i]. Its index is its solid id. The last few have no look: the edge walls, where the backdrop shows something solid. */
  solids: SolidDef[]; looks: string[];
  props: { look: string; at: Vec; yaw: number }[];
  spawns: Record<SpawnKind, Vec[]>;
  doors: { at: Vec; yaw: number }[];
}
