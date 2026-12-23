// What a sprint remembers. The view, HUD, sound and voice read it from `world.sprint`.
import type { SolidGrid } from '../collision/solids';
import type { Actor, ArenaLayout, CameoDef, ChaseDef, PieceDef, RideDef, StrikeDef, Tow, Way, WayPiece } from '../core/types';
import type { Vec } from '../core/vec';
import type { BossId, EnemyId } from '../core/vocab';
import type { Hazards } from '../director/hazards';

/** `hook` is what to grapple to get there. */
export interface WayPoint { at: Vec; how: Way; firm: boolean; hook?: Vec }
/** What building one produces: an arena like any other, and everything that is only here. */
export interface SprintPlan {
  arena: ArenaLayout;
  ways: WayPoint[];
  guards: { id: EnemyId; at: Vec }[];
  health: { at: Vec; amount: number }[];
  pieces: WayPiece[];
  cameos: CameoDef[];
  strikes: StrikeDef[];
  ride: RideDef | null;
  chase: ChaseDef | null;
}

/** Moves from tick `movesAt` to `restsAt`. Both are null until something sets it off. `poseOf` says where it is. */
export interface Piece<D extends PieceDef = PieceDef> {
  readonly def: D;
  movesAt: number | null; restsAt: number | null;
  /** Its box in `world.solids` while it is one. */
  solid: number | null;
  /** Where it ends up, by itself, to ask who is in the way. Null if it is not solid there. */
  readonly end: SolidGrid | null;
  /** Tick on which it left again, with the deck it lay on. */
  goneAt: number | null;
}

/** Ticks, null until known. `rideAt` turns them into a place, a speed and a shake. */
export interface Ride {
  readonly def: RideDef;
  from: number | null;
  /** The last stretch begins, and it hits. */
  lastFrom: number | null; hitsAt: number | null;
}

/** One scene of the boss. `who` is there from the start, unseen at the first `def.from`, so that nothing has to be built when it appears. All scenes share it. */
export interface Cameo {
  readonly def: CameoDef; readonly who: number;
  /** What holds it where this module puts it. */
  readonly line: Tow;
  /** Ticks at which it comes and at which it starts to go again. */
  from: number | null; until: number | null; over: boolean;
  /** Where its fists come down and when, and when it may raise them again. */
  readonly slam: Vec; slamAt: number | null; readyAt: number;
  /** Whether it has swung at the player on this flight. */
  swung: boolean;
  /** Ticks at which its blows land, for one that works at something. Null until something sets them off. */
  readonly blows: (number | null)[];
  /** Where it is along x while it keeps level with the player. */
  level: number | null;
}

/** `live`: the circles that are there now. */
export interface Strikes {
  readonly def: StrikeDef;
  /** Tick of the next one, null until something sets it off, and how many there have been. */
  nextAt: number | null; count: number;
  readonly live: { at: Vec; markedAt: number; hitsAt: number }[];
  /** Tick of the last one that was meant for somebody standing about. */
  aimedAt: number;
}

/** `at` is how far it has come: along x, or as a height. */
export interface Chase {
  readonly def: ChaseDef;
  from: number | null; at: number;
  /** The same as a share of the whole way, to compare with `progress`. */
  share: number;
  /** Ticks the player has been too close to it. */
  close: number;
  /** For each of its stops: the tick it goes on. */
  readonly goesOn: number[];
  /** Only from below: the tick it began to boil up over the floor of somebody who waits for it, how high it goes, and how far over `at` it stands right now. */
  surgedAt: number | null; peak: number; surge: number;
  /** Boxes that go, the nearest first, and the tick each of them did. `breaks`: into pieces, like cover anywhere else. */
  readonly goes: { readonly solid: number; readonly end: number; readonly breaks: boolean; goneAt: number | null }[];
}

export interface Sprint {
  readonly id: string; readonly name: string; readonly goal: string;
  readonly boss: BossId;
  readonly ways: readonly WayPoint[];
  readonly startedAt: number;
  /** Index of the last way point reached. 0 is the start, the last one the gate. */
  reached: number;
  /** 0..1 along the way, by distance. For the HUD and the music; it never goes down. */
  progress: number;
  /** Tick the gate was reached. */
  doneAt: number | null;
  falls: number;
  /** Falls since the last new way point. */
  stumbles: number;
  fellAt: number;
  /** Where the player has been about since that tick: a few metres to and fro is standing still. */
  readonly stands: { readonly at: Vec; since: number };
  readonly pieces: Piece<WayPiece>[];
  readonly health: { at: Vec; amount: number; taken: boolean }[];
  readonly cameos: Cameo[];
  readonly strikes: Strikes[];
  readonly ride: Ride | null;
  readonly chase: Chase | null;
  /** Who stands guard. `post` is the way point they stand at, `start` the state they wake up in. */
  readonly guards: { who: Actor; start: string; post: number; awake: boolean }[];
  readonly hazards: Hazards;
}
