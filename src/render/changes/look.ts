import * as THREE from 'three';
import type { SimEvent } from '../../game/core/events';
import type { PieceDef, Pose } from '../../game/core/types';
import type { WorldView } from '../../game/core/world';
import type { Fx } from '../fx';
import type { ArenaView, HorizonColossus } from '../kits';
import { Pen } from '../kits/pen';
import type { Look, LookContext } from '../kits/types';
import type { Frame } from '../part';
import type { Quake } from '../sprint/set';
import type { Item } from '../sprint/stage';
import type { Pool } from './pool';

/**
 * What makes one change look like itself. Without one it is drawn with its kit's looks, which works; this makes it special.
 *
 * To write one, add changes/arenas/<arena id>.ts with `export default changeLook({ ... })`. Everything in it is optional, and it may
 * only show things: what is solid, and when, is in game/content/changes/<arena id>.ts.
 *  1. `draw`: a drawing for a piece, by its id, or for all pieces with a look. Built while the curtain is shut. The pen stands at the middle of the
 *     piece's foot: x -w/2..w/2, y 0..h, z -d/2..d/2, and what you draw has to fill that box, because that is what people stand on.
 *     Trim may stick out where nobody walks. A piece that ends up lying is drawn standing; `flat(look)` turns the pen, so that a
 *     drawing made for things that lie, like the kit's, has its top on top in the end.
 *  2. `hidden`: ids of pieces nobody should see before they move, because they start in mid-air or in the open.
 *  3. `lands`: how a piece comes down, if not by its size: 'quiet' for no dust and no shake. The same by look for boxes that go:
 *     they break, but without a blast.
 *  4. `extras`: more things of your own (see `Item` in sprint/stage.ts), hidden until your `beats` show them.
 *     `pool`: what the water or acid covers in the picture, if that is more than in the rules: outside a broken gate, say.
 *  5. `beats`: what happens when. It is made once per room; `event` and `sync` are called as for any ViewPart, `sync` with seconds
 *     since the siren and since the change began (below 0: not yet). Allocate nothing in `sync`.
 *  6. In `Show`: `pieces` and `extras` move and hide what is on the stage, `arena.showProps` and `arena.showEdge` hide plants, or a
 *     gate of the backdrop, `fx` has all the effects, `quake` shakes, `pool` is the water or acid (`ring`, `wave`, `spill`, `swirl`), `level` its height.
 *     `goes` are the boxes that will not be there any more: shake them first.
 */
export interface ChangeLook {
  draw?: Record<string, Look>;
  hidden?: readonly string[];
  lands?: Record<string, 'quiet'>;
  pool?(size: { x: number; z: number }): { x: number; z: number; w: number; d: number };
  extras?(rnd: () => number, plan: NonNullable<WorldView['fight']['change']>['plan']): Item[];
  beats?(show: Show): ChangeBeats;
}
export const changeLook = (s: ChangeLook): ChangeLook => s;

export interface Movable {
  put(item: number, at: THREE.Matrix4): void;
  show(item: number, on: boolean): void;
}
export interface Show {
  change: WorldView['fight']['change'];
  arena: ArenaView;
  /** The boss of the graveyard on the horizon, or null anywhere else. It is on its round again in every new picture, until your beats put it somewhere. */
  horizon: HorizonColossus | null;
  /** By their index in `change.pieces`. The view puts them where they are before your beats run, so whatever you do comes on top. */
  pieces: Movable;
  /** The boxes that go, as they stand until then, by their index in `change.plan.goes`. `arena.placeOf` is where. */
  goes: Movable;
  /** By their index in what `extras` gave. */
  extras: Movable;
  fx: Fx;
  quake: Quake;
  pool: Pool;
  /** Height of the water or acid right now, or -Infinity. */
  level(): number;
}
export interface ChangeBeats {
  event?(ev: SimEvent, w: WorldView): void;
  /** Seconds since the siren, and since it began to move. */
  sync?(f: Frame, warned: number, moved: number): void;
}

const o = new THREE.Matrix4(), turn = new THREE.Euler(0, 0, 0, 'YXZ');
/** Where something stands or lies, for `put`. The same matrix every time: use it before you ask again. */
export const posed = ({ x, y, z }: Pose['at'], yaw = 0, pitch = 0, roll = 0): THREE.Matrix4 => o.makeRotationFromEuler(turn.set(pitch, yaw, roll)).setPosition(x, y, z);
/** Where the piece with this name is in the list. */
export const indexOf = (show: Pick<Show, 'change'>, id: string): number => show.change.pieces.findIndex((q) => q.def.id === id);

/** A piece that is `size.y` long and ends up on its side: pitched by about a quarter turn. */
export const lies = ({ size, to }: Pick<PieceDef, 'size' | 'to'>): boolean => Math.abs(to.pitch) > 0.8 && Math.abs(to.pitch) < 2.4 && size.y > size.z;
/** Turns a drawing of something that lies along z so that it fills the standing box, with its top where the sky will be. */
export const flat = (look: Look, falls: number): Look => (pen: Pen, box: LookContext) => {
  // On a pen of its own: curved skins (`Brush` in the refinery's kit) go straight to the paper and would miss a turn of this one.
  const s = falls > 0 ? 1 : -1, own = new Pen(pen.atlas);
  look(own, { ...box, h: box.d, d: box.h, occupied: () => false });
  pen.stamp(own, new THREE.Matrix4().makeRotationX((-s * Math.PI) / 2).setPosition(0, box.h / 2, (s * box.d) / 2));
};
