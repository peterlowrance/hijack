import * as THREE from 'three';
import type { SurfaceRole } from '../ink';
import { blueprintFor, titanMaterials, TITAN_RECIPES, type TitanBlueprint } from '../titan';
import type { ArmPlacement, CockpitId } from './cockpit-styles';
import { Rig, Sketch, Spring, UNITS_PER_METRE } from './rig';

/** Copies `top` and everything below it out of a titan's shared geometry, in `top`'s own space. */
function cut(bp: TitanBlueprint, top: string, spin: string | null): Map<SurfaceRole, THREE.BufferGeometry> {
  const place = new Map<string, THREE.Matrix4>([[top, new THREE.Matrix4()]]);
  const e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  const spins = new Set<string>();
  for (const n of bp.nodes) { // parents come before children
    const parent = n.parent && place.get(n.parent);
    if (!parent || n.name === top) continue;
    const local = new THREE.Matrix4().compose(new THREE.Vector3(...n.pos), new THREE.Quaternion().setFromEuler(e.set(...n.rot)), one);
    place.set(n.name, parent.clone().multiply(local));
    if (n.name === spin || spins.has(n.parent)) spins.add(n.name);
  }
  const out = new Map<SurfaceRole, THREE.BufferGeometry>(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const [role, g] of bp.geometry) {
    const p: number[] = [], n: number[] = [], part: number[] = [], bone: number[] = [];
    for (const [name, m] of place) {
      const range = bp.ranges.get(role)?.get(name);
      if (!range) continue;
      nm.getNormalMatrix(m);
      for (let i = range.start; i < range.start + range.count; i++) {
        v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m);
        p.push(v.x, v.y, v.z);
        v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize();
        n.push(v.x, v.y, v.z);
        part.push(g.attributes.inkPart.getX(i));
        bone.push(spins.has(name) ? 1 : 0, 0, 0, 0);
      }
    }
    if (!p.length) continue;
    const weight = new Uint8Array(bone.length);
    for (let i = 0; i < weight.length; i += 4) weight[i] = 1;
    out.set(role, new THREE.BufferGeometry()
      .setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
      .setAttribute('normal', new THREE.Float32BufferAttribute(n, 3))
      .setAttribute('inkPart', new THREE.Float32BufferAttribute(part, 1))
      .setAttribute('skinIndex', new THREE.Uint8BufferAttribute(bone, 4))
      .setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4)));
  }
  return out;
}

/** The Tesla walker has no arms, so its seat looks out over two discharge prongs. */
function drawProng(s: Sketch): void {
  s.bone('prong', null);
  s.on('prong', (p) => {
    p.lathe('frame', [[1.4, -14], [1.2, 0]], 12);
    for (let i = 0; i < 6; i++) p.lathe('armour', [[1.3, -13 + i * 2], [2.7 - i * 0.16, -12.6 + i * 2], [2.7 - i * 0.16, -12 + i * 2], [1.3, -11.6 + i * 2]], 14);
    p.lathe('glow', [[1.1, -0.4], [2.0, 0.4], [2.2, 1.4], [1.5, 2.6], [0, 3]], 14);
  });
}

/** One of the player's own titan's weapons, seen through the glass. */
export class TitanArm {
  readonly root = new THREE.Group();
  /** End of the barrel, in `root` space. */
  readonly muzzle = new THREE.Vector3(0, 0, -30);
  private readonly spin: THREE.Bone | null = null;
  private readonly owned: { dispose(): void }[] = [];
  private readonly kick = new Spring(16, 0.55);
  private rate = 0;
  private readonly home = new THREE.Vector3();
  private readonly tilt = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(id: CockpitId, side: 'L' | 'R', at: ArmPlacement) {
    const k = side === 'R' ? 1 : -1, scale = at.scale ?? 1;
    const recipe = TITAN_RECIPES[id], bp = blueprintFor(recipe);
    const arm = bp.arms.find((a) => a.side === side);
    const rack = bp.nodes.find((n) => n.name === `rack${side}`);
    const inner = new THREE.Group();
    this.root.add(inner);
    if (arm || rack) {
      const materials = titanMaterials(recipe, 'hero');
      const bones = [new THREE.Bone(), new THREE.Bone()];
      const skeleton = new THREE.Skeleton(bones, [new THREE.Matrix4(), new THREE.Matrix4()]);
      this.owned.push(skeleton);
      inner.add(...bones);
      const made = new Set<THREE.Material>();
      for (const [role, g] of cut(bp, rack ? rack.name : arm.fore, rack ? null : arm.spin)) {
        // A white-hot blade this close would be a shapeless glare, so it prints as steel
        const material = materials(role === 'glow' && arm?.kind === 'blade' ? 'armour' : role), mesh = new THREE.SkinnedMesh(g, material);
        made.add(material);
        mesh.frustumCulled = false;
        mesh.bind(skeleton, new THREE.Matrix4());
        inner.add(mesh);
        this.owned.push(g);
      }
      made.forEach((m) => this.owned.push(m));
      this.spin = bones[1];
      // A titan's arm hangs down -Y with its front at +Z; here it reaches down -Z.
      inner.rotation.set(rack ? 0 : -Math.PI / 2, Math.PI, 0, 'YXZ');
      inner.scale.setScalar(UNITS_PER_METRE * scale);
      const socket = bp.sockets.find((s) => s.name === `muzzle${side}`);
      if (rack) this.muzzle.set(0, 0, -9);
      else if (socket) this.muzzle.set(...socket.pos).applyEuler(inner.rotation).multiplyScalar(UNITS_PER_METRE * scale);
    } else {
      const sketch = new Sketch();
      drawProng(sketch);
      const rig = new Rig(sketch, { all: { ramp: 'hero' }, glow: { color: 0xffe21f, core: 0.8 } });
      rig.root.rotation.x = -Math.PI / 2;
      inner.add(rig.root);
      this.owned.push(rig);
      this.muzzle.set(0, 0, -2);
    }
    this.home.set(k * at.at[0], at.at[1], at.at[2]);
    this.tilt.set(at.up ?? 0, k * at.inward, 0);
    this.root.position.copy(this.home);
    this.root.rotation.copy(this.tilt);
  }

  fire(): void {
    this.kick.v += 70;
    this.rate = 1;
  }

  /** `lagX` and `lagY` drag the arm behind the view, more than the frame does. */
  update(dt: number, lagX: number, lagY: number): void {
    const back = this.kick.step(0, dt);
    this.root.rotation.set(this.tilt.x + lagY + back * 0.006, this.tilt.y + lagX, 0);
    this.root.position.copy(this.home);
    this.root.position.z += back;
    this.rate *= Math.exp(-dt * 1.6);
    if (this.spin) this.spin.rotation.y += this.rate * dt * 22;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.owned.forEach((o) => o.dispose());
  }
}
