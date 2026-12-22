import * as THREE from 'three';
import type { Atlas, Cell } from './atlas';
import type { Surface, V2, V3 } from './types';

/** Triangles for one surface. Every corner carries position, normal, uv and part number. */
export interface Bucket { p: number[]; n: number[]; uv: number[]; part: number[]; index: number[] }

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);

export function bucketGeometry(b: Bucket): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  g.setAttribute('inkPart', new THREE.Float32BufferAttribute(b.part, 1));
  g.setIndex(new THREE.Uint32BufferAttribute(b.index, 1));
  return g;
}

export interface BoxOptions {
  /** 45 degree cut along the edges. */
  bevel?: number;
  /** Leave out faces nobody can see. */
  skip?: string;
  cell?: Cell;
}

/**
 * Draws flat-shaded shapes into one bucket per surface. Each shape becomes its
 * own part, which is what puts an ink line between it and its neighbours.
 */
export class Pen {
  readonly buckets = new Map<Surface, Bucket>();
  private m = new THREE.Matrix4();
  private nm = new THREE.Matrix3();
  private flip = false;
  private bucket: Bucket;
  private flat: readonly [number, number];
  private part = 0;
  private held = 0;

  constructor(readonly atlas: Atlas) {
    this.ink('main');
  }

  /** Surface and paint value for what follows, -0.5 (dark) to 0.5 (light). */
  ink(surface: Surface, value = 0): this {
    if (!this.buckets.has(surface)) this.buckets.set(surface, { p: [], n: [], uv: [], part: [], index: [] });
    this.bucket = this.buckets.get(surface);
    this.flat = this.atlas.flat(value);
    return this;
  }

  /** Everything drawn inside shares one part, so no lines appear between coplanar pieces. */
  one(draw: () => void): void {
    if (this.held++ === 0) this.part++;
    draw();
    this.held--;
  }

  /** Same as `one`, with a number you choose: equal numbers merge even across calls. */
  as(part: number, draw: () => void): void {
    const before = this.part;
    this.part = part;
    this.held++;
    draw();
    this.held--;
    this.part = before;
  }

  under(local: THREE.Matrix4, draw: () => void): void {
    const m = this.m, nm = this.nm, flip = this.flip;
    this.m = m.clone().multiply(local);
    this.nm = new THREE.Matrix3().getNormalMatrix(this.m);
    this.flip = this.m.determinant() < 0;
    draw();
    this.m = m;
    this.nm = nm;
    this.flip = flip;
  }

  at(x: number, y: number, z: number, draw: () => void, ry = 0, rx = 0, rz = 0, scale = 1): void {
    this.under(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(scale, scale, scale)), draw);
  }

  mirrorX(draw: () => void): void {
    this.under(new THREE.Matrix4().makeScale(-1, 1, 1), draw);
  }

  private begin(): void {
    if (!this.held) this.part++;
  }

  private corner(a: V3, n: THREE.Vector3, u: number, v: number): number {
    const b = this.bucket;
    _v.set(a[0], a[1], a[2]).applyMatrix4(this.m);
    b.p.push(_v.x, _v.y, _v.z);
    b.n.push(n.x, n.y, n.z);
    b.uv.push(u, v);
    b.part.push(this.part);
    return b.part.length - 1;
  }

  private normal(a: V3, b: V3, c: V3): THREE.Vector3 {
    _e.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _f.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    return _n.crossVectors(_e, _f).applyMatrix3(this.nm).normalize();
  }

  /** Four corners, counter-clockwise from the front, starting bottom left if a cell is printed on it. */
  private face4(a: V3, b: V3, c: V3, d: V3, cell?: Cell): void {
    const n = this.normal(a, b, d);
    if (n.lengthSq() < 0.5) this.normal(b, c, d);
    const [fu, fv] = this.flat;
    const i = this.corner(a, n, cell ? cell[0] : fu, cell ? cell[1] : fv);
    this.corner(b, n, cell ? cell[2] : fu, cell ? cell[1] : fv);
    this.corner(c, n, cell ? cell[2] : fu, cell ? cell[3] : fv);
    this.corner(d, n, cell ? cell[0] : fu, cell ? cell[3] : fv);
    if (this.flip) this.bucket.index.push(i, i + 2, i + 1, i, i + 3, i + 2);
    else this.bucket.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  quad(a: V3, b: V3, c: V3, d: V3, cell?: Cell): void {
    this.begin();
    this.face4(a, b, c, d, cell);
  }

  /**
   * A quad cut into tiles of about `size` metres, each printing whatever cell `pick` returns, half of
   * them mirrored. Keeps paint sharp up close where one cell would be stretched. No lines between tiles.
   */
  tiled(a: V3, b: V3, c: V3, d: V3, size: number, pick: () => Cell, rnd: () => number): void {
    const span = (p: V3, q: V3) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    const nx = Math.max(1, Math.round(Math.max(span(a, b), span(d, c)) / size)), ny = Math.max(1, Math.round(Math.max(span(a, d), span(b, c)) / size));
    const at = (i: number, j: number): V3 => {
      const u = i / nx, v = j / ny, k = [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v];
      return [0, 1, 2].map((n) => a[n] * k[0] + b[n] * k[1] + c[n] * k[2] + d[n] * k[3]) as unknown as V3;
    };
    this.one(() => {
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const cell = pick();
        this.face4(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), rnd() < 0.5 ? cell : [cell[2], cell[1], cell[0], cell[3]]);
      }
    });
  }

  /** Flat convex polygon, counter-clockwise from the front. */
  fan(points: readonly V3[]): void {
    this.begin();
    this.fanFace(points);
  }

  private fanFace(points: readonly V3[]): void {
    if (points.length < 3) return;
    const n = this.normal(points[0], points[1], points[2]);
    const [u, v] = this.flat;
    const first = this.bucket.part.length;
    for (const p of points) this.corner(p, n, u, v);
    for (let i = 1; i + 1 < points.length; i++) {
      if (this.flip) this.bucket.index.push(first, first + i + 1, first + i);
      else this.bucket.index.push(first, first + i, first + i + 1);
    }
  }

  /** Any simple outline in the xy plane, facing +z at depth z. */
  shape(outline: readonly V2[], z = 0): void {
    this.begin();
    const pts = outline.map(([x, y]) => new THREE.Vector2(x, y));
    if (THREE.ShapeUtils.area(pts) < 0) pts.reverse();
    const n = this.normal([0, 0, 0], [1, 0, 0], [0, 1, 0]);
    const [u, v] = this.flat;
    const first = this.bucket.part.length;
    for (const p of pts) this.corner([p.x, p.y, z], n, u, v);
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(pts, [])) {
      if (this.flip) this.bucket.index.push(first + i, first + k, first + j);
      else this.bucket.index.push(first + i, first + j, first + k);
    }
  }

  /** An outline in xy pushed back from z1 to z0, with sides. */
  slab(outline: readonly V2[], z0: number, z1: number, back = false): void {
    this.one(() => {
      const pts = THREE.ShapeUtils.area(outline.map(([x, y]) => new THREE.Vector2(x, y))) < 0 ? [...outline].reverse() : outline;
      this.shape(pts, z1);
      for (let i = 0; i < pts.length; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
        this.face4([x0, y0, z0], [x1, y1, z0], [x1, y1, z1], [x0, y0, z1]);
      }
      if (back) this.at(0, 0, 0, () => this.shape(pts.map(([x, y]) => [-x, y] as V2), -z0), Math.PI);
    });
  }

  /** Box centred on x, z with its floor at y. `skip` lists faces to leave out: any of 'xXyYzZ' (capital is the positive side). */
  box(w: number, h: number, d: number, x = 0, y = 0, z = 0, o: BoxOptions = {}): void {
    this.begin();
    const b = Math.min(o.bevel ?? 0, w * 0.49, h * 0.49, d * 0.49), skip = o.skip ?? '', cell = o.cell;
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
    const on = (f: string) => !skip.includes(f);
    if (on('Z')) this.face4([x0 + b, y0 + b, z1], [x1 - b, y0 + b, z1], [x1 - b, y1 - b, z1], [x0 + b, y1 - b, z1], cell);
    if (on('z')) this.face4([x1 - b, y0 + b, z0], [x0 + b, y0 + b, z0], [x0 + b, y1 - b, z0], [x1 - b, y1 - b, z0], cell);
    if (on('X')) this.face4([x1, y0 + b, z1 - b], [x1, y0 + b, z0 + b], [x1, y1 - b, z0 + b], [x1, y1 - b, z1 - b], cell);
    if (on('x')) this.face4([x0, y0 + b, z0 + b], [x0, y0 + b, z1 - b], [x0, y1 - b, z1 - b], [x0, y1 - b, z0 + b], cell);
    if (on('Y')) this.face4([x0 + b, y1, z1 - b], [x1 - b, y1, z1 - b], [x1 - b, y1, z0 + b], [x0 + b, y1, z0 + b]);
    if (on('y')) this.face4([x0 + b, y0, z0 + b], [x1 - b, y0, z0 + b], [x1 - b, y0, z1 - b], [x0 + b, y0, z1 - b]);
    if (!b) return;
    // Edges, then the eight corner triangles.
    for (const s of [-1, 1]) {
      const X0 = s < 0 ? x0 : x1, Xi = X0 - s * b;
      for (const t of [-1, 1]) {
        const Z0 = t < 0 ? z0 : z1, Zi = Z0 - t * b, Y0 = t < 0 ? y0 : y1, Yi = Y0 - t * b;
        const upright: V3[] = [[Xi, y0 + b, Z0], [X0, y0 + b, Zi], [X0, y1 - b, Zi], [Xi, y1 - b, Z0]];
        this.fanFace(s * t > 0 ? upright : [...upright].reverse());
        const alongZ: V3[] = [[X0, Yi, z0 + b], [Xi, Y0, z0 + b], [Xi, Y0, z1 - b], [X0, Yi, z1 - b]];
        this.fanFace(s * t > 0 ? alongZ : [...alongZ].reverse());
        const Z2 = s < 0 ? z0 : z1, Z2i = Z2 - s * b;
        const alongX: V3[] = [[x0 + b, Yi, Z2], [x1 - b, Yi, Z2], [x1 - b, Y0, Z2i], [x0 + b, Y0, Z2i]];
        this.fanFace(s * t > 0 ? alongX : [...alongX].reverse());
        for (const r of [-1, 1]) {
          const Yc = r < 0 ? y0 : y1, Yci = Yc - r * b;
          const tri: V3[] = [[X0, Yci, Zi], [Xi, Yc, Zi], [Xi, Yci, Z0]];
          this.fanFace(s * t * r > 0 ? tri : [...tri].reverse());
        }
      }
    }
  }

  /** Square bar from a to b. Ends stay open unless capped. */
  bar(a: V3, b: V3, thick: number, deep = thick, caps = false): void {
    this.between(a, b, (l) => this.box(thick, l, deep, 0, 0, 0, { skip: caps ? '' : 'yY' }));
  }

  /** Local +y runs from a to b. */
  between(a: V3, b: V3, draw: (length: number) => void): void {
    const from = new THREE.Vector3(...a), dir = new THREE.Vector3(...b).sub(from), l = dir.length();
    dir.normalize();
    // Keep one side level instead of taking the shortest turn, so beams do not end up twisted.
    const side = Math.abs(dir.y) > 0.999 ? X.clone() : new THREE.Vector3().crossVectors(UP, dir).normalize();
    this.under(new THREE.Matrix4().makeBasis(side, dir, new THREE.Vector3().crossVectors(side, dir)).setPosition(from), () => draw(l));
  }

  /** Turned shape about y: [radius, height] pairs going up. Smooth around, hard along. */
  lathe(profile: readonly V2[], seg = 12, caps = true): void {
    this.begin();
    const [u, v] = this.flat;
    const ring = (r: number, y: number, i: number): V3 => {
      const t = (i / seg) * Math.PI * 2;
      return [Math.sin(t) * r, y, Math.cos(t) * r];
    };
    for (let k = 0; k + 1 < profile.length; k++) {
      const [r0, y0] = profile[k], [r1, y1] = profile[k + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1;
      const nr = (y1 - y0) / l, ny = -(r1 - r0) / l;
      const first = this.bucket.part.length;
      for (let i = 0; i <= seg; i++) {
        const t = (i / seg) * Math.PI * 2;
        _n.set(Math.sin(t) * nr, ny, Math.cos(t) * nr).applyMatrix3(this.nm).normalize();
        this.corner(ring(r0, y0, i), _n, u, v);
        this.corner(ring(r1, y1, i), _n, u, v);
        if (i === seg) break;
        const a = first + i * 2;
        if (this.flip) this.bucket.index.push(a, a + 3, a + 2, a, a + 1, a + 3);
        else this.bucket.index.push(a, a + 2, a + 3, a, a + 3, a + 1);
      }
    }
    if (!caps) return;
    const [r0, y0] = profile[0], [r1, y1] = profile[profile.length - 1];
    const around = (r: number, y: number) => Array.from({ length: seg }, (_, i) => ring(r, y, i));
    if (r0 > 1e-3) this.fanFace(around(r0, y0).reverse());
    if (r1 > 1e-3) this.fanFace(around(r1, y1));
  }

  cyl(r: number, h: number, x = 0, y = 0, z = 0, seg = 12, top = r): void {
    this.at(x, y, z, () => this.lathe([[r, 0], [top, h]], seg));
  }

  /** Round line through points, straight between them. */
  tube(points: readonly V3[], r: number, seg = 5): void {
    this.one(() => {
      for (let i = 0; i + 1 < points.length; i++) this.between(points[i], points[i + 1], (l) => this.lathe([[r, 0], [r, l]], seg, false));
    });
  }

  /** Copies finished triangles in, moved by a matrix. */
  stamp(from: Pen, matrix: THREE.Matrix4, surfaces?: readonly Surface[]): void {
    const nm = new THREE.Matrix3().getNormalMatrix(matrix), offset = this.part + 1;
    let top = 0;
    for (const [surface, b] of from.buckets) {
      if (surfaces && !surfaces.includes(surface)) continue;
      this.ink(surface);
      const to = this.bucket, first = to.part.length;
      for (let i = 0; i < b.part.length; i++) {
        _v.fromArray(b.p, i * 3).applyMatrix4(matrix);
        _n.fromArray(b.n, i * 3).applyMatrix3(nm).normalize();
        to.p.push(_v.x, _v.y, _v.z);
        to.n.push(_n.x, _n.y, _n.z);
        to.part.push(b.part[i] + offset);
        top = Math.max(top, b.part[i]);
      }
      for (const u of b.uv) to.uv.push(u);
      for (const i of b.index) to.index.push(i + first);
    }
    this.part = offset + top;
  }
}
