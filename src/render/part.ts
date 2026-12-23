import type * as THREE from 'three';
import type { SimEvent } from '../game/core/events';
import type { Vec } from '../game/core/vec';
import type { WorldView } from '../game/core/world';
import { covers, levelOf, type Liquid } from '../game/director/liquid';
import { PILOT } from '../game/player/tuning';

/** One body as the view sees it: read only. */
export type Body = WorldView['actors'][number];

/** Everything a part of the view needs to draw one frame. Reused every frame, so never keep it. */
export interface Frame {
  w: WorldView;
  /** How far between the last two ticks we are, 0..1. */
  alpha: number;
  /** Real seconds since the last frame. */
  dt: number;
  /** Game seconds since the last frame: fewer in slow motion, none while a hit freezes the picture. */
  gameDt: number;
  /** Game seconds since the world began. */
  time: number;
  camera: THREE.PerspectiveCamera;
}

/**
 * Finds the visible end of a body's gun, or of the boss part `source` if it wears that.
 * False when it has neither, or is not drawn.
 */
export type Barrel = (body: number, out: THREE.Vector3, source?: string | null) => boolean;

/** One system of the view. It reads the world and never writes to it. */
export interface ViewPart {
  /** Something happened during the ticks since the last frame. Comes before `sync`. */
  event?(ev: SimEvent, w: WorldView): void;
  /** Once per drawn frame, after the camera. */
  sync(f: Frame): void;
  /** A new room: forget every body. */
  clear?(): void;
  dispose(): void;
}

/** Feet of a body between its last two ticks. */
export function between<T extends { x: number; y: number; z: number }>(a: { prev: Readonly<Vec>; pos: Readonly<Vec> }, alpha: number, out: T): T {
  out.x = a.prev.x + (a.pos.x - a.prev.x) * alpha;
  out.y = a.prev.y + (a.pos.y - a.prev.y) * alpha;
  out.z = a.prev.z + (a.pos.z - a.prev.z) * alpha;
  return out;
}

export const findBody = (w: WorldView, id: number | null): Body | undefined => (id === null ? undefined : w.actors.find((a) => a.id === id));

/** The body the player is moving right now: the pilot, or the titan around them. */
export const playerBody = (w: WorldView): Body => (w.player.pilot.seat ?? w.player.pilot) as Body;

/** The view is through the cockpit window. Until then a steal is watched from outside: see theft.ts. */
export function inside(w: WorldView): boolean {
  const { pilot, mode } = w.player;
  return pilot.seat !== null && (mode.k !== 'boarding' || w.tick - mode.since >= PILOT.seatAt);
}

const from = { x: 0, y: 0, z: 0 };
const DOWN = { x: 0, y: -1, z: 0 };
/** Height of the ground under a point, or `miss` when there is none within 40 m. Somebody wading stands under the water: then it is the surface, where a ring can be seen. */
export function floorUnder(w: WorldView, x: number, y: number, z: number, miss = y): number {
  from.x = x; from.y = y + 0.6; from.z = z;
  const hit = w.solids.ray(from, DOWN, 40), floor = hit ? from.y - hit.dist : miss, l = w.fight?.change?.liquid;
  if (!l || l.from === null || w.tick < l.from || !covers(l.def, x, z)) return floor;
  const level = levelOf(l as Liquid, w.tick);
  return level > floor && level < y + WADE ? level : floor;
}
/** Metres from a wader's feet up to the surface, at most. */
const WADE = 2;

/** Metres a shot along `aim` goes before something stops it, for hooks and chains that have to be drawn that long. */
export function shotReach(w: WorldView, at: Readonly<Vec>, aim: Readonly<Vec>, by: number, most = 60): number {
  let far = w.solids.ray(at, aim, most)?.dist ?? most;
  for (const a of w.actors) {
    if (a.id === by || !a.alive || a.seat) continue;
    const x = a.pos.x - at.x, y = a.pos.y + a.height / 2 - at.y, z = a.pos.z - at.z, along = x * aim.x + y * aim.y + z * aim.z;
    if (along > 0 && along < far && Math.hypot(x - aim.x * along, y - aim.y * along, z - aim.z * along) < a.radius + a.height / 2) far = along;
  }
  return far;
}

/** Turns a value towards a goal at a rate per second, the same at every frame rate. */
export const ease = (now: number, goal: number, rate: number, dt: number): number => goal + (now - goal) * Math.exp(-rate * dt);
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/**
 * The simulation puts a body on top of a ledge in a single tick. This lets the
 * picture rise there over a moment instead. Ramps and jumps pass through untouched.
 */
export class LedgeEase {
  private y = NaN;
  private behind = 0;
  /** Where to draw the feet that are really at `y`. */
  at(y: number, body: Body, dt: number): number {
    const up = y - this.y, slope = Math.hypot(body.vel.x, body.vel.z) * dt * 0.8 + 0.05;
    if (body.grounded && up > slope && up < 2.6) this.behind += up;
    this.behind = ease(this.behind, 0, 11, dt);
    this.y = y;
    return y - this.behind;
  }
  cut(): void { this.y = NaN; this.behind = 0; }
}
export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (t: number): number => t * t * (3 - 2 * t);
