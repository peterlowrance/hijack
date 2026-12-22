import * as THREE from 'three';
import { inkMaterial, type InkMaterialOptions, type SurfaceRole } from '../ink';
import { Pen } from '../titan';

// Everything the player sees up close is modelled in decimetres, +Z forward and +X left,
// so the drawing pen's titan-sized bevels come out right on a gun.
export const UNITS_PER_METRE = 10;

export type V3 = [number, number, number];

export class HandPen extends Pen {
  /** A hull lying along z: [z, width, height] slices, front last. */
  hullZ(role: SurfaceRole, y: number, slices: [number, number, number][], bevel: number): void {
    this.at([0, y, 0], [Math.PI / 2, 0, 0], () => this.hull(role, slices.map(([z, w, h]) => ({ y: z, w, d: h })), bevel));
  }
}

export interface BoneDef { name: string; parent: string | null; pos: V3; rot?: V3 }

/** Collects bones and what is drawn on them. */
export class Sketch {
  readonly pen = new HandPen();
  readonly bones: BoneDef[] = [];

  bone(name: string, parent: string | null, pos: V3 = [0, 0, 0], rot?: V3): string {
    this.bones.push({ name, parent, pos, rot });
    return name;
  }

  on(bone: string, draw: (pen: HandPen) => void): void {
    this.pen.on(bone, false, () => draw(this.pen));
  }
}

const ROLES: readonly SurfaceRole[] = ['armour', 'armourDark', 'frame', 'glass', 'signal', 'glow'];

/** Moving hardware on one skeleton: one draw call per surface role, however many pieces it has. */
export class Rig {
  readonly root = new THREE.Group();
  readonly bones = new Map<string, THREE.Bone>();
  readonly materials = new Map<SurfaceRole, THREE.ShaderMaterial>();
  private readonly skeleton: THREE.Skeleton;
  private readonly geometries: THREE.BufferGeometry[] = [];
  triangles = 0;

  constructor(sketch: Sketch, look: Partial<Record<SurfaceRole, InkMaterialOptions>> & { all: InkMaterialOptions }) {
    const list = sketch.bones.map((def) => {
      const bone = new THREE.Bone();
      bone.name = def.name;
      bone.position.set(...def.pos);
      if (def.rot) bone.rotation.set(...def.rot);
      this.bones.set(def.name, bone);
      (def.parent ? this.bones.get(def.parent) : this.root).add(bone);
      return bone;
    });
    // Vertices are stored in bone space, so every bind matrix is the identity.
    this.skeleton = new THREE.Skeleton(list, list.map(() => new THREE.Matrix4()));
    for (const role of ROLES) {
      const p: number[] = [], n: number[] = [], bone: number[] = [], part: number[] = [];
      sketch.bones.forEach((def, index) => {
        const bucket = sketch.pen.nodes.get(def.name)?.get(role);
        if (!bucket) return;
        for (const v of bucket.p) p.push(v);
        for (const v of bucket.n) n.push(v);
        for (const id of bucket.k) {
          bone.push(index, 0, 0, 0);
          part.push(id);
        }
      });
      if (!p.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      g.setAttribute('inkPart', new THREE.Float32BufferAttribute(part, 1));
      g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(bone, 4));
      const weight = new Uint8Array(bone.length);
      for (let i = 0; i < weight.length; i += 4) weight[i] = 1;
      g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
      this.geometries.push(g);
      this.triangles += p.length / 9;
      const material = inkMaterial(role, { parts: true, moving: true, ...look.all, ...look[role] });
      this.materials.set(role, material);
      const mesh = new THREE.SkinnedMesh(g, material);
      mesh.name = role;
      mesh.frustumCulled = false; // always in front of the camera
      mesh.bind(this.skeleton, new THREE.Matrix4());
      this.root.add(mesh);
    }
  }

  bone(name: string): THREE.Bone {
    const b = this.bones.get(name);
    if (!b) throw new Error(`no bone "${name}"`);
    return b;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.skeleton.dispose();
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}

/** Polygon with rounded corners. Every corner gets the same number of points, so an inset copy can bound a frame. */
export function roundedPoly(corners: readonly [number, number][], r: number, n = 4): [number, number][] {
  const out: [number, number][] = [], c = corners.length;
  corners.forEach(([x, y], i) => {
    const [px, py] = corners[(i + c - 1) % c], [qx, qy] = corners[(i + 1) % c];
    const lp = Math.hypot(px - x, py - y), lq = Math.hypot(qx - x, qy - y);
    const rp = Math.min(r, lp * 0.48) / lp, rq = Math.min(r, lq * 0.48) / lq;
    const ax = x + (px - x) * rp, ay = y + (py - y) * rp, bx = x + (qx - x) * rq, by = y + (qy - y) * rq;
    for (let k = 0; k <= n; k++) {
      const t = k / n, u = 1 - t; // quadratic curve through the corner
      out.push([u * u * ax + 2 * u * t * x + t * t * bx, u * u * ay + 2 * u * t * y + t * t * by]);
    }
  });
  return out;
}

/** Spring for sway and recoil. Exact for any time step, so a slow frame cannot blow it up. */
export class Spring {
  x = 0;
  v = 0;
  constructor(readonly frequency: number, readonly damping: number) {}
  step(target: number, dt: number): number {
    const w = this.frequency, z = this.damping, d = this.x - target;
    const wd = w * Math.sqrt(Math.max(1e-6, 1 - z * z));
    const decay = Math.exp(-z * w * dt), c = Math.cos(wd * dt), s = Math.sin(wd * dt);
    const k = (this.v + z * w * d) / wd;
    this.x = target + decay * (d * c + k * s);
    this.v = decay * (this.v * c - (z * w * k + wd * d) * s);
    return this.x;
  }
}
