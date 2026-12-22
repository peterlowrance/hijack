import * as THREE from 'three';
import type { SurfaceRole, V2, V3 } from './types';

/** Triangles for one role on one node, in that node's local space. */
export interface Bucket {
  p: number[];
  n: number[];
  /** Primitive number per vertex, so the ink pass can draw lines between merged pieces. */
  k: number[];
}

/** One slice of a hull: a rectangle w by d with its corners cut by c, centred on x, z. */
export interface Slice {
  y: number;
  w: number;
  d: number;
  c?: number;
  x?: number;
  z?: number;
}

export type Face = 'front' | 'back' | 'left' | 'right';

/** A coarse pen drops pieces whose longest side is under this, in metres. */
const COARSE_MIN = 0.24;

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const _n = new THREE.Vector3();

/** Full counter-clockwise outline from the x >= 0 half, listed top to bottom. */
export function mirrorPoly(half: V2[]): V2[] {
  const right = [...half].reverse();
  const left = half.filter(([x]) => x > 1e-6).map(([x, y]) => [-x, y] as V2);
  return [...right, ...left];
}

export function scalePoly(poly: V2[], sx: number, sy = sx): V2[] {
  return poly.map(([x, y]) => [x * sx, y * sy]);
}

export function rect(w: number, h: number, cut = 0, x = 0, y = 0): V2[] {
  const a = w / 2;
  const b = h / 2;
  if (cut <= 0) return [[x + a, y - b], [x + a, y + b], [x - a, y + b], [x - a, y - b]];
  return [
    [x + a, y - b + cut], [x + a, y + b - cut], [x + a - cut, y + b], [x - a + cut, y + b],
    [x - a, y + b - cut], [x - a, y - b + cut], [x - a + cut, y - b], [x + a - cut, y - b],
  ];
}

function ccw(poly: V2[]): V2[] {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % poly.length];
    area += x0 * y1 - x1 * y0;
  }
  return area < 0 ? [...poly].reverse() : poly;
}

/** Shrinks a counter-clockwise polygon by b with mitred corners. */
export function insetPoly(poly: V2[], b: number): V2[] {
  const k = poly.length;
  return poly.map((p, i) => {
    const q = poly[(i + k - 1) % k];
    const r = poly[(i + 1) % k];
    const l1 = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1;
    const l2 = Math.hypot(r[0] - p[0], r[1] - p[1]) || 1;
    const n1: V2 = [-(p[1] - q[1]) / l1, (p[0] - q[0]) / l1];
    const n2: V2 = [-(r[1] - p[1]) / l2, (r[0] - p[0]) / l2];
    const s = b / Math.max(0.35, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
    return [p[0] + (n1[0] + n2[0]) * s, p[1] + (n1[1] + n2[1]) * s];
  });
}

/**
 * Draws hard-surface shapes into per-node, per-role buckets. Bodies are flat
 * shaded; round parts carry smooth normals around their axis so an ink pass
 * does not outline every facet.
 */
export class Pen {
  readonly nodes = new Map<string, Map<SurfaceRole, Bucket>>();
  private m = new THREE.Matrix4();
  private bucketMap: Map<SurfaceRole, Bucket>;
  private part = 0;

  /**
   * A coarse pen draws the same shapes for distance and shadows: no bevels, half
   * the segments, no panel lines, no small hardware. Lights and rip marks stay.
   */
  constructor(readonly coarse = false) {}

  /** Draw one piece, then take it back if a coarse pen has no use for something that small. */
  private piece(role: SurfaceRole, draw: () => void): void {
    if (!this.coarse || role === 'signal' || role === 'glow') return draw();
    const from = this.bucketMap.get(role)?.p.length ?? 0;
    draw();
    const bucket = this.bucketMap.get(role);
    if (!bucket || bucket.p.length === from) return;
    let longest = 0;
    for (let axis = 0; axis < 3; axis++) {
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = from + axis; i < bucket.p.length; i += 3) {
        lo = Math.min(lo, bucket.p[i]);
        hi = Math.max(hi, bucket.p[i]);
      }
      longest = Math.max(longest, hi - lo);
    }
    if (longest >= COARSE_MIN) return;
    bucket.p.length = bucket.n.length = from;
    bucket.k.length = from / 3;
    if (!from) this.bucketMap.delete(role);
  }

  /** Draw on a node. `mirror` flips x, so a left limb can be reused on the right. */
  on(node: string, mirror: boolean, draw: () => void): void {
    const prevMap = this.bucketMap;
    const prev = this.m;
    this.bucketMap = this.nodes.get(node) ?? new Map();
    this.nodes.set(node, this.bucketMap);
    this.m = new THREE.Matrix4();
    if (mirror) this.m.makeScale(-1, 1, 1);
    draw();
    this.m = prev;
    this.bucketMap = prevMap;
  }

  at(pos: V3, rot: V3, draw: () => void, scale = 1): void {
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(scale, scale, scale),
    );
    this.under(local, draw);
  }

  /** Same, squashed or stretched per axis. */
  stretch(scale: V3, draw: () => void): void {
    this.under(new THREE.Matrix4().makeScale(...scale), draw);
  }

  private under(local: THREE.Matrix4, draw: () => void): void {
    const prev = this.m;
    this.m = prev.clone().multiply(local);
    draw();
    this.m = prev;
  }

  /** Draw twice, the second time mirrored in x. */
  both(draw: () => void): void {
    draw();
    this.under(new THREE.Matrix4().makeScale(-1, 1, 1), draw);
  }

  /** Local -Y runs from a to b. */
  along(a: V3, b: V3, draw: (length: number) => void): void {
    const from = new THREE.Vector3(...a);
    const dir = new THREE.Vector3(...b).sub(from);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
    this.under(new THREE.Matrix4().compose(from, q, new THREE.Vector3(1, 1, 1)), () => draw(len));
  }

  private next(): void {
    this.part = (this.part % 61) + 1;
  }

  private tri(role: SurfaceRole, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, normals?: THREE.Vector3[]): void {
    let bucket = this.bucketMap.get(role);
    if (!bucket) this.bucketMap.set(role, (bucket = { p: [], n: [], k: [] }));
    const flip = this.m.determinant() < 0;
    _a.copy(a).applyMatrix4(this.m);
    _b.copy(flip ? c : b).applyMatrix4(this.m);
    _c.copy(flip ? b : c).applyMatrix4(this.m);
    _n.crossVectors(_e1.subVectors(_b, _a), _e2.subVectors(_c, _a));
    if (_n.lengthSq() < 1e-14) return;
    _n.normalize();
    bucket.p.push(_a.x, _a.y, _a.z, _b.x, _b.y, _b.z, _c.x, _c.y, _c.z);
    bucket.k.push(this.part, this.part, this.part);
    if (!normals) {
      for (let i = 0; i < 3; i++) bucket.n.push(_n.x, _n.y, _n.z);
      return;
    }
    const nm = new THREE.Matrix3().getNormalMatrix(this.m);
    for (const v of flip ? [normals[0], normals[2], normals[1]] : normals) {
      _n.copy(v).applyMatrix3(nm).normalize();
      bucket.n.push(_n.x, _n.y, _n.z);
    }
  }

  /** Skin between rings of equal length, counter-clockwise about the direction of travel. */
  loft(role: SurfaceRole, rings: THREE.Vector3[][], capStart = true, capEnd = true, inward = false): void {
    this.next();
    this.piece(role, () => this.skin(role, rings, capStart, capEnd, inward));
  }

  private skin(role: SurfaceRole, rings: THREE.Vector3[][], capStart: boolean, capEnd: boolean, inward: boolean): void {
    const put = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) =>
      inward ? this.tri(role, a, c, b) : this.tri(role, a, b, c);
    for (let r = 0; r + 1 < rings.length; r++) {
      const lo = rings[r];
      const hi = rings[r + 1];
      for (let i = 0; i < lo.length; i++) {
        const j = (i + 1) % lo.length;
        put(lo[i], lo[j], hi[j]);
        put(lo[i], hi[j], hi[i]);
      }
    }
    const fan = (ring: THREE.Vector3[], rev: boolean) => {
      for (let i = 1; i + 1 < ring.length; i++) {
        if (rev) put(ring[0], ring[i + 1], ring[i]);
        else put(ring[0], ring[i], ring[i + 1]);
      }
    };
    if (capStart) fan(rings[0], true);
    if (capEnd) fan(rings[rings.length - 1], false);
  }

  /** Bevelled slab: an outline in xy, pushed from z0 to z1. `front` reshapes the z1 end. */
  prism(role: SurfaceRole, outline: V2[], z0: number, z1: number, bevel = 0.04, front?: { scale?: V2; shift?: V2; back?: number }): void {
    this.piece(role, () => this.slab(role, outline, z0, z1, this.coarse ? 0 : bevel, this.coarse ? 0 : front?.back ?? bevel, front));
  }

  private slab(role: SurfaceRole, outline: V2[], z0: number, z1: number, bevel: number, backBevel: number, front?: { scale?: V2; shift?: V2 }): void {
    const poly = ccw(outline);
    const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
    const cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    const [sx, sy] = front?.scale ?? [1, 1];
    const [dx, dy] = front?.shift ?? [0, 0];
    const far = poly.map(([x, y]) => [cx + (x - cx) * sx + dx, cy + (y - cy) * sy + dy] as V2);
    const ring = (pts: V2[], z: number) => pts.map(([x, y]) => new THREE.Vector3(x, y, z));
    const rings: THREE.Vector3[][] = [];
    if (backBevel > 0) rings.push(ring(insetPoly(poly, backBevel), z0));
    rings.push(ring(poly, z0 + backBevel));
    rings.push(ring(far, z1 - bevel));
    if (bevel > 0) rings.push(ring(insetPoly(far, bevel), z1));
    this.loft(role, rings, false, false);
    const cap = (pts: THREE.Vector3[], rev: boolean) => {
      const flat = pts.map((p) => new THREE.Vector2(p.x, p.y));
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(flat, [])) {
        if (rev) this.tri(role, pts[i], pts[k], pts[j]);
        else this.tri(role, pts[i], pts[j], pts[k]);
      }
    };
    cap(rings[0], true);
    cap(rings[rings.length - 1], false);
  }

  /** Bevelled slab whose outline is a side view given as [z, y], spanning x0 to x1. */
  sidePrism(role: SurfaceRole, outlineZY: V2[], x0: number, x1: number, bevel = 0.04, outer?: { scale?: V2; shift?: V2; back?: number }): void {
    // Local z runs along +x, so local x runs along -z.
    this.at([0, 0, 0], [0, Math.PI / 2, 0], () => {
      this.prism(role, outlineZY.map(([z, y]) => [-z, y]), x0, x1, bevel, outer && { ...outer, shift: outer.shift && [-outer.shift[0], outer.shift[1]] });
    });
  }

  /** Bevelled frame between two outlines with the same point count. */
  frame(role: SurfaceRole, outer: V2[], inner: V2[], z0: number, z1: number, bevel = 0.02): void {
    const o = ccw(outer);
    const i = ccw(inner);
    const ring = (pts: V2[], z: number) => pts.map(([x, y]) => new THREE.Vector3(x, y, z));
    const outs = [ring(o, z0), ring(o, z1 - bevel), ring(insetPoly(o, bevel), z1)];
    const ins = [ring(insetPoly(i, -bevel), z1), ring(i, z1 - bevel), ring(i, z0)];
    this.loft(role, [...outs, ...ins, outs[0]], false, false);
  }

  /** Chamfered body through slices stacked along y. */
  hull(role: SurfaceRole, slices: Slice[], bevel = 0.05): void {
    if (this.coarse) bevel = 0;
    const s = [...slices].sort((a, b) => a.y - b.y);
    const ring = (q: Slice, inset: number, y: number) => {
      const a = q.w / 2 - inset;
      const b = q.d / 2 - inset;
      const c = Math.min(q.c ?? Math.min(q.w, q.d) * 0.18, a * 0.95, b * 0.95);
      const x = q.x ?? 0;
      const z = q.z ?? 0;
      return ([[-a + c, b], [a - c, b], [a, b - c], [a, -b + c], [a - c, -b], [-a + c, -b], [-a, -b + c], [-a, b - c]] as V2[])
        .map(([px, pz]) => new THREE.Vector3(px + x, y, pz + z));
    };
    const first = s[0];
    const last = s[s.length - 1];
    const rings: THREE.Vector3[][] = [];
    if (bevel > 0) rings.push(ring(first, bevel, first.y));
    rings.push(ring(first, 0, first.y + bevel));
    for (const q of s.slice(1, -1)) rings.push(ring(q, 0, q.y));
    rings.push(ring(last, 0, last.y - bevel));
    if (bevel > 0) rings.push(ring(last, bevel, last.y));
    this.loft(role, rings);
  }

  /** Work on one flat side of a hull segment: +z out of the face, +y up it, origin at its centre. */
  face(lo: Slice, hi: Slice, side: Face, draw: (w: number, h: number) => void): void {
    const mid = (q: Slice): THREE.Vector3 => {
      const x = q.x ?? 0;
      const z = q.z ?? 0;
      if (side === 'front') return new THREE.Vector3(x, q.y, z + q.d / 2);
      if (side === 'back') return new THREE.Vector3(x, q.y, z - q.d / 2);
      if (side === 'left') return new THREE.Vector3(x + q.w / 2, q.y, z);
      return new THREE.Vector3(x - q.w / 2, q.y, z);
    };
    const a = mid(lo);
    const b = mid(hi);
    const right = { front: [1, 0, 0], back: [-1, 0, 0], left: [0, 0, -1], right: [0, 0, 1] }[side];
    const x = new THREE.Vector3(right[0], right[1], right[2]);
    const y = b.clone().sub(a);
    const h = y.length();
    y.normalize();
    x.addScaledVector(y, -x.dot(y)).normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    const across = (q: Slice) => (side === 'front' || side === 'back' ? q.w : q.d) - 2 * (q.c ?? Math.min(q.w, q.d) * 0.18);
    const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(a.add(b).multiplyScalar(0.5));
    this.under(m, () => draw((across(lo) + across(hi)) / 2, h));
  }

  box(role: SurfaceRole, w: number, h: number, d: number, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], bevel = 0.025): void {
    this.at(pos, rot, () => this.hull(role, [{ y: -h / 2, w, d, c: bevel }, { y: h / 2, w, d, c: bevel }], bevel));
  }

  /**
   * Turned shape: [radius, y] pairs going up. Smooth around, hard along.
   * `inward` makes a bore: it faces the axis and is only capped at its narrow end.
   * `open` leaves an end uncapped so a bore can show through it.
   */
  lathe(role: SurfaceRole, profile: V2[], seg = 14, inward = false, open?: 'start' | 'end'): void {
    this.next();
    const around = this.coarse ? Math.max(5, Math.ceil(seg / 2)) : seg;
    this.piece(role, () => this.turn(role, profile, around, inward, open));
  }

  private turn(role: SurfaceRole, profile: V2[], seg: number, inward: boolean, open?: 'start' | 'end'): void {
    const p = profile;
    const pt = (r: number, y: number, i: number) => {
      const t = (i / seg) * Math.PI * 2;
      return new THREE.Vector3(Math.sin(t) * r, y, Math.cos(t) * r);
    };
    for (let k = 0; k + 1 < p.length; k++) {
      const [r0, y0] = p[k];
      const [r1, y1] = p[k + 1];
      const len = Math.hypot(r1 - r0, y1 - y0) || 1;
      const nr = (y1 - y0) / len;
      const ny = -(r1 - r0) / len;
      for (let i = 0; i < seg; i++) {
        const norm = (j: number) => {
          const t = (j / seg) * Math.PI * 2;
          return new THREE.Vector3(Math.sin(t) * nr, ny, Math.cos(t) * nr).multiplyScalar(inward ? -1 : 1);
        };
        const a = pt(r0, y0, i);
        const b = pt(r0, y0, i + 1);
        const c = pt(r1, y1, i + 1);
        const d = pt(r1, y1, i);
        const n0 = norm(i);
        const n1 = norm(i + 1);
        if (inward) {
          this.tri(role, a, c, b, [n0, n1, n1]);
          this.tri(role, a, d, c, [n0, n0, n1]);
        } else {
          this.tri(role, a, b, c, [n0, n1, n1]);
          this.tri(role, a, c, d, [n0, n1, n0]);
        }
      }
    }
    const cap = (r: number, y: number, up: boolean) => {
      if (r < 1e-4) return;
      for (let i = 1; i + 1 < seg; i++) {
        if (up !== inward) this.tri(role, pt(r, y, 0), pt(r, y, i), pt(r, y, i + 1));
        else this.tri(role, pt(r, y, 0), pt(r, y, i + 1), pt(r, y, i));
      }
    };
    const [r0, y0] = p[0];
    const [r1, y1] = p[p.length - 1];
    if (open !== 'start' && !(inward && r0 >= r1)) cap(r0, y0, false);
    if (open !== 'end' && !(inward && r1 > r0)) cap(r1, y1, true);
  }

  /** Faceted ball about the current origin. */
  ball(role: SurfaceRole, r: number, seg = 10): void {
    const profile: V2[] = [];
    const rows = this.coarse ? 3 : 6;
    for (let i = 0; i <= rows; i++) {
      const t = -Math.PI / 2 + (i / rows) * Math.PI;
      profile.push([Math.max(0, Math.cos(t) * r), Math.sin(t) * r]);
    }
    this.lathe(role, profile, seg);
  }

  /** Bevelled cylinder from y0 up to y1. */
  cyl(role: SurfaceRole, r: number, y0: number, y1: number, seg = 14, bevel = 0.03): void {
    this.lathe(role, [[r - bevel, y0], [r, y0 + bevel], [r, y1 - bevel], [r - bevel, y1]], seg);
  }

  /** Lathe or cylinder work turned so +y points along +x. */
  acrossX(pos: V3, draw: () => void): void {
    this.at(pos, [0, 0, -Math.PI / 2], draw);
  }

  /** Hose through points. */
  hose(role: SurfaceRole, points: V3[], r: number, steps = 10, seg = 7): void {
    this.next();
    if (this.coarse) {
      if (r < 0.07) return;
      steps = Math.ceil(steps / 2);
      seg = 4;
    }
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const frames = curve.computeFrenetFrames(steps, false);
    const rings: THREE.Vector3[][] = [];
    const norms: THREE.Vector3[][] = [];
    for (let s = 0; s <= steps; s++) {
      const c = curve.getPointAt(s / steps);
      const ns: THREE.Vector3[] = [];
      for (let i = 0; i < seg; i++) {
        const t = (i / seg) * Math.PI * 2;
        ns.push(frames.normals[s].clone().multiplyScalar(Math.cos(t)).addScaledVector(frames.binormals[s], Math.sin(t)));
      }
      norms.push(ns);
      rings.push(ns.map((v) => c.clone().addScaledVector(v, r)));
    }
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < seg; i++) {
        const j = (i + 1) % seg;
        this.tri(role, rings[s][i], rings[s][j], rings[s + 1][j], [norms[s][i], norms[s][j], norms[s + 1][j]]);
        this.tri(role, rings[s][i], rings[s + 1][j], rings[s + 1][i], [norms[s][i], norms[s + 1][j], norms[s + 1][i]]);
      }
    }
  }

  /** Flat polygon facing +z. */
  decal(role: SurfaceRole, outline: V2[], z = 0.012): void {
    const pts = ccw(outline);
    this.piece(role, () => {
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(...p)), [])) {
        this.tri(role, new THREE.Vector3(...pts[i], z), new THREE.Vector3(...pts[j], z), new THREE.Vector3(...pts[k], z));
      }
    });
  }

  /** Panel line: a polyline of ink just proud of the xy plane, facing +z. */
  seam(points: V2[], width = 0.03, z = 0.012, role: SurfaceRole = 'frame'): void {
    if (this.coarse && role === 'frame') return;
    for (let i = 0; i + 1 < points.length; i++) {
      const [x0, y0] = points[i];
      const [x1, y1] = points[i + 1];
      const l = Math.hypot(x1 - x0, y1 - y0) || 1;
      const ux = ((x1 - x0) / l) * width * 0.5;
      const uy = ((y1 - y0) / l) * width * 0.5;
      this.decal(role, [
        [x0 - ux - uy, y0 - uy + ux], [x0 - ux + uy, y0 - uy - ux],
        [x1 + ux + uy, y1 + uy - ux], [x1 + ux - uy, y1 + uy + ux],
      ], z);
    }
  }

  /** A row of slanted ink strokes, the comic's shorthand for worn metal. */
  ticks(x: number, y: number, count: number, len = 0.14, gap = 0.07, slant = 0.04, width = 0.022): void {
    for (let i = 0; i < count; i++) {
      const l = len * (1 - 0.35 * ((i * 7) % 3) / 2);
      this.seam([[x + i * gap, y], [x + i * gap + slant, y + l]], width);
    }
  }

  bolt(x: number, y: number, r = 0.045, role: SurfaceRole = 'frame'): void {
    this.at([x, y, 0], [Math.PI / 2, 0, 0], () => this.lathe(role, [[r, 0], [r, 0.02], [r * 0.7, 0.035]], 6));
  }

  /** Recessed-looking grille facing +z: raised surround, black well, angled slats. */
  vent(w: number, h: number, slats: number, surround: SurfaceRole = 'armourDark', slat: SurfaceRole = 'armourDark'): void {
    const cut = Math.min(w, h) * 0.18;
    this.frame(surround, rect(w, h, cut), rect(w * 0.8, h * 0.74, cut * 0.6), -0.02, 0.09, 0.025);
    this.decal('frame', rect(w * 0.82, h * 0.76), 0.006);
    for (let i = 0; i < slats; i++) {
      const y = -h * 0.37 + (h * 0.74 * (i + 0.5)) / slats;
      this.box(slat, w * 0.8, (h * 0.42) / slats, 0.035, [0, y, 0.04], [-0.5, 0, 0], 0.008);
    }
  }

  /** What is left where something was torn off, facing +y: a black hole in a crown of bent metal, with loose wires hanging out. */
  torn(r: number, reach = r * 0.8, wires = 3): void {
    this.lathe('frame', [[r * 0.96, -0.1], [r * 0.9, 0.05], [r * 0.5, 0.07], [0, -0.02]], 10);
    for (let i = 0; i < 9; i++) {
      const t = (i / 9) * Math.PI * 2 + 0.3, long = reach * (0.35 + 0.65 * (((i * 5) % 9) / 8)), w = r * 0.4;
      this.at([Math.sin(t) * r * 0.86, -0.04, Math.cos(t) * r * 0.86], [0, t, 0], () => this.at([0, 0, 0], [0.45 - 0.35 * (i % 3), 0, 0], () => {
        this.prism(i % 3 ? 'armour' : 'armourDark', [[-w, 0], [w, 0], [w * (i % 2 ? 0.5 : -0.3), long]], -0.035, 0.035, 0);
      }));
    }
    for (let i = 0; i < wires; i++) {
      const t = i * 2.3 + 0.8, x = Math.sin(t) * r, z = Math.cos(t) * r;
      this.hose('frame', [[x * 0.3, 0, z * 0.3], [x * 0.6, reach * 0.9, z * 0.6], [x * 1.25, reach * (0.75 - i * 0.2), z * 1.25]], 0.045, 6, 5);
      this.at([x * 1.25, reach * (0.75 - i * 0.2), z * 1.25], [0, 0, 0], () => this.ball('glow', 0.07, 5));
    }
  }

  /** Magenta collar about the local y axis: marks a weak point. */
  mark(r: number, y: number): void {
    this.lathe('signal', [[r, y], [r, y + r * 0.22], [r * 0.86, y + r * 0.34], [r * 0.64, y + r * 0.34], [r * 0.58, y + r * 0.1]], 10);
  }

  /** Wheel-like joint about the x axis, centred on pos. */
  joint(pos: V3, r: number, width: number): void {
    this.acrossX(pos, () => {
      const h = width / 2;
      this.cyl('frame', r * 0.82, -h * 0.9, h * 0.9, 14, 0.02);
      for (const s of [1, -1]) {
        this.at([0, 0, 0], s > 0 ? [0, 0, 0] : [Math.PI, 0, 0], () => {
          this.lathe('armourDark', [[r, h * 0.62], [r, h * 0.9], [r * 0.88, h], [r * 0.62, h], [r * 0.56, h * 0.92]], 14);
          this.lathe('frame', [[r * 0.56, h * 0.9], [r * 0.5, h * 0.94], [r * 0.3, h * 0.94]], 12);
          this.lathe('armourDark', [[r * 0.3, h * 0.9], [r * 0.3, h * 1.06], [r * 0.2, h * 1.12]], 8);
        });
      }
    });
  }
}
