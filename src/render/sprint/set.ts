import type * as THREE from 'three';
import type { SimEvent } from '../../game/core/events';
import type { RideNow, Sprint } from '../../game/sprint';
import type { Fx } from '../fx';
import type { SetDressing } from '../kits/arena';
import type { Pen } from '../kits/pen';
import type { ArenaPlan } from '../kits/types';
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

/** Everything that makes one sprint look like itself. Named after its content file. */
export interface SprintSet {
  /** What surrounds the way in the arena itself, in place of the biome's usual backdrop. */
  dressing(plan: ArenaPlan): SetDressing;
  /** Named sections of that backdrop that go when what falls behind the player has come to `end`. */
  stands: readonly { name: string; end: number }[];
  /** What it leaves behind, in the metres of the world outside. */
  outside(rnd: () => number): Item[];
  /** What it meets once it is under way. It comes round again every `loop` metres, for as long as somebody takes. */
  meets(rnd: () => number): Item[]; loop: number;
  /** Where it ends up, in the same metres. Nothing it meets comes from behind `front`. */
  end(rnd: () => number): Item[]; front: number;
  /** The skyline, without shadows: what is left behind, what repeats every `loop` metres, and what lies behind the end. */
  far(pens: Record<'past' | 'round' | 'end', Pen>, rnd: () => number): Generator<void>;
  /** Drawn in the green that means "this way", never faded by distance. */
  lights(pen: Pen): void;
  /** Where the water begins outside, and where the ship ends. */
  shore: number; bow: number;
  /** Things of its own that fly about on the ship. Hidden until its beats show them. */
  loose(rnd: () => number): Item[];
  /** `near` holds the items of `outside`, `loose` those of `loose`, each by its place in the list. */
  beats(s: Sprint, near: Movable, loose: Movable, fx: Fx, quake: Quake): Beats;
}
