// Where things in the world end up on the screen. Pure sums, no DOM.
import type { Vec } from '../../game/core/vec';

/** Column-major 4x4, exactly what three.js calls `projection * inverse camera`. */
export type ViewMatrix = ArrayLike<number>;

/** `x`, `y` are 0..1 across the screen. On an edge, `angle` is which way the arrow points, clockwise from up. */
export interface Spot { x: number; y: number; edge: boolean; angle: number }

/** Room left around the edges: chosen so no marker lands on the health, the ammo or the boss bar. */
const LEFT = 0.07, RIGHT = 0.93, TOP = 0.16, BOTTOM = 0.74;

/** Puts a world point on the screen, or on the edge nearest to it when it is out of view. */
export function toScreen(m: ViewMatrix, at: Vec, aspect: number, out: Spot): Spot {
  const { x, y, z } = at;
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  let sx = m[0] * x + m[4] * y + m[8] * z + m[12], sy = m[1] * x + m[5] * y + m[9] * z + m[13];
  const behind = w <= 0.01;
  if (!behind) { sx /= w; sy /= w; }
  out.x = sx / 2 + 0.5; out.y = 0.5 - sy / 2;
  out.edge = behind || out.x < LEFT || out.x > RIGHT || out.y < TOP || out.y > BOTTOM;
  out.angle = 0;
  if (!out.edge) return out;
  // A point behind you is best reached by turning, so its arrow sits low on the side to turn to.
  let dx = sx * aspect, dy = behind ? -Math.abs(sy) - Math.abs(sx) * 0.4 : sy;
  if (dx === 0 && dy === 0) dy = -1;
  const l = Math.hypot(dx, dy);
  dx /= l; dy /= l;
  // An oval through the middle of the screen, so the arrow glides round instead of sticking in corners.
  out.x = 0.5 + dx * (RIGHT - 0.5);
  out.y = (TOP + BOTTOM) / 2 - dy * ((BOTTOM - TOP) / 2);
  out.angle = Math.atan2(dx, dy);
  return out;
}

/** Where a name tag over someone's head goes: kept on the screen for the one being looked at, otherwise only where it falls. False when there is none to draw. */
export function overhead(m: ViewMatrix, at: Vec, keep: boolean, out: { x: number; y: number }): boolean {
  const { x, y, z } = at, w = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (w <= 0.5) return false;
  const sx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w / 2 + 0.5, sy = 0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w / 2;
  if (!keep && (sx < 0.04 || sx > 0.96 || sy < 0.1 || sy > 0.8)) return false;
  // Clear of the goal, the boss and the countdown at the top, and of the prompt below.
  out.x = keep ? Math.min(0.86, Math.max(0.14, sx)) : sx; out.y = keep ? Math.min(0.54, Math.max(0.27, sy)) : sy;
  return true;
}

/** Which side something is on, clockwise from straight ahead, for a viewer looking along `yaw`. */
export function sideOf(from: Vec, yaw: number, at: Vec): number {
  const dx = at.x - from.x, dz = at.z - from.z, s = Math.sin(yaw), c = Math.cos(yaw);
  return Math.atan2(dx * c - dz * s, -dx * s - dz * c);
}
