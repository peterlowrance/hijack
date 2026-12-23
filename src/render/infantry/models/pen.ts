import * as THREE from 'three';
import type { PoseSet } from '../poses';

export type P2 = readonly [number, number];

/** A cross-section at height y: a w by d rectangle with its corners cut by c. */
export interface Slice { y: number; w: number; d: number; c?: number; x?: number; z?: number }
/** A round cross-section at height y. */
export interface Ring { y: number; r: number; rz?: number; x?: number; z?: number }
export type Caps = 'both' | 'top' | 'bottom' | 'none';

/** Paint value of a visor: black, and lit while its owner takes aim. */
export const VISOR = 2;
/** Paint value of the gear that tells a rare soldier from a rifleman: hazard yellow at any distance, when all else has run together into one red. */
export const GEAR = 3;

const v = () => new THREE.Vector3();

/**
 * Draws one figure in the stance the poses were baked for. Every shape hangs on
 * one bone, and shapes are placed relative to that bone's joint.
 */
export class Pen {
  private position: number[] = [];
  private normal: number[] = [];
  private rig: number[] = [];
  private part: number[] = [];
  private m = new THREE.Matrix4();
  private bone = 0;
  private share = 0;
  private paint = 0;
  private id = 0;
  private cloth: ((y: number) => number) | null = null;

  constructor(private set: PoseSet, private pitchShare: (bone: string) => number = () => 0) {}

  /** Draw on one bone. */
  on(bone: string, draw: () => void, mirror = false): void {
    const index = this.set.bones.indexOf(bone);
    if (index < 0) throw new Error(`no bone ${bone}`);
    this.bone = index;
    this.share = this.pitchShare(bone);
    this.m.makeTranslation(...this.set.joints[bone]);
    if (mirror) this.m.multiply(new THREE.Matrix4().makeScale(-1, 1, 1));
    draw();
  }

  /** Draw on a left bone and, mirrored, on its right twin. Outwards is +X in both. */
  pair(bone: string, draw: () => void): void {
    this.on(`${bone}L`, draw);
    this.on(`${bone}R`, draw, true);
  }

  /** Everything until the next call is one part: one paint value, outlined against its neighbours. */
  ink(paint: number, cloth: ((y: number) => number) | null = null): this {
    this.paint = paint;
    this.cloth = cloth;
    this.id++;
    return this;
  }

  at(x: number, y: number, z: number, rx: number, ry: number, rz: number, draw: () => void): void {
    const outer = this.m;
    this.m = outer.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z));
    draw();
    this.m = outer;
  }

  private tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, na?: THREE.Vector3, nb?: THREE.Vector3, nc?: THREE.Vector3): void {
    const flip = this.m.determinant() < 0;
    const points = (flip ? [a, c, b] : [a, b, c]).map((p) => p.clone().applyMatrix4(this.m));
    const face = v().crossVectors(v().subVectors(points[1], points[0]), v().subVectors(points[2], points[0]));
    if (face.lengthSq() < 1e-13) return;
    face.normalize();
    const turn = new THREE.Matrix3().getNormalMatrix(this.m);
    const normals = na ? (flip ? [na, nc!, nb!] : [na, nb!, nc!]).map((n) => n.clone().applyMatrix3(turn).normalize()) : [face, face, face];
    points.forEach((p, i) => {
      this.position.push(p.x, p.y, p.z);
      this.normal.push(normals[i].x, normals[i].y, normals[i].z);
      this.rig.push(this.bone, this.share, this.cloth ? this.cloth(p.y) : 0, this.paint);
      this.part.push(this.id);
    });
  }

  /** Skins matching outlines, listed from low y to high y. Outlines run counter-clockwise seen from +Y. */
  private skin(rings: THREE.Vector3[][], caps: Caps, smooth: boolean): void {
    const n = rings[0].length;
    const lean = (k: number, i: number) => {
      // Normal of a side wall, for round shapes.
      const lo = rings[Math.max(k - 1, 0)][i], hi = rings[Math.min(k + 1, rings.length - 1)][i];
      const before = rings[k][(i + n - 1) % n], after = rings[k][(i + 1) % n];
      const out = v().crossVectors(v().subVectors(after, before), v().subVectors(hi, lo));
      if (out.lengthSq() < 1e-14) out.crossVectors(v().subVectors(rings[k ? k - 1 : 1][(i + 1) % n], rings[k ? k - 1 : 1][(i + n - 1) % n]), v().subVectors(hi, lo));
      return out.normalize();
    };
    for (let k = 0; k < rings.length - 1; k++) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const a = rings[k][i], b = rings[k][j], c = rings[k + 1][j], d = rings[k + 1][i];
        if (smooth) {
          const na = lean(k, i), nb = lean(k, j), nc = lean(k + 1, j), nd = lean(k + 1, i);
          this.tri(a, b, c, na, nb, nc);
          this.tri(a, c, d, na, nc, nd);
        } else {
          this.tri(a, b, c);
          this.tri(a, c, d);
        }
      }
    }
    const lid = (ring: THREE.Vector3[], up: boolean) => {
      for (let i = 1; i < n - 1; i++) up ? this.tri(ring[0], ring[i], ring[i + 1]) : this.tri(ring[0], ring[i + 1], ring[i]);
    };
    if (caps === 'both' || caps === 'bottom') lid(rings[0], false);
    if (caps === 'both' || caps === 'top') lid(rings[rings.length - 1], true);
  }

  /** Angular body through rectangular slices. */
  hull(slices: Slice[], caps: Caps = 'both'): void {
    const list = [...slices].sort((a, b) => a.y - b.y);
    const cut = list.some((s) => s.c);
    this.skin(list.map(({ y, w, d, c = 0, x = 0, z = 0 }) => {
      const a = w / 2, b = d / 2, e = Math.min(c, a, b);
      const corners: P2[] = cut
        ? [[a, -b + e], [a - e, -b], [-a + e, -b], [-a, -b + e], [-a, b - e], [-a + e, b], [a - e, b], [a, b - e]]
        : [[a, -b], [-a, -b], [-a, b], [a, b]];
      return corners.map(([px, pz]) => new THREE.Vector3(x + px, y, z + pz));
    }), caps, false);
  }

  /** Round body with soft shading. */
  round(rings: Ring[], n = 8, caps: Caps = 'both'): void {
    const list = [...rings].sort((a, b) => a.y - b.y);
    this.skin(list.map(({ y, r, rz = r, x = 0, z = 0 }) =>
      Array.from({ length: n }, (_, i) => {
        const a = -((i + 0.5) / n) * Math.PI * 2;
        return new THREE.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * rz);
      })), caps, true);
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number): void {
    this.hull([{ y: y - h / 2, w, d, x, z }, { y: y + h / 2, w, d, x, z }]);
  }

  /** A box along Z, from z0 to z1, with optional cut corners. */
  bar(z0: number, z1: number, w: number, h: number, y = 0, x = 0, c = 0): void {
    this.at(x, y, 0, Math.PI / 2, 0, 0, () => this.hull([{ y: z0, w, d: h, c }, { y: z1, w, d: h, c }]));
  }

  /** A pipe along Z through the given z-radius stops. */
  pipe(stops: P2[], y = 0, x = 0, n = 8, caps: Caps = 'both'): void {
    this.at(x, y, 0, Math.PI / 2, 0, 0, () => this.round(stops.map(([z, r]) => ({ y: z, r })), n, caps));
  }

  /** A flat outline in XY (counter-clockwise from the front), from z0 to z1, its front edge drawn in by `bevel`. */
  slab(outline: P2[], z0: number, z1: number, bevel = 0): void {
    const cx = outline.reduce((s, p) => s + p[0], 0) / outline.length, cy = outline.reduce((s, p) => s + p[1], 0) / outline.length;
    const ring = (z: number, inset: number) => outline.map(([x, y]) => {
      const l = Math.hypot(x - cx, y - cy) || 1;
      return new THREE.Vector3(x - ((x - cx) / l) * inset, y - ((y - cy) / l) * inset, z);
    });
    const rings = bevel ? [ring(z0, 0), ring(z1 - bevel * 0.7, 0), ring(z1, bevel)] : [ring(z0, 0), ring(z1, 0)];
    this.skin(rings, 'both', false);
  }

  get triangles(): number { return this.part.length / 3; }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('rig', new THREE.Float32BufferAttribute(this.rig, 4));
    g.setAttribute('inkPart', new THREE.Float32BufferAttribute(this.part, 1));
    return g;
  }
}
