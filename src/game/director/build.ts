// Pieces of level design shared by the arena files, on top of the arena builder.
//
// Sizes that make a place work for both halves of the game:
// - A titan is 3.2 m wide and 6 m tall and steps up 1.2 m. Its lanes are 6 m or
//   wider, and anything it walks under starts at 7 m.
// - A pilot reaches 3.6 m with a double jump, so ways up climb 3 m at a time.
// - `rail` (1.4 m) keeps titans and soldiers on a deck. Pilots jump it.
import type { ArenaBuilder, Pose } from '../core/types';
import { add, dist, scale, vec, yawOf, sub, type Vec } from '../core/vec';

export interface Hole { x: number; z: number; w: number; d: number }

/** A floor with rectangular holes in it. */
export function floorWith(b: ArenaBuilder, at: Vec, size: { x: number; z: number }, holes: readonly Hole[]): void {
  const cuts = (mid: number, full: number, of: (h: Hole) => [number, number]): number[] => {
    const lo = mid - full / 2, hi = mid + full / 2;
    return [...new Set([lo, hi, ...holes.flatMap(of).filter((n) => n > lo && n < hi)])].sort((p, q) => p - q);
  };
  const zs = cuts(at.z, size.z, (h) => [h.z - h.d / 2, h.z + h.d / 2]);
  for (let k = 0; k + 1 < zs.length; k++) {
    const z = (zs[k] + zs[k + 1]) / 2, here = holes.filter((h) => Math.abs(h.z - z) < h.d / 2);
    const xs = [at.x - size.x / 2, ...here.sort((p, q) => p.x - q.x).flatMap((h) => [h.x - h.w / 2, h.x + h.w / 2]), at.x + size.x / 2];
    for (let i = 0; i < xs.length; i += 2) {
      if (xs[i + 1] - xs[i] > 0.05) b.floor(vec((xs[i] + xs[i + 1]) / 2, at.y, z), vec(xs[i + 1] - xs[i], 2, zs[k + 1] - zs[k]));
    }
  }
}

/** A floor with sunken pools of acid. The surface is 0.4 m down: anybody can wade out, nobody wants to stay. */
export function floorWithAcid(b: ArenaBuilder, size: { x: number; z: number }, pools: readonly Hole[]): void {
  floorWith(b, vec(), size, pools);
  for (const p of pools) b.block(vec(p.x, -2, p.z), vec(p.w, 1.6, p.d), 'acid');
}

/** A slope between two points on its surface. */
export function slope(b: ArenaBuilder, low: Vec, high: Vec, width: number, thick = 0.6): void {
  const dir = sub(high, low), long = dist(low, high), yaw = yawOf(dir), pitch = Math.asin(dir.y / long);
  const up = vec(Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch));
  b.ramp(add(scale(add(low, high), 0.5), up, -thick / 2), vec(width, thick, long), yaw, pitch);
}

/** Where a piece `thick` metres deep ends up when it lies with its top between two points: its foot at the low one. Its `size.y` is how far apart they are. */
export function lying(low: Vec, high: Vec, thick: number): Pose {
  const dir = sub(high, low), yaw = Math.atan2(dir.x, dir.z), pitch = Math.acos(dir.y / dist(low, high)), c = Math.cos(pitch);
  return { at: add(low, vec(Math.sin(yaw) * c, -Math.sin(pitch), Math.cos(yaw) * c), thick / 2), yaw, pitch, roll: 0 };
}

/** The same for something that lies along its `size.z` already, `thick` high: a slab or a finger that tips up. Under a metre thick, titans find their way over it as over any ramp. */
export function sloping(low: Vec, high: Vec, thick: number): Pose {
  const dir = sub(high, low), yaw = yawOf(dir), pitch = Math.asin(dir.y / dist(low, high)), s = Math.sin(pitch);
  return { at: add(scale(add(low, high), 0.5), vec(Math.sin(yaw) * s, Math.cos(pitch), Math.cos(yaw) * s), -thick), yaw, pitch, roll: 0 };
}

/** A raised way to run along, its surface at the height of the two points. */
export function walkway(b: ArenaBuilder, from: Vec, to: Vec, width = 3, look = 'walkway'): void {
  const mid = scale(add(from, to), 0.5);
  if (Math.abs(to.x - from.x) > Math.abs(to.z - from.z) && Math.abs(to.z - from.z) < 0.01) b.block(vec(mid.x, mid.y - 0.5, mid.z), vec(Math.abs(to.x - from.x), 0.5, width), look);
  else b.block(vec(mid.x, mid.y - 0.5, mid.z), vec(width, 0.5, dist(from, to)), look, yawOf(sub(to, from)));
}

/** Low wall along a line, with gaps given as metres from the start. Gaps under 3 m let a pilot out but no titan. */
export function rail(b: ArenaBuilder, from: Vec, to: Vec, gaps: readonly (readonly [number, number])[] = [], look = 'parapet'): void {
  const dir = sub(to, from), long = dist(from, to), yaw = yawOf(dir);
  let at = 0;
  for (const [start, end] of [...gaps, [long, long]] as const) {
    if (start - at > 0.2) b.block(add(from, dir, (at + start) / 2 / long), vec(0.5, 1.4, start - at), look, yaw);
    at = end;
  }
}

/** Kerbs round a landing over a drop, too high to walk off and too low to hide the view. `open` is the side, seen from above, that the way down leaves by. */
export function kerbs(b: ArenaBuilder, at: Vec, size: { x: number; z: number }, open: 'east' | 'north', way: number): void {
  const x = size.x / 2 - 0.2, z = size.z / 2 - 0.2, kerb = (from: Vec, to: Vec): void => b.block(add(at, scale(add(from, to), 0.5)), vec(0.4, KERB, dist(from, to)), 'parapet', yawOf(sub(to, from)));
  kerb(vec(-x, 0, -z), vec(-x, 0, z));
  kerb(vec(-x, 0, z), vec(x, 0, z));
  if (open === 'north') kerb(vec(x, 0, -z), vec(x, 0, z)); else kerb(vec(-x, 0, -z), vec(x, 0, -z));
  const long = open === 'north' ? x : z;
  for (const s of [1, -1]) if (long - way / 2 > 0.3) kerb(open === 'north' ? vec(s * long, 0, -z) : vec(x, 0, s * long), open === 'north' ? vec((s * way) / 2, 0, -z) : vec(x, 0, (s * way) / 2));
}
const KERB = 0.8;

/** Shipping containers. Each is `[x, z, how many high, turned a quarter]`. */
export function containers(b: ArenaBuilder, list: readonly (readonly [number, number, number, boolean?])[], look = 'container', size = vec(6, 2.7, 2.6), hp = 80): void {
  for (const [x, z, high, turned] of list) {
    for (let i = 0; i < high; i++) b.breakable(vec(x, i * size.y, z), size, hp, look, (turned ? Math.PI / 2 : 0) + (i % 2 ? 0.05 : 0));
  }
}

export const spawns = (b: ArenaBuilder, kind: 'infantry' | 'titan' | 'air', list: readonly (readonly [number, number, number?])[]): void => {
  for (const [x, z, y] of list) b.spawn(kind, vec(x, y ?? 0, z));
};

/** Exits along one edge. The outward side of the door faces `yaw`. */
export const EAST = Math.PI / 2, WEST = -Math.PI / 2, SOUTH = 0, NORTH = Math.PI;
export const doors = (b: ArenaBuilder, yaw: number, list: readonly (readonly [number, number, number?])[]): void => {
  for (const [x, z, y] of list) b.door(vec(x, y ?? 0, z), yaw);
};

/** The same thing twice, or four times: mirrored across x, z or both. */
export const mirror = (axes: 'x' | 'z' | 'xz', make: (sx: number, sz: number) => void): void => {
  for (const sx of axes.includes('x') ? [1, -1] : [1]) for (const sz of axes.includes('z') ? [1, -1] : [1]) make(sx, sz);
};

/** A long hill with a sharp crest, `long` metres along `yaw` and `run` metres down each side. Titans walk over it. */
export function dune(b: ArenaBuilder, at: Vec, long: number, high: number, run: number, yaw: number): void {
  const across = vec(Math.cos(yaw), 0, -Math.sin(yaw)), crest = add(at, vec(0, high, 0));
  for (const s of [1, -1]) slope(b, add(at, across, s * run), crest, long, 1);
  // Solid inside, or soldiers would find the hollow under it. The lower step fills what is left near the foot, where nothing shows.
  b.block(at, vec(run * 0.94, high * 0.5, long - 0.4), 'dune', yaw);
  b.block(at, vec(run * 1.48, high * 0.25, long - 0.4), 'footing', yaw);
}
