import * as THREE from 'three';
import { Pen } from '../pen';
import type { Surface, V2, V3 } from '../types';

// Round, smooth-shaded metal and everything that grows over it.

export type Rnd = () => number;
export const between = (rnd: Rnd, a: number, b: number): number => a + rnd() * (b - a);

/** A corner with the direction it is lit from. */
export interface Skin { p: V3; n: V3 }
interface SkinOptions {
  surface?: Surface;
  value?: number;
  /** Prints a cell on every tile of `tu` by `tv` faces. */
  cell?: () => string;
  tu?: number;
  tv?: number;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

/** A pen and a place. The pen draws flat faces; this adds curved ones, which carry their own normals. */
export class Brush {
  constructor(readonly pen: Pen, readonly m: THREE.Matrix4 = new THREE.Matrix4()) {}

  at(x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, s = 1): Brush {
    _m.compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));
    return new Brush(this.pen, this.m.clone().multiply(_m));
  }

  /** Lies down: what was up now runs along +x, and what faced +z now faces up. */
  along(x: number, y: number, z: number): Brush {
    _m.makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)).setPosition(x, y, z);
    return new Brush(this.pen, this.m.clone().multiply(_m));
  }

  draw(f: (pen: Pen) => void): void {
    this.pen.under(this.m, () => f(this.pen));
  }

  /** Any triangles, as one part. `corner` returns the number `face` wants. */
  mesh(surface: Surface, value: number, build: (corner: (c: Skin, u?: number, v?: number) => number, face: (a: number, b: number, c: number) => void) => void): void {
    const own = new Pen(this.pen.atlas).ink(surface, value), b = own.buckets.get(surface), [fu, fv] = this.pen.atlas.flat(value);
    build((c, u = fu, v = fv) => {
      b.p.push(...c.p); b.n.push(...c.n); b.uv.push(u, v); b.part.push(0);
      return b.part.length - 1;
    }, (i, j, k) => { b.index.push(i, j, k); });
    this.pen.stamp(own, this.m);
  }

  /** Stretches one skin over rings of corners. Rings run anticlockwise seen from the end they climb to. */
  skin(rings: readonly (readonly Skin[])[], { surface = 'main', value = 0, cell, tu = 4, tv = 1 }: SkinOptions = {}): void {
    this.mesh(surface, value, (corner, face) => {
      const cells = new Map<number, readonly [number, number, number, number]>();
      for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i + 1 < rings[j].length; i++) {
        let uv: ((i: number, j: number) => [number, number]) | null = null;
        if (cell) {
          const key = Math.floor(j / tv) * 1000 + Math.floor(i / tu);
          if (!cells.has(key)) cells.set(key, this.pen.atlas.cell(cell()));
          const c = cells.get(key), fi = i % tu, fj = j % tv;
          uv = (a, b) => [c[0] + ((c[2] - c[0]) * (fi + a)) / tu, c[1] + ((c[3] - c[1]) * (fj + b)) / tv];
        }
        const at = (a: number, b: number) => (uv ? corner(rings[j + b][i + a], ...uv(a, b)) : corner(rings[j + b][i + a]));
        const p = at(0, 0), q = at(1, 0), r = at(1, 1), s = at(0, 1);
        face(p, q, r); face(p, r, s);
      }
    });
  }
}

/**
 * Outline of a tank that has to fill a square box: a circle pushed out towards the corners.
 * `lit` still points straight out from the middle, so ink shades it as if it were truly round.
 */
export interface Section { x: number; z: number; lx: number; lz: number }
export const EX = 4;
export function section(a: number, b: number, seg = 28, ex = EX): Section[] {
  return Array.from({ length: seg + 1 }, (_, i) => sectionAt(a, b, (i / seg) * Math.PI * 2, ex));
}
export function sectionAt(a: number, b: number, t: number, ex = EX): Section {
  const s = Math.sin(t), c = Math.cos(t), r = Math.pow(Math.pow(Math.abs(s), ex) + Math.pow(Math.abs(c), ex), -1 / ex);
  return { x: s * r * a, z: c * r * b, lx: s, lz: c };
}

/**
 * Walls of round things are lit as if they leaned back a little. The side away from the sun then
 * prints bottle green instead of solid black, which is how the concept keeps its shadows readable.
 */
const SKYWARD = 0.4;

/** Turned shape on a section: [how far in from the box, height] going up. */
export function shell(brush: Brush, sect: readonly Section[], profile: readonly V2[], o: SkinOptions = {}): void {
  const rows = profile.map(([inset, y], j) => {
    const [i0, y0] = profile[Math.max(0, j - 1)], [i1, y1] = profile[Math.min(profile.length - 1, j + 1)];
    const l = Math.hypot(i1 - i0, y1 - y0) || 1, side = (y1 - y0) / l, up = (i1 - i0) / l;
    return sect.map(({ x, z, lx, lz }): Skin => ({ p: [x - lx * inset, y, z - lz * inset], n: [lx * side, up + SKYWARD, lz * side] }));
  });
  brush.skin(rows, o);
}

/** A hoop standing `proud` of the section, hard-edged. Under 0.1 m it has no sides, so the section must hug what it goes round. */
export function hoop(brush: Brush, sect: readonly Section[], y: number, h: number, proud: number, value: number, surface: Surface = 'main'): void {
  const row = (out: number, at: number, side: number, up: number) => sect.map(({ x, z, lx, lz }): Skin => ({ p: [x + lx * out, at, z + lz * out], n: [lx * side, up, lz * side] }));
  brush.skin([row(proud, y, 1, 0), row(proud, y + h, 1, 0)], { surface, value });
  if (proud <= 0.1) return;
  brush.skin([row(proud, y + h, 0, 1), row(-0.3, y + h, 0, 1)], { surface, value: value + 0.06 });
  brush.skin([row(-0.3, y, 0, -1), row(proud, y, 0, -1)], { surface, value });
}

export function cap(brush: Brush, sect: readonly Section[], y: number, inset = 0, down = false): void {
  const ring = sect.slice(0, -1).map(({ x, z, lx, lz }): V3 => [x - lx * inset, y, z - lz * inset]);
  brush.draw((pen) => pen.fan(down ? ring.reverse() : ring));
}

/** Bends a flat picture onto something. x along, y up, `out` away from the surface. */
export type Wrap = (x: number, y: number, out: number) => Skin;

/** An upright wall facing +z whose top edge is at `top`. Beyond it the picture folds back over the roof. */
export const onWall = (half: number, top: number): Wrap => (x, y, out) => {
  const at = Math.max(-half - 0.06, Math.min(half + 0.06, x));
  return y > top ? { p: [at, top + out, out - (y - top)], n: [0, 1, 0] } : { p: [at, Math.max(0.02, y), out], n: [0, 0, 1] };
};
/** The outside of a tank. x is metres round it from the +z side. */
export const onShell = (a: number, b: number, top: number, ex = EX): Wrap => (x, y, out) => {
  const s = sectionAt(a, b, x / ((a + b) / 2), ex), over = Math.max(0, y - top), o = over ? out - over : out;
  return { p: [s.x + s.lx * o, over ? top + out : Math.max(0.02, y), s.z + s.lz * o], n: over ? [0, 1, 0] : [s.lx, 0, s.lz] };
};
/** Over the back of a lying pipe: x along it, y metres round from the crown, below 0 on the +z side. */
export const onPipe = (long: number, high: number, deep: number, ex = EX): Wrap => (x, y, out) => {
  const s = sectionAt(deep / 2, high / 2, -y / ((high + deep) / 4), ex);
  return { p: [Math.max(-long / 2, Math.min(long / 2, x)), high / 2 + s.z + s.lz * out, s.x + s.lx * out], n: [0, s.lz, s.lx] };
};

/** Outline of a clump: [angle, reach] with the tips drooping. Three corners a leaf, or two for the ones on top. */
function leafEdge(n: number, rnd: Rnd, full: boolean): [number, number][] {
  const step = (Math.PI * 2) / n, turn = rnd() * 6, edge: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = turn + (i + (rnd() - 0.5) * 0.4) * step, s = Math.sin(t + step * 0.5), droop = step * 0.22 * (Math.cos(t) > 0 ? -1 : 1);
    edge.push([t, 0.8]);
    if (full) edge.push([t + step * 0.3, 0.98]);
    edge.push([t + step * 0.6 + droop, 1.1 + rnd() * 0.24 - s * 0.1]);
  }
  return edge;
}

/**
 * One clump of leaves in layers of cut paper: a dark one behind, two mid ones, a sunlit one.
 * Its edge is all leaf tips. `hang` stretches the lower half; `bent` adds the corners a curved surface needs.
 */
export function clump(brush: Brush, wrap: Wrap, cx: number, cy: number, rx: number, ry: number, rnd: Rnd, hang = 1.3): void {
  const side = rnd() < 0.5 ? -1 : 1;
  const layers = [[1, 0.03, 0, 0], [0.62, 0.065, side * 0.3, 0.12], [0.44, 0.085, -side * 0.42, -0.16], [0.34, 0.11, side * 0.26, 0.3]] as const;
  layers.forEach(([size, out, right, up], k) => {
    if (k && rx < 0.7 && k !== 1) return;
    if (k === 3 && (rx < 1.2 || rnd() < 0.4)) return;
    const r0 = rx * size, r1 = ry * size, big = r0 > 1.3, n = Math.max(k ? 5 : 6, Math.min(k ? 8 : 14, Math.round(((r0 + r1) * 3.14) / (k ? 1.05 : 0.8)))), edge = leafEdge(n, rnd, !k || big), ox = cx + right * rx, oy = cy + up * ry;
    // Leaves inside the outline are printed, at about the size of the ones that make its edge
    const [c0, c1, c2, c3] = brush.pen.atlas.cell(`leaf${k ? (k === 3 ? 2 : 1) : 0}`), u0 = (c0 + c2) / 2, v0 = (c1 + c3) / 2, du = ((c2 - c0) / 2.8) * Math.min(1, r0 / 1.5), dv = ((c3 - c1) / 2.8) * Math.min(1, r0 / 1.5);
    brush.mesh('main', 0, (corner, face) => {
      const put = (t: number, r: number) => { const s = Math.sin(t); return corner(wrap(ox + Math.cos(t) * r0 * r, oy + s * r1 * r * (s < 0 ? hang : 1), out + (1 - r) * 0.02), u0 + Math.cos(t) * r * du, v0 + s * r * dv); };
      const mid = put(0, 0), rim = edge.map(([t, r]) => put(t, r)), m = rim.length;
      // Big clumps get a ring in between, so they follow what they grow on
      const half = big ? edge.map(([t]) => put(t, 0.5)) : null;
      for (let i = 0; i < m; i++) {
        const j = (i + 1) % m;
        if (!half) face(mid, rim[i], rim[j]);
        else if (i % 3 === 0) {
          const e = (i + 3) % m;
          face(mid, half[i], half[e]); face(half[i], rim[i], rim[i + 1]); face(half[i], rim[i + 1], rim[i + 2]); face(half[i], rim[i + 2], half[e]); face(half[e], rim[i + 2], rim[e]);
        }
      }
    });
  });
}

/** Clumps strung along a line from x0 to x1, thick here and thin there. `cover` 0..1. */
export function overgrow(brush: Brush, wrap: Wrap, x0: number, x1: number, y: number, size: number, rnd: Rnd, cover = 0.6, hang = 1.4): void {
  for (let x = x0 + rnd() * size; x < x1 - size * 0.3; ) {
    const s = size * between(rnd, 0.55, 1.15);
    if (rnd() < cover) clump(brush, wrap, x, y - s * between(rnd, 0, 0.35), s, s * between(rnd, 0.55, 0.85), rnd, hang * between(rnd, 0.8, 1.5));
    x += s * between(rnd, 1.05, 2);
  }
}

export function curve(points: readonly V3[], steps: number): V3[] {
  return new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal').getPoints(steps).map((p) => [p.x, p.y, p.z]);
}

export interface LimbOptions {
  seg?: number;
  value?: number;
  /** Bark by default; null for plain ink. */
  cell?: string | null;
  /** Flattens it along each axis, for roots that lie against something. */
  squash?: V3;
  /** How deep the grooves between its strands are, 0..0.3. */
  lumps?: number;
  surface?: Surface;
  /** Leave out the back: for things that lie against a wall facing +z. */
  front?: boolean;
}
/** A root, trunk or branch along points, `radius` from 0 at its start to 1 at its end. */
export function limb(brush: Brush, points: readonly V3[], radius: (t: number) => number, { seg = 8, value = 0, cell = 'bark', squash = [1, 1, 1], lumps = 0.12, surface = 'main', front = false }: LimbOptions = {}): void {
  const pts = points.map((p) => new THREE.Vector3(...p)), T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), out = new THREE.Vector3();
  let walked = 0;
  const rings = pts.map((p, j): Skin[] => {
    T.subVectors(pts[Math.min(pts.length - 1, j + 1)], pts[Math.max(0, j - 1)]).normalize();
    if (j) walked += p.distanceTo(pts[j - 1]);
    if (!j && front) A.set(0, 0, -1);
    else if (!j) A.crossVectors(Math.abs(T.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), T);
    A.addScaledVector(T, -A.dot(T)).normalize();
    B.crossVectors(T, A);
    const r = Math.max(0.004, radius(j / (pts.length - 1)));
    return Array.from({ length: seg + 1 }, (_, i) => {
      const f = front ? Math.PI * (0.42 + (1.16 * i) / seg) : ((i % seg) / seg) * Math.PI * 2, wave = 1 + lumps * Math.sin(3 * f + walked / Math.max(0.6, r * 3.2));
      out.set(0, 0, 0).addScaledVector(A, Math.cos(f)).addScaledVector(B, Math.sin(f));
      const n = new THREE.Vector3(out.x / squash[0], out.y / squash[1], out.z / squash[2]).normalize();
      return { p: [p.x + out.x * r * wave * squash[0], p.y + out.y * r * wave * squash[1], p.z + out.z * r * wave * squash[2]], n: [n.x, n.y, n.z] };
    });
  });
  brush.skin(rings, { surface, value, cell: cell ? () => cell : undefined, tu: Math.ceil(seg / 2), tv: 3 });
}

/** Tapers from `a` to `b`, holding its width at first. */
export const taper = (a: number, b: number, hold = 1.4) => (t: number): number => b + (a - b) * (1 - Math.pow(t, hold));

/** Roots flowing down a wall facing +z from `top` to the ground, forking as they go. Never further out than `deep`. */
export function wallRoots(brush: Brush, x: number, top: number, wide: number, r: number, rnd: Rnd, deep = 0.15, value = 0): void {
  const down = (sx: number, sy: number, ex: number, ey: number, r0: number, r1: number, forks: number): void => {
    const mid: V3[] = [[sx, sy, 0], [sx + (ex - sx) * 0.2 + between(rnd, -0.3, 0.3) * r0 * 2, sy + (ey - sy) * 0.3, 0], [sx + (ex - sx) * 0.55 + between(rnd, -1, 1) * r0, sy + (ey - sy) * 0.65, 0], [ex, ey, 0]];
    const pts = curve(mid, Math.max(4, Math.round((sy - ey) / 1.5))), squash = Math.min(1, deep / Math.max(r0 * 1.15, 0.01));
    limb(brush, pts, taper(r0, r1, 1.1), { seg: 4, front: true, squash: [1, 1, squash], value: value + between(rnd, -0.08, 0.06) });
    for (let i = 0; i < forks; i++) {
      const at = pts[Math.floor(pts.length * between(rnd, 0.25, 0.7))], left = i % 2 ? -1 : 1;
      down(at[0], at[1], at[0] + left * between(rnd, 0.35, 0.8) * wide, 0, r0 * 0.62, r1 * 0.6, forks > 1 ? 1 : 0);
    }
  };
  down(x, top, x + between(rnd, -0.3, 0.3) * wide, 0, r, r * 0.55, 2);
}

/** Thin creepers hanging from a line along x, with a few leaves on each. */
export function strands(brush: Brush, x0: number, x1: number, y: number, z: number, longest: number, rnd: Rnd, step = 1.2, thick = 1): void {
  for (let x = x0 + rnd() * step; x < x1; x += step * between(rnd, 0.3, 1.8)) {
    const l = longest * between(rnd, 0.3, 1), sway = between(rnd, -0.3, 0.3);
    limb(brush, [[x, y, z], [x + sway * 0.3, y - l * 0.5, z + 0.04], [x + sway, y - l, z]], (t) => (0.045 - t * 0.025) * thick, { seg: 3, cell: null, value: -0.38, lumps: 0 });
    brush.mesh('main', rnd() < 0.5 ? -0.1 : 0.1, (corner, face) => {
      for (let k = 0.25; k < 1.02; k += (1.05 * thick) / l) {
        const s = thick * between(rnd, 0.24, 0.42) * (1.15 - k * 0.4), lx = x + sway * k * k, ly = y - l * k, w = rnd() < 0.5 ? -1 : 1;
        const leaf = [[0, 0.02], [w * s * 0.62, -s * 0.12], [w * s * 0.8, -s * 1.15], [w * s * 0.14, -s * 0.72]].map(([a, b]) => [lx + a, ly + b] as const);
        const f = leaf.map(([a, b]) => corner({ p: [a, b, z + 0.05], n: [0, 0.5, 0.87] })), g = leaf.map(([a, b]) => corner({ p: [a, b, z + 0.05], n: [0, 0.5, -0.87] }));
        const [i, j] = w > 0 ? [2, 1] : [1, 2];
        face(f[0], f[i], f[j]); face(g[0], g[j], g[i]);
        const [m, n] = w > 0 ? [3, 2] : [2, 3];
        face(f[0], f[m], f[n]); face(g[0], g[n], g[m]);
      }
    });
  }
}

/** One palm frond growing from the origin towards +z: an arching rib with leaflets, or a plain blade. */
export function frond(brush: Brush, long: number, wide: number, rise: number, rnd: Rnd, value: number, blade = false): void {
  const rib = (t: number): V3 => blade ? [0, long * rise * (t - t * t * 0.45), long * (0.22 * t + 0.62 * t * t)] : [0, rise * long * (Math.sin(t * 2.3) - t * t * 0.62), long * t * (1 - 0.12 * t * t)];
  brush.mesh('main', value, (corner, face) => {
    // Both faces: from below a leaf is its own shadow
    const both = (a: V3, b: V3, c: V3, n: V3): void => {
      face(corner({ p: a, n }), corner({ p: b, n }), corner({ p: c, n }));
      const m: V3 = [n[0], n[1] * 0.2, n[2]];
      face(corner({ p: a, n: m }), corner({ p: c, n: m }), corner({ p: b, n: m }));
    };
    const strip = (w: number): void => {
      const at = (t: number, s: number): V3 => { const [, y, z] = rib(t); return [s * w, y, z]; }, up: V3 = [0.2, 0.9, 0.2], cuts = blade ? [[0, 0.5], [0.4, 1], [0.74, 0.7]] as const : [[0, 1], [0.5, 1]] as const;
      cuts.forEach(([t, k], i) => {
        if (i === cuts.length - 1) { both(at(t, -k), at(1, 0), at(t, k), up); return; }
        const [t1, k1] = cuts[i + 1];
        both(at(t, -k), at(t1, k1), at(t, k), up); both(at(t, -k), at(t1, -k1), at(t1, k1), up);
      });
    };
    strip(blade ? wide : long * 0.014);
    if (blade) return;
    // Slim leaflets with air between them, swept forward and drooping at the tip
    const n = 7;
    for (let i = 0; i < n; i++) {
      const t0 = 0.12 + (i / n) * 0.86, a = rib(t0), b = rib(t0 + 0.075), w = wide * Math.sin(Math.PI * (0.22 + 0.7 * (i / n))) * between(rnd, 0.88, 1.08);
      for (const s of [-1, 1]) {
        const p: V3 = [s * w, a[1] - w * 0.3, a[2] + w * 0.55], up: V3 = [s * 0.45, 0.85, 0];
        if (s > 0) both(a, b, p, up); else both(a, p, b, up);
      }
    }
  });
}

/** Tree fern: a leaning trunk with a mop of fronds, for skylines. */
export function treefern(brush: Brush, high: number, long: number, rnd: Rnd, value = 0): void {
  const lean = between(rnd, -0.2, 0.2) * high;
  limb(brush, curve([[0, -1, 0], [lean * 0.2, high * 0.5, 0], [lean, high, 0]], 5), taper(high * 0.045, high * 0.028), { seg: 6, value: value - 0.1 });
  palm(brush.at(lean, high - 0.2, 0), 9, long, rnd, value);
}

/** Fronds in a rosette. */
export function palm(brush: Brush, n: number, long: number, rnd: Rnd, tone = 0): void {
  for (let i = 0; i < n; i++) {
    const l = long * between(rnd, 0.65, 1.1);
    frond(brush.at(0, 0, 0, (i / n) * Math.PI * 2 + rnd() * 0.5), l, l * between(rnd, 0.24, 0.32), between(rnd, 0.35, 0.8), rnd, tone + (i % 3) * 0.12 - 0.18);
  }
}
export function blades(brush: Brush, n: number, long: number, rnd: Rnd, tone = 0): void {
  for (let i = 0; i < n; i++) {
    const l = long * between(rnd, 0.5, 1.1);
    frond(brush.at(0, 0, 0, (i / n) * Math.PI * 2 + rnd() * 0.7), l, l * 0.05, between(rnd, 0.7, 1.5), rnd, tone + (i % 2) * 0.16 - 0.24, true);
  }
}

/** Roots crawling over the ground from the origin towards +x, forking. Never higher than a shin. */
export function crawl(brush: Brush, long: number, r: number, rnd: Rnd, forks = 2, value = -0.04): void {
  const bend = between(rnd, -0.45, 0.45), n = Math.max(4, Math.round(long * 1.15)), pts: V3[] = [];
  let x = 0, z = 0, a = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([x, r * 0.35 * (1 - t * t * 2.6), z]);
    a += bend / n + Math.sin(i * 1.25 + bend * 20) * 0.32;
    x += Math.cos(a) * (long / n); z += Math.sin(a) * (long / n);
  }
  limb(brush, pts, taper(r, r * 0.22, 1.1), { seg: 5, squash: [1, 0.85, 1], value, lumps: 0.05 });
  for (let i = 0; i < forks; i++) {
    const p = pts[Math.floor(n * between(rnd, 0.2, 0.6))];
    crawl(brush.at(p[0], 0, p[2], (i % 2 ? 1 : -1) * between(rnd, 0.5, 1)), long * between(rnd, 0.4, 0.65), r * 0.6, rnd, forks - 2, value + 0.06);
  }
}

/** A cushion of leaves, flat underneath: bushes, tree crowns, moss. */
export function puff(brush: Brush, rx: number, h: number, rz: number, rnd: Rnd, value: number, leaf = 0.9): void {
  const n = Math.max(6, Math.min(11, Math.round(((rx + rz) * 3) / leaf))), lump = Array.from({ length: n }, () => between(rnd, 0.84, 1.1)), dip = Array.from({ length: n }, () => between(rnd, -0.16, 0.1));
  const [u0, v0, u1, v1] = brush.pen.atlas.cell(`leaf${value < -0.16 ? 0 : value < 0.03 ? 1 : 2}`), fu = (u0 + u1) / 2, fv = (v0 + v1) / 2, du = (u1 - u0) / 2.5, dv = (v1 - v0) / 2.5;
  brush.mesh('main', value, (corner, face) => {
    const put = (i: number, a: number, r: number, y: number, up: number) => {
      const t = ((i + a) / n) * Math.PI * 2, k = r * lump[i % n], c = Math.cos(t), s = Math.sin(t);
      return corner({ p: [c * rx * k, (y + (y < 0.6 ? dip[i % n] : 0)) * h, -s * rz * k], n: [c * (1 - up), up, -s * (1 - up)] }, fu + c * r * du, fv + s * r * dv);
    };
    const top = corner({ p: [0, h, 0], n: [0, 1, 0] }, fu, fv), low = corner({ p: [0, h * 0.1, 0], n: [0, -1, 0] });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a0 = put(i, 0, 0.66, 0.82, 0.8), a1 = put(j, 0, 0.66, 0.82, 0.8), b0 = put(i, 0, 1, 0.36, 0.35), b1 = put(j, 0, 1, 0.36, 0.35), tip = put(i, 0.55, 1.1, -0.02, 0.1);
      face(top, a0, a1); face(a0, b0, b1); face(a0, b1, a1); face(b0, tip, b1);
      if (h > 0.5) face(low, put(j, 0, 1, 0.36, -0.9), put(i, 0, 1, 0.36, -0.9));
    }
  });
}

/** Overlapping cushions: a hedge or a crown that keeps its edge ragged from every side. */
export function thicket(brush: Brush, rx: number, h: number, rz: number, rnd: Rnd, n: number, value = 0): void {
  for (let i = 0; i < n; i++) {
    const s = between(rnd, 0.46, 0.75), t = (i / n) * Math.PI * 2 + rnd(), r = i ? 0.6 : 0;
    puff(brush.at(Math.cos(t) * rx * r, h * (i ? between(rnd, 0, 0.35) : 0.35), Math.sin(t) * rz * r, rnd() * 3), rx * s, h * s, rz * s, rnd, value + between(rnd, -0.2, 0.1));
  }
}

/** A forest giant. Trunk, buttress roots that meet the ground `spread` metres out, and a layered crown. */
export function giant(brush: Brush, r: number, high: number, spread: number, rnd: Rnd, o: { crown?: number; roots?: number; value?: number; seg?: number } = {}): void {
  const { crown = high * 0.42, roots = 7, value = 0, seg = 10 } = o, lean = between(rnd, -0.12, 0.12) * high;
  const trunk = curve([[0, -1, 0], [lean * 0.1, high * 0.3, 0], [lean * 0.6, high * 0.65, 0], [lean, high, 0]], 12);
  limb(brush, trunk, (t) => r * (1.35 - t * 0.85 + 0.6 * Math.pow(1 - t, 6)), { seg, value: value - 0.06, lumps: 0.16 });
  for (let i = 0; i < roots; i++) {
    const a = (i / roots) * Math.PI * 2 + rnd() * 0.5, c = Math.cos(a), s = Math.sin(a), far = spread * between(rnd, 0.7, 1.15), y = high * between(rnd, 0.16, 0.34);
    limb(brush, curve([[c * r * 0.6, y, s * r * 0.6], [c * r * 1.5, y * 0.55, s * r * 1.5], [c * far * 0.6, y * 0.16, s * far * 0.6], [c * far + s * 2, -0.6, s * far - c * 2]], seg > 8 ? 9 : 6), taper(r * 0.42, r * 0.13), { seg: seg > 8 ? 7 : 5, value: value + between(rnd, -0.08, 0.06) });
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + rnd(), l = crown * between(rnd, 0.5, 0.8);
    limb(brush, curve([[lean * 0.85, high * 0.8, 0], [lean + Math.cos(a) * l * 0.5, high * 0.96, Math.sin(a) * l * 0.5], [lean + Math.cos(a) * l, high * 1.04, Math.sin(a) * l]], 5), taper(r * 0.34, r * 0.1), { seg: 5, value: value - 0.1 });
    thicket(brush.at(lean + Math.cos(a) * l, high * between(rnd, 0.92, 1.06), Math.sin(a) * l), crown * 0.5, crown * 0.5, crown * 0.5, rnd, 2, value);
  }
  thicket(brush.at(lean, high * 1.06, 0), crown * 0.72, crown * 0.62, crown * 0.72, rnd, 3, value + 0.04);
}
