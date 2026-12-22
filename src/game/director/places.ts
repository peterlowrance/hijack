// Where bodies may appear: free of boxes, on a floor, and either out of the
// player's sight or announced by a drop pod.
import type { Solid, SolidGrid } from '../collision/solids';
import { dist, forward, vec, type Vec } from '../core/vec';
import { eyeOf, type World } from '../core/world';

const DOWN = vec(0, -1, 0);
const near: Solid[] = [];
const gap = (n: number, h: number): number => Math.max(0, Math.abs(n) - h);

/** Would an upright body standing here touch a box? A hair of room is left for the floor it stands on. */
export function blocked(g: SolidGrid, at: Vec, radius: number, height: number): boolean {
  g.query({ x: at.x - radius, y: at.y + 0.05, z: at.z - radius }, { x: at.x + radius, y: at.y + height, z: at.z + radius }, near);
  const low = at.y + radius + 0.06, high = Math.max(low, at.y + height - radius), n = Math.max(1, Math.ceil((high - low) / radius));
  for (const s of near) {
    for (let i = 0; i <= n; i++) {
      const x = at.x - s.c.x, y = low + ((high - low) * i) / n - s.c.y, z = at.z - s.c.z;
      const a = gap(s.ax.x * x + s.ax.y * y + s.ax.z * z, s.h.x);
      const b = gap(s.ay.x * x + s.ay.y * y + s.ay.z * z, s.h.y);
      const c = gap(s.az.x * x + s.az.y * y + s.az.z * z, s.h.z);
      if (a * a + b * b + c * c < radius * radius) return true;
    }
  }
  return false;
}

/** The spot on the floor under a point, or null over a drop or inside something. Finds floors up to `drop` metres down. */
export function standing(g: SolidGrid, at: Vec, radius: number, height: number, drop = 1.2): Vec | null {
  const hit = g.ray({ x: at.x, y: at.y + 0.5, z: at.z }, DOWN, drop + 0.5);
  if (!hit || hit.normal.y < 0.7) return null;
  const spot = vec(at.x, at.y + 0.5 - hit.dist, at.z);
  return blocked(g, spot, radius, height) ? null : spot;
}

/** Can the player see something of this height appear here? Behind their back counts as unseen, but only from far enough away. */
export function inSight(w: World, at: Vec, height: number): boolean {
  const body = w.player.holder.body, eye = eyeOf(body), away = dist(eye, at);
  if (away > 24) {
    const look = forward(body.intent.yaw), x = at.x - eye.x, z = at.z - eye.z;
    if (x * look.x + z * look.z < 0.2 * away) return false;
  }
  return w.solids.clear(eye, vec(at.x, at.y + height, at.z)) || w.solids.clear(eye, vec(at.x, at.y + 0.5, at.z));
}

/** Two rings of places round a leader, close enough to read as one squad. */
const RING: readonly Vec[] = [
  vec(), vec(1.6), vec(-1.6), vec(0, 0, 1.6), vec(0, 0, -1.6), vec(1.8, 0, 1.8), vec(-1.8, 0, 1.8), vec(1.8, 0, -1.8), vec(-1.8, 0, -1.8),
  vec(3.2), vec(-3.2), vec(0, 0, 3.2), vec(0, 0, -3.2),
];
/** Up to `n` free places round a point, nearest first. Fewer on a narrow ledge. */
export function formation(g: SolidGrid, at: Vec, n: number): Vec[] {
  const out: Vec[] = [];
  for (const o of RING) {
    if (out.length === n) break;
    const spot = standing(g, vec(at.x + o.x, at.y, at.z + o.z), 0.45, 1.8, 0.6);
    if (spot) out.push(spot);
  }
  return out;
}

/** Nothing alive and big already standing here. */
export function clearOfTitans(w: World, at: Vec, room: number): boolean {
  for (const a of w.actors) {
    if (a.alive && !a.seat && (a.size === 'titan' || a.size === 'boss') && Math.hypot(a.pos.x - at.x, a.pos.z - at.z) < room + a.radius) return false;
  }
  return true;
}
