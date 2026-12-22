// What a shot meets. Bullets, projectiles, lasers and the grapple all ask here.
import type { Actor, HitVolume, Team } from '../core/types';
import { add, len, norm, scale, sub, type Vec } from '../core/vec';
import type { World } from '../core/world';
import { middle } from './capsule';

export interface Hit {
  dist: number; at: Vec;
  /** Null when it met something solid or a shield. */
  target: Actor | null;
  /** Whose shield, or deflecting body, stopped it. */
  shield: Actor | null;
  part: HitVolume['part'] | null; weak: boolean;
  solid: number | null; normal: Vec | null;
}
export interface CastOptions {
  /** Bodies on this side are ignored. */
  team: Team;
  /** Fattens targets, never walls, so it cannot help a shot round a corner. */
  radius?: number;
  /** How many bodies it goes through before stopping. */
  pierce?: number;
  /** Bodies it has already struck. */
  not?: ReadonlySet<number>;
  /** Shields are only another part of whoever holds them. A deflecting body still stops it. */
  breach?: boolean;
}

/** Everything struck between two points, nearest first. A wall or a shield stops it, so it is always the last entry. */
export function cast(w: World, from: Vec, to: Vec, o: CastOptions): Hit[] {
  const line = sub(to, from), length = len(line);
  if (length < 1e-9) return [];
  const dir = scale(line, 1 / length), wall = w.solids.ray(from, dir, length), limit = wall?.dist ?? length;
  const hits: Hit[] = [];
  for (const a of w.actors) {
    if (!a.alive || a.seat || a.team === o.team || o.not?.has(a.id) || !near(a, from, dir, length, o.radius ?? 0)) continue;
    const hit = meet(w, a, from, dir, length, o.radius ?? 0, o.breach);
    if (hit && hit.dist <= limit) hits.push(hit);
  }
  hits.sort((a, b) => a.dist - b.dist || (a.target ?? a.shield).id - (b.target ?? b.shield).id);
  const blocked = hits.findIndex((h) => h.shield);
  hits.length = Math.min(hits.length, 1 + (o.pierce ?? 0), blocked < 0 ? Infinity : blocked + 1);
  if (wall && !hits.at(-1)?.shield && hits.length <= (o.pierce ?? 0)) {
    hits.push({ dist: wall.dist, at: add(from, dir, wall.dist), target: null, shield: null, part: null, weak: false, solid: wall.solid, normal: wall.normal });
  }
  return hits;
}

/** A ball that holds all of a body's targets: how high its middle is above the feet, and its radius. */
const bounds = new WeakMap<readonly HitVolume[], { mid: number; reach: number }>();
function boundsOf(volumes: readonly HitVolume[]): { mid: number; reach: number } {
  let b = bounds.get(volumes);
  if (b) return b;
  const ends = volumes.flatMap((v) => [{ ...v.a, r: v.r }, { ...v.b, r: v.r }]);
  const mid = (Math.min(...ends.map((e) => e.y - e.r)) + Math.max(...ends.map((e) => e.y + e.r))) / 2;
  bounds.set(volumes, b = { mid, reach: Math.max(...ends.map((e) => Math.hypot(e.x, e.y - mid, e.z) + e.r)) });
  return b;
}
/** Every shot asks about every body, so most of them have to be ruled out here. */
function near(a: Actor, from: Vec, dir: Vec, length: number, radius: number): boolean {
  if (!a.volumes.length) return false;
  const { mid, reach } = boundsOf(a.volumes), x = a.pos.x - from.x, y = a.pos.y + mid - from.y, z = a.pos.z - from.z;
  const t = Math.min(length, Math.max(0, x * dir.x + y * dir.y + z * dir.z)), dx = x - dir.x * t, dy = y - dir.y * t, dz = z - dir.z * t;
  return dx * dx + dy * dy + dz * dz <= (reach + radius) * (reach + radius);
}

/** The first of a body's volumes a straight line meets. */
function meet(w: World, a: Actor, from: Vec, dir: Vec, length: number, radius: number, breach = false): Hit | null {
  const deflecting = !!a.deflect && w.tick < a.deflect.until, c = Math.cos(a.yaw), s = Math.sin(a.yaw);
  let first: HitVolume | null = null, best = Infinity;
  for (const v of a.volumes) {
    // Shields are walls, so a fat shot is not caught by the edge of one.
    const d = enter(w, a, v, c, s, from, dir, length, v.part === 'shield' ? 0 : radius);
    if (d < best) { best = d; first = v; }
  }
  if (!first) return null;
  const dist = Math.min(best, length), at = add(from, dir, dist), stopped = deflecting || (first.part === 'shield' && !breach);
  return {
    dist, at, target: stopped ? null : a, shield: stopped ? a : null, part: first.part, weak: first.weak ?? false,
    solid: null, normal: stopped ? norm(sub(at, axis(a, first, c, s, at))) : null,
  };
}

/** A shield, or a deflecting body, is between this point and its owner. For cones; shots find out by themselves. */
export function shielded(w: World, a: Actor, from: Vec): boolean {
  const line = sub(middle(a), from), length = len(line);
  return length > 1e-9 && !!meet(w, a, from, scale(line, 1 / length), length, 0)?.shield;
}

/** The point on a volume's core line closest to `at`. */
function axis(a: Actor, v: HitVolume, c: number, s: number, at: Vec): Vec {
  const x = a.pos.x + v.a.x * c + v.a.z * s, y = a.pos.y + v.a.y, z = a.pos.z + v.a.z * c - v.a.x * s;
  const ux = v.b.x - v.a.x, uz = v.b.z - v.a.z, kx = ux * c + uz * s, ky = v.b.y - v.a.y, kz = uz * c - ux * s, e = kx * kx + ky * ky + kz * kz;
  const t = e < 1e-9 ? 0 : Math.min(1, Math.max(0, ((at.x - x) * kx + (at.y - y) * ky + (at.z - z) * kz) / e));
  return { x: x + kx * t, y: y + ky * t, z: z + kz * t };
}

/**
 * How far along the shot it touches one volume, or Infinity. A shot aimed at the
 * surface lands where it meets it, so of two that overlap the outer one is hit;
 * a fat shot that only passes close by lands where it is closest. The answer may
 * be a little past `length` when a fat shot is touching already.
 */
function enter(w: World, a: Actor, v: HitVolume, c: number, s: number, from: Vec, dir: Vec, length: number, fat: number): number {
  const ox = from.x - a.pos.x - v.a.x * c - v.a.z * s, oy = from.y - a.pos.y - v.a.y, oz = from.z - a.pos.z - v.a.z * c + v.a.x * s;
  const ux = v.b.x - v.a.x, uz = v.b.z - v.a.z, kx = ux * c + uz * s, ky = v.b.y - v.a.y, kz = uz * c - ux * s, wide = v.r + fat;
  const e = kx * kx + ky * ky + kz * kz, k = kx * dir.x + ky * dir.y + kz * dir.z, f = kx * ox + ky * oy + kz * oz;
  const b = dir.x * ox + dir.y * oy + dir.z * oz, oo = ox * ox + oy * oy + oz * oz, across = e - k * k;

  // Where an endless line would meet the real surface: the side first, then the round end it points at.
  let on = NaN, end = k < 0 ? 1 : 0;
  if (across > 1e-9) {
    const p = e * b - f * k, h = p * p - across * (e * oo - f * f - v.r * v.r * e);
    if (h >= 0) {
      on = (-p - Math.sqrt(h)) / across;
      const y = f + on * k;
      if (y <= 0 || y >= e) { end = y <= 0 ? 0 : 1; on = NaN; } else end = -1;
    } else end = -1;
  }
  if (end >= 0) {
    const q = b + (end ? -k : 0), h = q * q - (oo + (end ? e - 2 * f : 0) - v.r * v.r);
    if (h >= 0) on = -q - Math.sqrt(h);
  }
  if (on >= 0 && on <= length) return on;

  // Starting inside it, or close enough to touch it already.
  const t0 = e < 1e-9 ? 0 : Math.min(1, Math.max(0, f / e)), gap = oo - 2 * t0 * f + t0 * t0 * e;
  if (gap <= v.r * v.r) return 0;
  if (gap <= wide * wide) return w.solids.clear(from, axis(a, v, c, s, from)) ? Math.max(0, on || 0) : Infinity;
  if (!fat || !Number.isNaN(on)) return Infinity;

  let t = k < 0 ? 1 : 0, along = k * t - b;
  if (across > 1e-9) {
    along = (k * f - b * e) / across;
    t = (k * along + f) / e;
    if (t < 0 || t > 1) { t = t < 0 ? 0 : 1; along = k * t - b; }
  }
  if (along < 0 || along > length) return Infinity;
  const gx = ox + dir.x * along - kx * t, gy = oy + dir.y * along - ky * t, gz = oz + dir.z * along - kz * t;
  if (gx * gx + gy * gy + gz * gz > wide * wide) return Infinity;
  const at = add(from, dir, along);
  return w.solids.clear(at, axis(a, v, c, s, at)) ? along : Infinity;
}
