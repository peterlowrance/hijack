import * as THREE from 'three';
import { inkMaterial, setInkColor, type SurfaceRole } from '../ink';
import { blueprintFor, titanMaterials, TITAN_RECIPES, type TitanBlueprint } from '../titan';
import { COCKPITS, type ArmPlacement, type CockpitId } from './cockpit-styles';
import { BLAZE, Tint, type Edge } from './dress';
import { Rig, Sketch, Spring, UNITS_PER_METRE } from './rig';
import type { Worn } from './worn';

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

const _p = new THREE.Vector3(), _q = new THREE.Quaternion();

/**
 * Missile racks hang over the corners of the window with their mouths out of sight, so what leaves them is
 * shown at the edge of the glass instead: this share of the way from the middle to the frame, and this far out.
 */
const RACK_MOUTH = { across: 0.68, up: 0.5, out: 50 };
/** Where the elbow goes to hold a shield up in front, and how much of a second it takes to get there. */
const GUARD = { x: 1, y: -31, z: -27, seconds: 0.07 };

/** Seconds, then the elbow and the blade's pitch, yaw and roll. A cut lands at once, so it starts at once. */
type Key = readonly [number, number, number, number, number, number, number];
interface Cut {
  keys: readonly Key[];
  /** Seconds it stays where it ended, and when it is back at rest. */
  hold: number;
  home: number;
}
/** Down across the glass from the right. It waits low on the left for a second cut, which comes back up. */
const CUTS: readonly Cut[] = [
  { keys: [[0, 17, -12, -18, 0.95, -0.3, -0.75], [0.05, 16, -12, -18, 0.75, 0.05, -0.8], [0.13, 14, -13, -18, 0.2, 0.85, -0.95], [0.2, 11, -14, -18, -0.1, 1.3, -1.0], [0.3, 11, -19, -19, -0.25, 1.4, -0.8]], hold: 0.8, home: 1.15 },
  { keys: [[0, 11, -16, -18, -0.1, 1.4, -0.9], [0.05, 12, -14, -18, 0.12, 1.0, -0.9], [0.13, 15, -12, -18, 0.55, 0.3, -0.75], [0.2, 18, -12, -18, 0.85, -0.25, -0.6], [0.3, 21, -14, -20, 0.95, -0.4, -0.5]], hold: 0.3, home: 0.62 },
];
const SWING = 0.2;
/** The trail is three strokes of a dry brush: outer and inner reach along the blade, and how many seconds each hangs behind. */
const STROKES = [[49, 37, 0.13], [35, 30, 0.1], [28.5, 26, 0.07]] as const;
const SMEAR = 0.13, STEPS = 16;

/** Decimetres of each weapon that upgrades grow on, from the muzzle back, and half its thickness. A rack is all of it. */
const BARREL: Record<CockpitId, readonly [number, number]> = {
  minigun: [15, 5], railgun: [26, 4.2], furnace: [12, 4.2], artillery: [26, 6], duelist: [34, 3.4], bulwark: [16, 4.4], tesla: [12, 2.8], bomber: [15, 5.5],
};
/** Where the end of the blade is. */
const POINT = -48;
/** Steel in the air. */
const STEEL = 0xfff2dc;

/** One of the player's own titan's weapons, seen through the glass. */
export class TitanArm {
  readonly root = new THREE.Group();
  /** Add this next to `root`: the blade's trail lives in the space around the arm. */
  readonly loose = new THREE.Group();
  /** End of the barrel, in `root` space. */
  readonly muzzle = new THREE.Vector3(0, 0, -30);
  private readonly spin: THREE.Bone | null = null;
  private readonly owned: { dispose(): void }[] = [];
  private readonly kick = new Spring(16, 0.55);
  private rate = 0;
  /** Only a blade has one: the trail it leaves in the air. */
  private readonly trail: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  /** What shows through its gaps. */
  private readonly tints: Tint[] = [];
  /** The part upgrades grow on, in `root` space. Null for a shield. */
  private readonly grip = new THREE.Vector3();
  private readonly tip = new THREE.Vector3();
  private readonly edge: Edge | null = null;
  private guard = 0;
  private guardFor = 0;
  private cut = 1;
  private sinceCut = 99;
  private readonly at = new THREE.Vector3();
  private readonly turn = new THREE.Euler(0, 0, 0, 'YXZ');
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
      const made = new Set<THREE.ShaderMaterial>();
      for (const [role, g] of cut(bp, rack ? rack.name : arm.fore, rack ? null : arm.spin)) {
        // A white-hot blade this close would be a shapeless glare, so it prints as steel
        const material = materials(role === 'glow' && arm?.kind === 'blade' ? 'armour' : role) as THREE.ShaderMaterial, mesh = new THREE.SkinnedMesh(g, material);
        made.add(material);
        mesh.frustumCulled = false;
        mesh.bind(skeleton, new THREE.Matrix4());
        inner.add(mesh);
        this.owned.push(g);
      }
      made.forEach((m) => this.owned.push(m));
      for (const m of made) if (m.name === 'ink-frame') this.tints.push(new Tint(m));
      this.spin = bones[1];
      // A titan's arm hangs down -Y with its front at +Z; here it reaches down -Z.
      inner.rotation.set(rack ? 0 : -Math.PI / 2, Math.PI, 0, 'YXZ');
      inner.scale.setScalar(UNITS_PER_METRE * scale);
      const socket = bp.sockets.find((s) => s.name === `muzzle${side}`);
      if (socket && !rack) this.muzzle.set(...socket.pos).applyEuler(inner.rotation).multiplyScalar(UNITS_PER_METRE * scale);
    } else {
      const sketch = new Sketch();
      drawProng(sketch);
      const rig = new Rig(sketch, { all: { ramp: 'hero' }, glow: { color: 0xffe21f, core: 0.8 } });
      rig.root.rotation.x = -Math.PI / 2;
      inner.add(rig.root);
      this.owned.push(rig);
      this.tints.push(new Tint(rig.materials.get('frame')));
      this.muzzle.set(0, 0, -2);
    }
    if (arm?.kind === 'blade' && !rack) {
      const index: number[] = [];
      STROKES.forEach((_, s) => {
        const o = s * (STEPS + 1) * 2;
        for (let i = 0; i < STEPS; i++) index.push(o + i * 2, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 3, o + i * 2 + 2);
      });
      const n = (STEPS + 1) * 6 * STROKES.length, normal = new Float32Array(n);
      for (let i = 2; i < n; i += 3) normal[i] = 1;
      const g = new THREE.BufferGeometry().setIndex(index)
        .setAttribute('position', new THREE.BufferAttribute(new Float32Array(n), 3).setUsage(THREE.DynamicDrawUsage))
        .setAttribute('normal', new THREE.BufferAttribute(normal, 3));
      this.trail = new THREE.Mesh(g, inkMaterial('glow', { color: STEEL, core: 1, side: THREE.DoubleSide }));
      this.trail.frustumCulled = this.trail.visible = false;
      this.owned.push(g, this.trail.material);
      this.loose.add(this.trail);
    }
    if (id !== 'bulwark' || side === 'R') {
      const [back, thick] = BARREL[id];
      if (rack) { this.tip.set(0, -thick, -back / 2); this.grip.set(0, -thick, back / 2); }
      else { this.tip.copy(this.muzzle); if (this.trail) this.tip.set(0, 0, POINT); this.grip.copy(this.tip).z += back; }
      this.edge = { from: new THREE.Vector3(), to: new THREE.Vector3(), thick: thick * scale, hangs: !!rack };
    }
    this.home.set(k * at.at[0], at.at[1], at.at[2]);
    this.tilt.set(at.up ?? 0, k * at.inward, 0);
    this.root.position.copy(this.home);
    this.root.rotation.copy(this.tilt);
    if (rack) {
      const { window: w } = COCKPITS[id], z = RACK_MOUTH.out, y = w.y1 * RACK_MOUTH.up;
      const half = w.bottom + ((w.top - w.bottom) * (y - w.y0)) / (w.y1 - w.y0);
      this.muzzle.set((k * half * RACK_MOUTH.across * z) / 9, (y * z) / 9, -z).sub(this.home).applyQuaternion(_q.copy(this.root.quaternion).invert());
    }
  }

  /** True for a weapon that cuts instead of shooting: no muzzle flash. */
  get blade(): boolean {
    return this.trail !== null;
  }

  /** What your upgrades for titan weapons do to it. */
  wear(first: Worn | undefined): void {
    for (const t of this.tints) t.set(first);
    if (this.trail) setInkColor(this.trail.material, first ? BLAZE[first.element] : STEEL);
  }

  /** Where upgrades grow, moved by `offset` into view space, or null. */
  barrel(offset: THREE.Vector3): Edge | null {
    const { root, edge } = this;
    if (!edge) return null;
    root.updateMatrix();
    edge.from.copy(this.grip).applyMatrix4(root.matrix).add(offset);
    edge.to.copy(this.tip).applyMatrix4(root.matrix).add(offset);
    return edge;
  }

  fire(): void {
    if (this.trail) {
      this.cut = this.cut === 0 && this.sinceCut < CUTS[0].hold + 0.05 ? 1 : 0;
      this.sinceCut = 0;
      return;
    }
    this.kick.v += 70;
    this.rate = 1;
  }

  /** The barrels turn at full speed without a shot. Call it every frame for as long as they should. */
  whirl(): void {
    this.rate = 1;
  }

  /** Brings a shield up in front of the window for this many seconds. */
  raise(seconds: number): void {
    this.guardFor = seconds;
  }

  /** `lagX` and `lagY` drag the arm behind the view, more than the frame does. */
  update(dt: number, lagX: number, lagY: number): void {
    if (this.trail) return this.swing(dt, lagX, lagY);
    const back = this.kick.step(0, dt);
    this.root.rotation.set(this.tilt.x + lagY + back * 0.006, this.tilt.y + lagX, 0);
    this.root.position.copy(this.home);
    this.root.position.z += back;
    if (this.guardFor > 0 || this.guard > 0.01) {
      this.guardFor -= dt;
      const { root } = this, up = this.guardFor > 0;
      this.guard += ((up ? 1 : 0) - this.guard) * (1 - Math.exp(-dt / (up ? GUARD.seconds : GUARD.seconds * 2.5)));
      const g = this.guard, side = Math.sign(this.home.x);
      root.position.lerp(_p.set(GUARD.x * side, GUARD.y, GUARD.z), g);
      root.rotation.x += (Math.PI / 2 - root.rotation.x) * g;
      root.rotation.y += ((side * Math.PI) / 2 - root.rotation.y) * g;
    }
    this.rate *= Math.exp(-dt * 1.6);
    if (this.spin) this.spin.rotation.y += this.rate * dt * 22;
  }

  private swing(dt: number, lagX: number, lagY: number): void {
    const t = this.sinceCut, { root, trail } = this, { hold, home } = CUTS[this.cut];
    this.sinceCut += dt;
    if (t >= home) {
      root.position.copy(this.home);
      root.rotation.copy(this.tilt);
    } else {
      this.pose(t);
      root.position.copy(this.at);
      root.rotation.copy(this.turn);
      if (t > hold) {
        const u = (t - hold) / (home - hold), e = u * u * (3 - 2 * u), { rotation: r } = root;
        root.position.lerp(this.home, e);
        root.position.y -= 14 * Math.sin(Math.PI * e); // comes back under the window, out of the way
        r.set(r.x + (this.tilt.x - r.x) * e, r.y + (this.tilt.y - r.y) * e, r.z * (1 - e));
      }
    }
    root.rotation.x += lagY;
    root.rotation.y += lagX;

    trail.visible = t > 0 && t < SWING + SMEAR;
    if (!trail.visible) return;
    const p = trail.geometry.attributes.position as THREE.BufferAttribute, head = Math.min(t, SWING);
    let v = 0;
    for (const [outer, inner, smear] of STROKES) {
      const tail = Math.min(head, Math.max(0, t - smear));
      for (let i = 0; i <= STEPS; i++) {
        const u = i / STEPS;
        this.pose(tail + (head - tail) * u);
        // A point at the tail, full width behind the blade
        for (let n = 0; n < 2; n++) {
          _p.set(0, 0, -outer + n * (outer - inner) * Math.sqrt(u)).applyEuler(this.turn).add(this.at);
          p.setXYZ(v++, _p.x, _p.y, _p.z);
        }
      }
    }
    p.needsUpdate = true;
  }

  /** Where the elbow is and how the blade is turned, `t` seconds into the cut, into `at` and `turn`. */
  private pose(t: number): void {
    const { keys } = CUTS[this.cut];
    let n = 1;
    while (n < keys.length - 1 && t > keys[n][0]) n++;
    const a = keys[n - 1], b = keys[n], u = THREE.MathUtils.clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
    this.at.set(a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u);
    this.turn.set(a[4] + (b[4] - a[4]) * u, a[5] + (b[5] - a[5]) * u, a[6] + (b[6] - a[6]) * u);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.loose.removeFromParent();
    this.owned.forEach((o) => o.dispose());
  }
}
