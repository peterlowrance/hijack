// Everything that never moves is a box. The arena builder hands the same boxes
// to the simulation and to the renderer; collision is never read from a mesh.
import type { Vec } from '../core/vec';

export interface SolidDef {
  /** Centre and half extents. */
  c: Vec; h: Vec;
  yaw?: number;
  /** Tilt about the box's own x axis, for ramps. */
  pitch?: number;
  tag: 'ground' | 'wall' | 'cover';
  /** Leave out for things that never break. */
  hp?: number;
}

export interface Solid extends SolidDef {
  readonly id: number;
  alive: boolean;
  /** The box's own axes, and the upright box around it. */
  ax: Vec; ay: Vec; az: Vec; min: Vec; max: Vec;
  stamp: number;
}

export interface SolidHit { dist: number; normal: Vec; solid: number }

const CELL = 4;
const key = (i: number, k: number): number => (i + 512) * 1024 + k + 512;
const cell = (n: number): number => Math.floor(n / CELL);
const along = (a: Vec, x: number, y: number, z: number): number => a.x * x + a.y * y + a.z * z;

function toSolid(def: SolidDef, id: number): Solid {
  const cy = Math.cos(def.yaw ?? 0), sy = Math.sin(def.yaw ?? 0), cp = Math.cos(def.pitch ?? 0), sp = Math.sin(def.pitch ?? 0);
  const ax = { x: cy, y: 0, z: -sy }, ay = { x: sy * sp, y: cp, z: cy * sp }, az = { x: sy * cp, y: -sp, z: cy * cp };
  const { c, h } = def;
  const ex = Math.abs(ax.x) * h.x + Math.abs(ay.x) * h.y + Math.abs(az.x) * h.z;
  const ey = Math.abs(ax.y) * h.x + Math.abs(ay.y) * h.y + Math.abs(az.y) * h.z;
  const ez = Math.abs(ax.z) * h.x + Math.abs(ay.z) * h.y + Math.abs(az.z) * h.z;
  return {
    ...def, id, alive: true, ax, ay, az, stamp: 0,
    min: { x: c.x - ex, y: c.y - ey, z: c.z - ez }, max: { x: c.x + ex, y: c.y + ey, z: c.z + ez },
  };
}

export class SolidGrid {
  readonly solids: Solid[] = [];
  /** Goes up whenever a box is added or broken, so paths know to update. */
  version = 0;
  /** The same without anything that can be broken: only then does a titan need a new map. */
  shape = 0;
  private readonly cells = new Map<number, Solid[]>();
  private stamp = 0;

  constructor(defs: readonly SolidDef[] = []) {
    this.add(defs);
  }

  /** Returns the new ids. */
  add(defs: readonly SolidDef[]): number[] {
    this.version++; this.shape++;
    return defs.map((def) => {
      const s = toSolid(def, this.solids.length);
      this.solids.push(s);
      for (let i = cell(s.min.x); i <= cell(s.max.x); i++) {
        for (let k = cell(s.min.z); k <= cell(s.max.z); k++) {
          const at = key(i, k);
          if (!this.cells.has(at)) this.cells.set(at, []);
          this.cells.get(at).push(s);
        }
      }
      return s.id;
    });
  }

  remove(id: number): void {
    this.solids[id].alive = false;
    this.version++;
    if (this.solids[id].hp === undefined) this.shape++;
  }

  /** Something that is not a box has changed where anybody would want to walk: paths have to be drawn again. */
  touch(): void { this.version++; this.shape++; }

  /** Standing boxes that touch an upright box. */
  query(min: Vec, max: Vec, out: Solid[] = []): Solid[] {
    out.length = 0;
    const stamp = ++this.stamp;
    for (let i = cell(min.x); i <= cell(max.x); i++) {
      for (let k = cell(min.z); k <= cell(max.z); k++) {
        for (const s of this.cells.get(key(i, k)) ?? []) {
          if (s.stamp === stamp || !s.alive) continue;
          s.stamp = stamp;
          if (s.max.x < min.x || s.min.x > max.x || s.max.y < min.y || s.min.y > max.y || s.max.z < min.z || s.min.z > max.z) continue;
          out.push(s);
        }
      }
    }
    return out;
  }

  /** First box a ray meets within `max` metres. `dir` must be length 1. Boxes the ray starts inside are ignored. */
  ray(from: Vec, dir: Vec, max: number): SolidHit | null {
    const stamp = ++this.stamp;
    let best: SolidHit | null = null, limit = max, t = 0;
    let i = cell(from.x), k = cell(from.z);
    const si = dir.x > 0 ? 1 : -1, sk = dir.z > 0 ? 1 : -1;
    const dx = dir.x ? CELL / Math.abs(dir.x) : Infinity, dz = dir.z ? CELL / Math.abs(dir.z) : Infinity;
    let tx = dir.x ? ((dir.x > 0 ? (i + 1) * CELL : i * CELL) - from.x) / dir.x : Infinity;
    let tz = dir.z ? ((dir.z > 0 ? (k + 1) * CELL : k * CELL) - from.z) / dir.z : Infinity;
    while (t <= limit) {
      for (const s of this.cells.get(key(i, k)) ?? []) {
        if (s.stamp === stamp || !s.alive) continue;
        s.stamp = stamp;
        const hit = rayBox(from, dir, s, limit);
        if (hit) { best = hit; limit = hit.dist; }
      }
      if (tx < tz) { t = tx; tx += dx; i += si; } else { t = tz; tz += dz; k += sk; }
    }
    return best;
  }

  /** Nothing solid between two points. */
  clear(a: Vec, b: Vec): boolean {
    const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, d = Math.sqrt(x * x + y * y + z * z);
    return d < 1e-6 || !this.ray(a, { x: x / d, y: y / d, z: z / d }, d);
  }
}

function rayBox(from: Vec, dir: Vec, s: Solid, max: number): SolidHit | null {
  const rx = from.x - s.c.x, ry = from.y - s.c.y, rz = from.z - s.c.z;
  let enter = 0, exit = max, axis: Vec | null = null, sign = 0;
  for (let i = 0; i < 3; i++) {
    const a = i === 0 ? s.ax : i === 1 ? s.ay : s.az, h = i === 0 ? s.h.x : i === 1 ? s.h.y : s.h.z;
    const p = along(a, rx, ry, rz), q = along(a, dir.x, dir.y, dir.z);
    if (Math.abs(q) < 1e-9) {
      if (Math.abs(p) > h) return null;
      continue;
    }
    let near = (-h - p) / q, far = (h - p) / q, side = -1;
    if (near > far) { [near, far] = [far, near]; side = 1; }
    if (near > enter) { enter = near; axis = a; sign = side; }
    if (far < exit) exit = far;
    if (enter > exit) return null;
  }
  return axis && { dist: enter, normal: { x: axis.x * sign, y: axis.y * sign, z: axis.z * sign }, solid: s.id };
}
