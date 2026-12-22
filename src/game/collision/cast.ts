// What a shot meets. Bullets, projectiles, lasers and the grapple all ask here.
import type { Actor, HitVolume, Team } from '../core/types';
import { add, dot, len, norm, scale, sub, turn, type Vec } from '../core/vec';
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
}

/** Everything struck between two points, nearest first. A wall or a shield stops it, so it is always the last entry. */
export function cast(w: World, from: Vec, to: Vec, o: CastOptions): Hit[] {
  const line = sub(to, from), length = len(line);
  if (length < 1e-9) return [];
  const dir = scale(line, 1 / length), wall = w.solids.ray(from, dir, length), limit = wall?.dist ?? length;
  const hits: Hit[] = [];
  for (const a of w.actors) {
    if (!a.alive || a.seat || a.team === o.team || o.not?.has(a.id)) continue;
    const hit = meet(w, a, from, dir, length, o.radius ?? 0);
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

/** The first of a body's volumes a straight line meets. */
function meet(w: World, a: Actor, from: Vec, dir: Vec, length: number, radius: number): Hit | null {
  const deflecting = !!a.deflect && w.tick < a.deflect.until;
  let best: Hit | null = null;
  for (const v of a.volumes) {
    const { along, gap, on } = closest(from, dir, length, add(a.pos, turn(v.a, a.yaw)), add(a.pos, turn(v.b, a.yaw)));
    // Shields are walls, so a fat shot is not caught by the edge of one.
    if (gap > v.r + (v.part === 'shield' ? 0 : radius)) continue;
    const dist = Math.max(0, along - Math.sqrt(Math.max(0, v.r * v.r - gap * gap)));
    if (best && dist >= best.dist) continue;
    const at = add(from, dir, dist), stopped = deflecting || v.part === 'shield';
    best = {
      dist, at, target: stopped ? null : a, shield: stopped ? a : null, part: v.part, weak: v.weak ?? false,
      solid: null, normal: stopped ? norm(sub(at, on)) : null,
    };
  }
  return best;
}

/** A shield, or a deflecting body, is between this point and its owner. For cones; shots find out by themselves. */
export function shielded(w: World, a: Actor, from: Vec): boolean {
  const line = sub(middle(a), from), length = len(line);
  return length > 1e-9 && !!meet(w, a, from, scale(line, 1 / length), length, 0)?.shield;
}

/** Closest approach of a shot to the line a-b: how far along the shot, the gap there, and the point on a-b. */
function closest(from: Vec, dir: Vec, length: number, a: Vec, b: Vec): { along: number; gap: number; on: Vec } {
  const clamp = (n: number, hi: number): number => Math.min(hi, Math.max(0, n));
  const core = sub(b, a), r = sub(from, a), e = dot(core, core), f = dot(core, r), c = dot(dir, r);
  let along: number, t: number;
  if (e < 1e-9) { along = clamp(-c, length); t = 0; }
  else {
    const k = dot(dir, core), denom = e - k * k;
    along = denom > 1e-9 ? clamp((k * f - c * e) / denom, length) : 0;
    t = (k * along + f) / e;
    if (t < 0 || t > 1) { t = clamp(t, 1); along = clamp(k * t - c, length); }
  }
  const on = add(a, core, t);
  return { along, gap: len(sub(add(from, dir, along), on)), on };
}
