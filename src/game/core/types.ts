// Every shape the simulation and its content share. Types only.
import type { Guard } from './guard';
import type { BossRig } from '../boss/rig';
import type { SolidDef } from '../collision/solids';
import type { Mind } from '../enemies/mind';
import type { TroopRig } from '../enemies/rig';
import type { TitanRig } from '../titan/rig';
import type { Rng } from '../random';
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
  /** Tick it was last hurt. */
  hurtAt: number;
  /** Titans: damage towards kneeling, and the tick it gets up again. */
  stagger: number; kneelUntil: number;
  /** Soldiers and drones: reeling and flashing until this tick, open to a glory kill. */
  dazedUntil: number;
  /** Titans: hull is gone and it blows up on this tick. It can still fire its ult. */
  doomAt: number | null;
  /** Winding up an ult whose first strike is on this tick. A doomed titan holds together until then. */
  ultAt: number | null;
  /** How worn its shield is, if it has one. See guard.ts. */
  guard: Guard;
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
  /** Elites only: what to look out for while it is still an enemy, as one short sentence. Shouted when it lands. */
  trick?: string;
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
  /** Rounds that leave the gun for each one of `mag`. The HUD counts these. */
  rounds?: number;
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
/** `mark`: guns found further into a run hit harder. 1 for everything that is not a pilot's gun. */
export interface WeaponState { id: string; mark: number; ammo: number; heat: number; charge: number; readyAt: number; reloadUntil: number }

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
  /** What the director pays for one, and the place it lives in: it turns up there and, later in the run, in the places after it. */
  cost: number; from: BiomeId | 'anywhere';
  /** Stays away while its place is the first of a run: too much to meet at the very start. */
  veteran?: boolean;
  weapon?: WeaponDef;
  start: string;
  /** Named states. Fill in b.intent; return another state's name to change to it. */
  brain: Record<string, (b: Mind) => string | void>;
}
export interface BossDef {
  id: BossId;
  name: string; biome: BiomeId;
  /** Only for one placed by hand, as in tests: in a run `BOSS_HEALTH` in run/session.ts decides, by how late it comes. */
  hp: number;
  speed: number;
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
/**
 * The stretch before a boss: half a minute on foot through something big that is going wrong.
 * One way, no locked doors, nobody has to be killed. See src/game/sprint/.
 */
export interface SprintDef {
  id: string;
  biome: BiomeId;
  name: string;
  /** What to do, in a few words for the HUD. */
  goal: string;
  size: Vec;
  /** `rng` decides which version of it this run gets. */
  build(b: SprintBuilder, rng: Rng): void;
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
/** How you get from one way point to the next. */
export type Way = 'run' | 'jump' | 'slide' | 'under' | 'wallrun' | 'grapple';
export interface SprintBuilder extends ArenaBuilder {
  /**
   * The next point of the way, in order from the start to the gate. `how` you get there from the one before.
   * Whoever falls comes back to the last one reached, so each has to be firm ground with room to stand;
   * leave `firm` false for one in the air, on a wall or on something that goes away.
   * `hook` is what to grapple on the way there, for 'grapple'. Returns its index, for `on` below.
   */
  way(at: Vec, how: Way, firm?: boolean, hook?: Vec): number;
  /** A soldier who is already standing there. */
  guard(id: EnemyId, at: Vec): void;
  /** Something to pick up on the way: gives back this much health. */
  health(at: Vec, amount: number): void;
  /** Something big that moves once: `on` is the way point that sets it off. Ready-made ones: src/game/sprint/build.ts. */
  piece(p: WayPiece): void;
  /** The boss shows itself. It hurts nobody much and nothing hurts it. Several of these are scenes for the same body, in this order. */
  cameo(c: CameoDef): void;
  /** Something hits the way again and again, with a circle on the floor first. */
  strikes(s: StrikeDef): void;
  /** The whole place is travelling. */
  ride(r: RideDef): void;
  /** What drives the player on. */
  chase(c: ChaseDef): void;
}
export interface Pose { at: Vec; yaw: number; pitch: number; roll: number }
/**
 * A crane, a plate of a hull, a mast: one box that stands at `from` until something sets it off, then moves to `to`. It is only ever solid while it stands still, so it can never crush or carry anybody.
 * `at` is the middle of its foot and it turns about that point, so a mast falls over by its pitch alone.
 * No roll where it is solid: collision has none.
 */
export interface PieceDef {
  id: string; look: string; size: Vec;
  from: Pose; to: Pose;
  /** Seconds from whatever sets it off until it moves, and how long that takes. */
  wait: number; seconds: number;
  /**
   * 'fall' speeds up, 'slide' eases in and out, 'burst' is thrown: up first, then down to `to`. 'stamp' comes down on `to`, stands there a moment and goes back up to `from`.
   * 'tip' falls as well, but it is a floor: whoever stands on it goes down with it.
   */
  curve: 'fall' | 'slide' | 'burst' | 'stamp' | 'tip';
  /** When it is something to stand on or run into. */
  solid: 'before' | 'after' | 'both' | 'never';
}
/** One of a sprint: the player sets it off by reaching this way point. */
export interface WayPiece extends PieceDef {
  on: number;
  /** It goes again once the player has got to this way point: a road that nobody needs any more. */
  until?: number;
}
/**
 * The boss comes from `from` to `to` in `rises` seconds (0: it has been there all along), does what it `does`, and goes back once the player has got to
 * way point `past`. Between two scenes it waits, unseen, at the next `from`. Keep that within 12 m under the lowest floor.
 */
export interface CameoDef {
  on: number; wait: number; rises: number;
  from: Vec; to: Vec; yaw: number;
  past: number;
  /** Printed under its name when it appears: what to do about it, in a few plain words. Null: nothing is printed. */
  advice: string | null;
  /** It comes without a word: no name, no line from the crew. For a look at it from afar before its scene. */
  quiet?: boolean;
  does: CameoAct;
}
export type CameoAct =
  /** Stands in the way. Whoever stands about between `edge` and `edge` + `reach` metres short of it along x has its fists come down on them, with a circle first, and whoever flies by has it swing at them: that one always misses. */
  | { k: 'blocks'; edge: number; reach: number }
  /** Has eyes only for `at`, and brings both fists down on it: each blow lands `wait` seconds after way point `on` was reached, 0.6 at least. Give a piece the same `on` and `wait`, and it breaks with the blow. After the last one it goes for whoever is still about. */
  | { k: 'works'; at: Vec; blows: { on: number; wait: number }[] }
  /** Keeps level with the player, `ahead` metres further along x, with y and z from `to`. It throws whatever `strikes` there are while it is there. */
  | { k: 'beside'; ahead: number }
  /** Its foot comes down on `at` once it is there, with a circle `radius` metres wide first. Pieces with the same `on` and a `wait` of `wait` + `rises` break with it. */
  | { k: 'steps'; at: Vec; radius: number };
/**
 * Lightning, shells, bursting pipes: a circle on the floor for `warn` seconds, then it hits. From way point `on` until `until` is reached, one every `every` seconds.
 * It stings whoever stands in the circle, by 10 at most, and never comes down where the player is put back after a fall. Whoever stands about has one of those `ahead` come down on them.
 */
export interface StrikeDef {
  /** What it is, for the view and the sound: 'pipe', 'bolt', 'shell'. */
  look: string;
  on: number; until: number; wait: number; every: number;
  warn: number; radius: number; hurts: number;
  /** Where, one after the other and then from the first again. Or somewhere on the floor of the way ahead of the player: this many metres on, at most `aside` to either side of it. */
  spots: readonly Vec[] | { ahead: [number, number]; aside: number };
}
/**
 * What drives the player on: all floors (`FALLS` in src/game/sprint/chase.ts) go, box by box. So build them in short sections.
 * It keeps close behind whoever runs, never passes the last way point they reached, and stings whoever lets it catch up.
 * 'along': the place comes apart from `from` towards +x as far as `to`. 'below': something rises from the height `from` to `to`, and whoever falls into it has fallen.
 */
export interface ChaseDef {
  way: 'along' | 'below';
  on: number; wait: number; from: number; to: number;
  /** Metres a second, faster if the player gets far ahead. */
  speed: number;
  /** Half the width of the way, for what blows up along its sides. */
  half: number;
  /** The floor stays, and so does everything on it: gunfire comes after the player, not the end of the place. It hurts nobody by itself; give it `strikes` that do. */
  holds?: boolean;
  /** It goes no further than `at` until `wait` seconds after way point `until`, and stings nobody meanwhile: for when there is something to look at. In order. */
  stops?: readonly { at: number; until: number; wait: number }[];
  /** Printed big when it starts, and what to do about it, printed below: a few plain words each. Null: the boss says it. */
  shout: string | null; advice: string | null;
}
/**
 * The place itself is on the move, straight towards +x. In the simulation it stands still: the view moves
 * the rest of the world past it. `rideAt` in src/game/sprint/ride.ts says where it is on any tick.
 */
export interface RideDef {
  /** Way point that sets it off, and seconds from there. 0 and 0: it has been going all along. */
  on: number; wait: number;
  /** Down a slope first, faster all the way, and into the water. Null: it goes at `cruise` from the start, as steady as a train. */
  slide: { seconds: number; metres: number } | null;
  /** Metres a second, for as long as the player takes. */
  cruise: number;
  /** What it runs into: metres from where it starts, and the last stretch before that, with the way point that begins it and seconds until it hits. Null: it never ends. */
  end: { metres: number; last: { on: number; metres: number; seconds: number } } | null;
}
/**
 * An arena that changes once, in the pause before its last wave. The file is called after the arena.
 * How to write one: src/game/director/change.ts.
 */
export interface ChangeDef {
  id: string;
  name: string;
  /** Printed big, and what to do about it, printed below: a few plain words each. */
  shout: string; advice: string;
  /** Seconds from the siren until it begins. */
  warn: number;
  /** `rng` decides which version of it this run gets. */
  build(b: ChangeBuilder, rng: Rng): void;
}
export interface ChangeBuilder {
  /** Where everybody has to look: the middle of it, up where it can be seen. */
  look(at: Vec): void;
  /** Something big that moves once. `wait` counts from the moment the change begins. */
  piece(p: PieceDef): void;
  /**
   * Boxes of the arena that are gone from then on: all with this look whose middle is within `radius` metres of `at`,
   * seen from above. `wait` seconds after the change begins.
   */
  gone(look: string, at: Vec, radius?: number, wait?: number): void;
  /** The box with this look nearest to `at` comes loose and moves to `to`: a gate, a stack, a piece of floor. */
  loosen(look: string, at: Vec, p: Pick<PieceDef, 'id' | 'wait' | 'seconds' | 'curve' | 'solid'> & { to: Partial<Pose> }): void;
  /** A piece of floor drops out of the world, `wait` seconds after the change begins. Nothing is left there. */
  drop(look: string, at: Vec, wait?: number): void;
  /** At most one. */
  liquid(l: LiquidDef): void;
  /** Every few seconds this spot throws whoever stands on it about `high` metres up. It shows before it does. */
  vent(at: Vec, radius: number, high: number): void;
  /** Share of the usual weight that everybody has during the last wave: at 0.5 a jump goes twice as high. */
  gravity(share: number): void;
  /** Where enemies come from as well, from then on. The elite lands on one of the titan spots, whichever suits where the player is. */
  spawn(kind: Exclude<SpawnKind, 'pilot'>, at: Vec): void;
  /** Where the new part begins: the foot of a ramp, the first sheet of ice. A green arrow with this name, three words at most, leads to the nearest one until the player is within `near` metres of one, 5 if left out. */
  way(at: Vec, name: string, near?: number): void;
}
/**
 * A level that rises or falls between two heights. It lies over every floor of its area that is lower.
 * People are slow in it and titans wade. Acid burns as well, but never takes the last of the player's health.
 */
export interface LiquidDef {
  look: 'water' | 'acid';
  from: number; to: number;
  /** Seconds after the change begins, and how long it takes. */
  wait?: number; seconds: number;
  /** Seen from above. Left out: everywhere. */
  area?: { x: number; z: number; w: number; d: number };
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
