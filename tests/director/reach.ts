// Where a body can get to in an arena, worked out on a one metre grid. Used to
// prove that nobody can be stuck or shut out: on foot, as a soldier, in a titan.
import { SolidGrid } from '../../src/game/collision/solids';
import type { ArenaLayout } from '../../src/game/core/types';
import { vec, type Vec } from '../../src/game/core/vec';
import { blocked } from '../../src/game/director/places';

export interface Mover { radius: number; height: number; step: number; /** How high and how far it can jump. */ up: number; leap: number }
/** Double jump and nothing else: no wall-run, dash or grapple, so the real pilot can always do more. */
export const PILOT: Mover = { radius: 0.4, height: 1.8, step: 0.45, up: 3.5, leap: 7 };
export const SOLDIER: Mover = { radius: 0.4, height: 1.8, step: 0.45, up: 0, leap: 0 };
export const TITAN: Mover = { radius: 1.6, height: 6, step: 1.2, up: 0, leap: 0 };
export const BOSS: Mover = { radius: 3, height: 11, step: 1.6, up: 0, leap: 0 };

interface Node { x: number; y: number; z: number; tilt: boolean }
const DOWN = vec(0, -1, 0);

export class Reach {
  readonly grid: SolidGrid;
  private readonly columns = new Map<number, Node[]>();
  private readonly fence: { x: number; z: number };
  constructor(readonly arena: ArenaLayout, readonly m: Mover) {
    this.grid = new SolidGrid(arena.solids);
    this.fence = { x: arena.size.x / 2 - m.radius, z: arena.size.z / 2 - m.radius };
  }

  /** Every height at which this body can stand in one column. */
  private column(i: number, k: number): Node[] {
    const key = (i + 200) * 1000 + k + 200;
    let nodes = this.columns.get(key);
    if (nodes) return nodes;
    this.columns.set(key, nodes = []);
    if (Math.abs(i) > this.fence.x || Math.abs(k) > this.fence.z) return nodes;
    for (let y = 60, n = 0; n < 12; n++) {
      const hit = this.grid.ray(vec(i, y, k), DOWN, y + 5);
      if (!hit) break;
      y = y - hit.dist;
      // On a slope the round foot touches a little uphill of its middle, so it stands a little higher.
      const at = vec(i, y + this.m.radius * (1 / Math.max(0.5, hit.normal.y) - 1), k);
      if (hit.normal.y > 0.7 && !blocked(this.grid, at, this.m.radius * 0.97, this.m.height)) nodes.push({ x: i, y: at.y, z: k, tilt: hit.normal.y < 0.999 });
      y -= 0.02;
    }
    return nodes;
  }

  near(at: Vec): Node | null {
    let best: Node | null = null, gap = 2.6;
    for (let i = Math.round(at.x) - 1; i <= Math.round(at.x) + 1; i++) for (let k = Math.round(at.z) - 1; k <= Math.round(at.z) + 1; k++) {
      for (const n of this.column(i, k)) {
        const d = Math.hypot(n.x - at.x, n.z - at.z) + Math.abs(n.y - at.y);
        if (d < gap) { gap = d; best = n; }
      }
    }
    return best;
  }

  /** Everywhere reachable from here. */
  from(at: Vec): Set<Node> {
    const start = this.near(at), seen = new Set<Node>(), todo: Node[] = [];
    if (!start) return seen;
    const go = (n: Node): void => { if (!seen.has(n)) { seen.add(n); todo.push(n); } };
    go(start);
    const { step, up, leap, height, radius } = this.m;
    while (todo.length) {
      const a = todo.pop();
      let edge = false;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue;
        let level = false;
        for (const b of this.column(a.x + dx, a.z + dz)) {
          const rise = b.y - a.y, most = a.tilt || b.tilt ? Math.max(step, 1.1 * Math.hypot(dx, dz)) : step;
          if (rise > most) continue;
          if (rise > -1) level = true;
          // Walking off a ledge is fine if nothing is in the way of the fall.
          if (rise > -1.2 || this.grid.clear(vec(b.x, a.y + height * 0.5, b.z), vec(b.x, b.y + 0.3, b.z))) go(b);
        }
        if (!level) edge = true;
      }
      // A wide body's foot rests on the lip of a step, so it crosses in one stride rather than metre by metre.
      if (radius > 1 && edge) {
        const stride = Math.ceil(radius) + 1;
        for (let dx = -stride; dx <= stride; dx++) for (let dz = -stride; dz <= stride; dz++) {
          for (const b of this.column(a.x + dx, a.z + dz)) {
            if (seen.has(b) || Math.abs(b.y - a.y) > step) continue;
            const y = Math.max(a.y, b.y) + 0.02;
            if (!blocked(this.grid, vec(a.x, y, a.z), radius * 0.97, height) && !blocked(this.grid, vec((a.x + b.x) / 2, y, (a.z + b.z) / 2), radius * 0.97, height) && !blocked(this.grid, vec(b.x, y, b.z), radius * 0.97, height)) go(b);
          }
        }
      }
      if (!up || !edge) continue;
      for (let dx = -leap; dx <= leap; dx++) for (let dz = -leap; dz <= leap; dz++) {
        const far = Math.hypot(dx, dz);
        if (far > leap || far < 1) continue;
        for (const b of this.column(a.x + dx, a.z + dz)) {
          if (seen.has(b)) continue;
          const rise = b.y - a.y;
          if (rise > (far <= 3.2 ? up : 1.5) || rise < -12) continue;
          const top = Math.max(a.y, b.y) + 1.2;
          if (this.grid.clear(vec(a.x, a.y + 1, a.z), vec(a.x, top + 0.6, a.z)) && this.grid.clear(vec(a.x, top, a.z), vec(b.x, top, b.z)) && this.grid.clear(vec(b.x, top, b.z), vec(b.x, b.y + 0.3, b.z))) go(b);
        }
      }
    }
    return seen;
  }

  reaches(from: Set<Node>, to: Vec): boolean {
    const n = this.near(to);
    return !!n && from.has(n);
  }
}

/** Wall-run walls as the pilot sees them: where one can be left and another joined. */
export function wallLinks(a: ArenaLayout): { walls: number; longest: number } {
  const walls = a.solids.filter((_, i) => a.looks[i] === 'wallrun').map((s) => {
    const x = Math.sin(s.yaw ?? 0) * s.h.z, z = Math.cos(s.yaw ?? 0) * s.h.z;
    return { ends: [vec(s.c.x - x, 0, s.c.z - z), vec(s.c.x + x, 0, s.c.z + z)], low: s.c.y - s.h.y, high: s.c.y + s.h.y };
  });
  // A jump off a wall carries about 12 m, and lands anywhere on the next one that is at a height you can hold.
  const linked = (p: (typeof walls)[number], q: (typeof walls)[number]): boolean =>
    p.high > q.low + 2 && q.high > p.low + 2 && p.ends.some((e) => q.ends.some((f) => Math.hypot(e.x - f.x, e.z - f.z) <= 14));
  // Or something flat to run along from one to the other, such as a pipe.
  const roof = (p: (typeof walls)[number], q: (typeof walls)[number]): boolean => a.solids.some((s) => {
    const top = s.c.y + s.h.y, near = (w: (typeof walls)[number]): boolean => Math.abs(top - w.low) < 1.5
      && w.ends.some((e) => Math.abs(e.x - s.c.x) < s.h.x + 3 && Math.abs(e.z - s.c.z) < s.h.z + 3);
    return !s.yaw && s.tag === 'wall' && top > 3 && near(p) && near(q);
  });
  let longest = 0;
  const left = new Set(walls);
  while (left.size) {
    const todo = [[...left][0]];
    let n = 0;
    left.delete(todo[0]);
    while (todo.length) {
      const p = todo.pop();
      n++;
      for (const q of [...left]) if (linked(p, q) || roof(p, q)) { left.delete(q); todo.push(q); }
    }
    longest = Math.max(longest, n);
  }
  return { walls: walls.length, longest };
}
