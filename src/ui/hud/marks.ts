// Where things in the world end up on the screen. Pure sums, no DOM.
import type { Vec } from '../../game/core/vec';

/** Column-major 4x4, exactly what three.js calls `projection * inverse camera`. */
export type ViewMatrix = ArrayLike<number>;

/** `x`, `y` are 0..1 across the screen. On an edge, `angle` is which way the arrow points, clockwise from up. */
export interface Spot { x: number; y: number; edge: boolean; angle: number }

/** The part of the screen markers keep to. */
export interface Room { left: number; right: number; top: number; bottom: number }
/** On foot: clear of the health, the ammo and the boss bar. */
export const OPEN: Room = { left: 0.07, right: 0.93, top: 0.16, bottom: 0.74 };
/** On foot in a boss fight its bar hangs lower, and lower still with an order under it. */
export const UNDER_BOSS: Room = { ...OPEN, top: 0.24 }, UNDER_ORDER: Room = { ...OPEN, top: 0.32 };
/** In a titan: only the glass. The crew's words and what is ready stand left and right of it, the fight's news above. */
export const GLASS: Room = { left: 0.25, right: 0.76, top: 0.2, bottom: 0.6 };

/** Puts a world point on the screen, or on the edge nearest to it when it is out of view. */
export function toScreen(m: ViewMatrix, at: Vec, aspect: number, out: Spot, room: Room = OPEN): Spot {
  const { x, y, z } = at, { left, right, top, bottom } = room;
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  let sx = m[0] * x + m[4] * y + m[8] * z + m[12], sy = m[1] * x + m[5] * y + m[9] * z + m[13];
  const behind = w <= 0.01;
  if (!behind) { sx /= w; sy /= w; }
  out.x = sx / 2 + 0.5; out.y = 0.5 - sy / 2;
  out.edge = behind || out.x < left || out.x > right || out.y < top || out.y > bottom;
  out.angle = 0;
  if (!out.edge) return out;
  // A point behind you is best reached by turning, so its arrow sits low on the side to turn to.
  let dx = sx * aspect, dy = behind ? -Math.abs(sy) - Math.abs(sx) * 0.4 : sy;
  if (dx === 0 && dy === 0) dy = -1;
  const l = Math.hypot(dx, dy);
  dx /= l; dy /= l;
  // An oval through the middle of the screen, so the arrow glides round instead of sticking in corners.
  out.x = (left + right) / 2 + dx * ((right - left) / 2);
  out.y = (top + bottom) / 2 - dy * ((bottom - top) / 2);
  out.angle = Math.atan2(dx, dy);
  return out;
}

/** On foot a name may stand a little nearer to the edge than a marker. */
const NAMES: Room = { left: 0.06, right: 0.94, top: 0.1, bottom: 0.8 };

/** Where a name tag over someone's head goes: kept on the screen for the one being looked at, no higher than `keep`, otherwise only where it falls. False when there is none to draw. */
export function overhead(m: ViewMatrix, at: Vec, keep: number | null, out: { x: number; y: number }, { left, right, top, bottom }: Room = NAMES): boolean {
  const { x, y, z } = at, w = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (w <= 0.5) return false;
  const sx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w / 2 + 0.5, sy = 0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w / 2;
  if (keep === null && (sx < left || sx > right || sy < top || sy > bottom)) return false;
  // Clear of what is at the top, and of the prompt below.
  out.x = keep === null ? sx : Math.min(0.86, Math.max(0.14, sx)); out.y = keep === null ? sy : Math.min(0.54, Math.max(keep, sy));
  return true;
}

/** Which side something is on, clockwise from straight ahead, for a viewer looking along `yaw`. */
export function sideOf(from: Vec, yaw: number, at: Vec): number {
  const dx = at.x - from.x, dz = at.z - from.z, s = Math.sin(yaw), c = Math.cos(yaw);
  return Math.atan2(dx * c - dz * s, -dx * s - dz * c);
}

/** Words already on the screen this frame, so that no two are printed over each other. */
export class Labels {
  private readonly boxes: { x: number; y: number; w: number; h: number }[] = [];
  private n = 0;
  clear(): void { this.n = 0; }
  /** Takes the place if it is free. The middle, and half the width and height, as shares of the screen. */
  take(x: number, y: number, w: number, h: number): boolean {
    for (let i = 0; i < this.n; i++) { const b = this.boxes[i]; if (Math.abs(b.x - x) < b.w + w && Math.abs(b.y - y) < b.h + h) return false; }
    const b = (this.boxes[this.n++] ??= { x: 0, y: 0, w: 0, h: 0 });
    b.x = x; b.y = y; b.w = w; b.h = h;
    return true;
  }
}
/** Half the width of a small label, in shares of the screen. */
export const halfWidth = (word: string): number => word.length * 0.0042 + 0.004;
