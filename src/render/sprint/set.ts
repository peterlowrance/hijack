import type * as THREE from 'three';
import type { SimEvent } from '../../game/core/events';
import type { PieceDef } from '../../game/core/types';
import type { RideNow, Sprint } from '../../game/sprint';
import type { Pool } from '../changes/pool';
import type { Fx } from '../fx';
import type { SetDressing } from '../kits/arena';
import type { HorizonColossus } from '../kits/graveyard/colossus';
import type { Pen } from '../kits/pen';
import type { ArenaPlan, Look } from '../kits/types';
import type { Frame } from '../part';
import type { Item } from './stage';

/** Shakes the view around a place: how hard, and metres to where nothing is felt. */
export type Quake = (at: { x: number; y: number; z: number }, amount: number, reach: number) => void;

export interface Movable {
  put(item: number, at: THREE.Matrix4): void;
  show(item: number, on: boolean): void;
}

/** What goes on in one sprint beyond its pieces: the parts of the show that belong to this place only. */
export interface Beats {
  event(ev: SimEvent): void;
  /** `ride` is where the place is right now; `now` the tick, which may lie between two. */
  sync(f: Frame, ride: Readonly<RideNow>, now: number): void;
}
/** What the beats have to work with. */
export interface Props {
  s: Sprint;
  /** The items of `travels.outside` and those of `loose`, each by its place in the list. */
  near: Movable; loose: Movable;
  fx: Fx; quake: Quake;
  /** The Colossus on the horizon, for the Graveyard only. There it is the boss of the run: the body in the simulation is not drawn. */
  horizon: HorizonColossus | null;
  /** One of its feet has come down: the sound of it. */
  tread(at: { x: number; y: number; z: number }): void;
  /** Null unless the set has a `flood`. It lies at `chase.at` + `chase.surge`. */
  pool: Pool | null;
  /** Leans everything outside, in radians, for a place that tips over and does not travel. Set it whenever it changes. */
  lean: { roll: number; pitch: number };
  /** Shows the gate and its green lights, or hides them: for one that only comes along later. It is there unless you say so. */
  gate(on: boolean): void;
}

/** The world going past a place that travels (`b.ride`). */
export interface Travels {
  /** What it leaves behind, in the metres of the world outside. */
  outside(rnd: () => number): Item[];
  /** What it meets once it is under way. It comes round again every `loop` metres, for as long as somebody takes. */
  meets(rnd: () => number): Item[]; loop: number;
  /** Where it ends up, in the same metres. Nothing it meets comes from behind `front`. */
  end(rnd: () => number): Item[]; front: number;
  /** The skyline, without shadows: what is left behind, what repeats every `loop` metres, and what lies behind the end. */
  far(pens: Record<'past' | 'round' | 'end', Pen>, rnd: () => number): Generator<void>;
  /** Where the land it sets off from ends: it meets nothing before that. */
  shore: number;
  /** Open water from the shore on, with foam round a hull that ends at `bow`. */
  sea?: { bow: number };
}

/** What rises in a chase from below: one sheet of acid. */
export interface Flood {
  area: { x: number; z: number; w: number; d: number };
  /** Where it pours out at first. */
  from(plan: ArenaPlan): { x: number; z: number };
  /** Looks of the boxes that stick out of it all the way up: it foams round them. */
  round: readonly string[];
}

/** Everything that makes one sprint look like itself. Named after its content file. */
export interface SprintSet {
  /** What surrounds the way in the arena itself, in place of the biome's usual backdrop. */
  dressing(plan: ArenaPlan): SetDressing;
  /** Named sections of that backdrop that go when what drives the player on has come to `end`. */
  stands?: readonly { name: string; end: number }[];
  /** Drawings of its own for the boxes with these looks, instead of the kit's. */
  looks?: Record<string, Look>;
  /** The way winds over itself: its boxes and pieces throw no shadows, or half of it would always lie in the shade of the other half. */
  winds?: boolean;
  /** Its pieces by their look, each standing on its foot. */
  pieces: Record<string, (pen: Pen, def: PieceDef) => void>;
  /** What stays where a piece that falls over has broken off. */
  stump?(pen: Pen, def: PieceDef): void;
  /** Drawn in the green that means "this way", never faded by distance. */
  lights(pen: Pen, plan: ArenaPlan): void;
  /** Things of its own that fly about. Hidden until its beats show them. */
  loose?(rnd: () => number, plan: ArenaPlan): Item[];
  /** One or the other: the skyline of a place that stays where it is, without shadows, or the world going past. */
  skyline?(pen: Pen, rnd: () => number, plan: ArenaPlan): Generator<void>;
  travels?: Travels;
  flood?: Flood;
  beats(on: Props): Beats;
}
