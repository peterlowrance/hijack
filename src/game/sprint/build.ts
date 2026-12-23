// Ready-made big moments for the stretch before a boss, on top of director/build.ts.
import type { Pose, SprintBuilder } from '../core/types';
import { add, scale, vec, type Vec } from '../core/vec';
import { sloping } from '../director/build';
import { PILOT } from '../player/tuning';

interface Topples {
  id: string; look: string;
  /** Middle of its foot while it stands. */
  foot: Vec;
  /** The edge to step on to it from once it lies there: the middle of the near end of its upper side. */
  edge: Vec;
  /** Which way it falls: PI / 2 is +x. */
  yaw: number;
  tall: number; wide: number; thick: number;
  /** How much lower its far end comes to lie. */
  drop: number;
  on: number; wait: number; seconds: number;
  /** It goes again once this way point is reached. */
  until?: number;
}

/** A tower that breaks off at its foot, falls away from the player and lies there as a road down. Returns the far end of that road. */
export function topples(b: SprintBuilder, { id, look, foot, edge, yaw, tall, wide, thick, drop, on, wait, seconds, until }: Topples): Vec {
  const down = Math.asin(drop / tall), pitch = Math.PI / 2 + down, way = vec(Math.sin(yaw), 0, Math.cos(yaw)), up = add(scale(way, Math.sin(down)), vec(0, Math.cos(down)));
  b.piece({ id, look, size: vec(wide, tall, thick), from: { at: foot, yaw, pitch: 0, roll: 0 }, to: { at: add(edge, up, -thick / 2), yaw, pitch, roll: 0 }, on, wait, seconds, until, curve: 'fall', solid: 'both' });
  return add(add(edge, way, tall * Math.cos(down)), vec(0, -drop));
}

interface Tips {
  id: string; look: string;
  /** The middle of the edge that stays where it is, on its upper side. */
  edge: Vec;
  /** From there to its far end: PI / 2 is +x. */
  yaw: number;
  long: number; wide: number; thick: number;
  drop: number;
  on: number; wait: number;
}

/** A floor whose far end gives way: whoever stands on it goes down with it and finds themselves on a slope. Hold C and it is a slide. Returns its far end. */
export function tips(b: SprintBuilder, { id, look, edge, yaw, long, wide, thick, drop, on, wait }: Tips): Vec {
  const down = Math.asin(drop / long), way = vec(Math.sin(yaw), 0, Math.cos(yaw)), far = add(add(edge, way, long * Math.cos(down)), vec(0, -drop));
  // Both ways round, or it would turn over on the way.
  const to = sloping(edge, far, thick), from: Pose = { at: add(add(edge, way, long / 2), vec(0, -thick)), yaw: to.yaw, pitch: 0, roll: 0 };
  b.piece({ id, look, size: vec(wide, thick, long), from, to, on, wait, seconds: Math.sqrt((2 * drop) / PILOT.gravity) * 1.15, curve: 'tip', solid: 'both' });
  return far;
}
