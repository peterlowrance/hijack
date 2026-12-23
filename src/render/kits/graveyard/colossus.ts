import * as THREE from 'three';
import type { KitAssets } from '../arena';
import { Pen, bucketGeometry } from '../pen';
import type { V3 } from '../types';
import { shaft } from './giants';

/** Metres from the middle of the arena in the biome's first, second and third fight. */
export const COLOSSUS_DISTANCE = [290, 210, 140] as const;

/** All leg: the belly hangs higher than anything on the edge of an arena, so its knees show from every spawn. */
const HIP = 50, THIGH = 24, SHIN = 41, WIDE = 10, LONG = 19;
/** Where a foot stands, as a share of its hip's distance from the middle: wide apart, or four legs look like one block. */
const SPLAY = [1.9, 1.75] as const;
/** Metres a foot moves back while it stands, how high it is lifted, seconds for a whole stride, and the share of it spent in the air. */
const STRIDE = 22, LIFT = 8, PERIOD = 8.4, AIR = 0.25;
const SPEED = STRIDE / (PERIOD * (1 - AIR));
const PUFFS = 7, DECK = HIP + 6;
/** How much bigger it is than on the horizon once it walks right over you. */
export const NEAR = 1.25;

/** The walking fortress, with the boss's outline: a keep amidships, one great gun, funnels over the stern. Front is +z. */
function hull(p: Pen): void {
  p.ink('main', -0.22);
  p.box(WIDE * 1.9, 9, LONG * 2, 0, HIP - 3, 0, { bevel: 1.6 });
  p.box(WIDE * 1.2, 4, LONG * 1.3, 0, HIP - 6, 0, { bevel: 1.8 });
  p.ink('main', -0.3);
  p.box(WIDE * 1.6, 7, 5, 0, HIP - 4.5, LONG, { bevel: 1 });
  p.box(WIDE * 1.7, 10, 6, 0, HIP - 4, -LONG, { bevel: 1 });
  p.ink('main', -0.08);
  p.box(WIDE * 2.05, 1.3, LONG * 2.06, 0, DECK, 0, { bevel: 0.4 });
  for (const [w, h, d, z, y] of [[12, 9, 13, -1, 0], [10, 8, 10, -1.6, 9], [7.4, 6, 7.4, -2.2, 17], [4.6, 4, 4.6, -2.6, 23]]) { p.ink('main', y ? -0.16 : -0.24); p.box(w, h, d, 0, DECK + 1.3 + y, z, { bevel: 0.5, skip: 'y' }); }
  for (const [w, h, d, x, z] of [[5, 6, 8, -6, 7], [4, 4, 6, 6, 8], [5, 5, 7, 5, -10]]) { p.ink('main', -0.2); p.box(w, h, d, x, DECK + 1.3, z, { bevel: 0.4, skip: 'y' }); }
  p.ink('main', -0.28);
  p.box(8, 6, 6, 0, DECK + 12, 4.5, { bevel: 1.2 });
  p.tube([[0, DECK + 15, 6], [0, DECK + 22, 24]], 1.5, 8);
  p.tube([[0, DECK + 21, 21.6], [0, DECK + 22.6, 25.6]], 2, 8);
  for (const x of [-3, 3]) p.tube([[x, DECK + 3, LONG - 3], [x, DECK + 4.6, LONG + 11]], 0.7, 7);
  for (const [x, z, h] of STACKS) p.at(x, DECK + 1, z, () => p.lathe([[2, 0], [1.6, h - 2.4], [2.1, h - 2.2], [2.1, h]], 10));
  p.tube([[0, DECK + 28, -2.6], [0, DECK + 39, -2.6]], 0.28, 4); p.tube([[1.6, DECK + 28, -3], [1.6, DECK + 34, -3]], 0.2, 4);
  p.ink('main', -0.34);
  for (const s of [-1, 1]) for (const z of [-1, 1]) p.at(s * WIDE, HIP, z * LONG * HIPS, () => p.lathe([[3.6, -2.4], [4.4, -1.4], [4.4, 1.4], [3.6, 2.4]], 12), 0, 0, Math.PI / 2);
}
/** Hips along the hull, as a share of half its length. */
const HIPS = 0.74;
const STACKS = [[-3.4, -14, 19], [3.2, -14.6, 15], [0, -18, 16]] as const;
const thigh = (p: Pen): void => { shaft(p, [0, 2.4, 0], [0, -THIGH, 0], 6.4, 5.4, -0.18); };
/** The knee is a drum with a guard over it, so a bend in the leg reads as a joint from half a kilometre away. */
const shin = (p: Pen): void => {
  p.at(0, 0, 0, () => { p.ink('main', -0.06); p.lathe([[3.4, -4.2], [4.3, -3.4], [4.3, 3.4], [3.4, 4.2]], 12); }, 0, 0, Math.PI / 2);
  shaft(p, [0, -2, 0], [0, -SHIN * 0.4, 0], 6, 7.4, -0.2);
  shaft(p, [0, -SHIN * 0.4, 0], [0, -SHIN + 4, 0], 6.4, 3.6, -0.14);
};
const sole = (p: Pen): void => { shaft(p, [0, -SHIN + 5, 0], [0, -SHIN, 0], 4.4, 12, -0.26); };
const puff = (p: Pen): void => { p.ink('main', 0.05); p.one(() => p.lathe([[0.01, -1], [0.62, -0.78], [0.97, -0.2], [0.93, 0.32], [0.55, 0.84], [0.01, 1]], 9, false)); };

const hip = new THREE.Vector3(), foot = new THREE.Vector3(), knee = new THREE.Vector3(), way = new THREE.Vector3(), side = new THREE.Vector3(), back = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3();

/**
 * The boss of the biome, walking its slow circle round the arena long before you
 * meet it. One draw call. Purely for show, and the same for the same `seconds`.
 */
export class HorizonColossus {
  readonly group = new THREE.Group();
  /** Metres from the middle of the arena. Set it from COLOSSUS_DISTANCE, or let it creep closer. */
  distance: number;
  readonly mesh: THREE.BatchedMesh;
  private readonly legs: { hip: V3; phase: number; thigh: number; shin: number; sole: number }[];
  private readonly hull: number;
  private readonly puffs: number[];

  constructor(assets: KitAssets, distance: number = COLOSSUS_DISTANCE[0]) {
    this.distance = distance;
    const shapes = [hull, thigh, shin, sole, puff].map((draw) => {
      const pen = new Pen(assets.atlas);
      draw(pen);
      return bucketGeometry(pen.buckets.get('main')); // one ink: from here it is a cut-out, not a machine
    });
    const count = 1 + 12 + STACKS.length * PUFFS;
    this.mesh = new THREE.BatchedMesh(count, shapes.reduce((n, g) => n + g.attributes.position.count, 0), shapes.reduce((n, g) => n + g.index.count, 0), assets.materials.main);
    const [body, upper, lower, flat, smoke] = shapes.map((g) => { const id = this.mesh.addGeometry(g); g.dispose(); return id; });
    this.hull = this.mesh.addInstance(body);
    this.legs = [[1, 1, 0], [-1, -1, 0.25], [-1, 1, 0.5], [1, -1, 0.75]].map(([x, z, phase]) => ({ hip: [x * WIDE, HIP, z * LONG * HIPS], phase, thigh: this.mesh.addInstance(upper), shin: this.mesh.addInstance(lower), sole: this.mesh.addInstance(flat) }));
    this.puffs = Array.from({ length: STACKS.length * PUFFS }, () => this.mesh.addInstance(smoke));
    this.mesh.frustumCulled = false;
    this.mesh.name = 'horizon-colossus';
    this.group.add(this.mesh);
    this.update(0);
  }

  /** `seconds` since the arena began. It comes out in the north-east and crosses behind the exits. */
  update(seconds: number): void {
    const turn = 0.72 - (seconds * SPEED) / this.distance;
    // Bearing 0 is east; it falls as it walks south, so its front (+z) is simply turned by the same angle
    this.group.position.set(Math.cos(turn) * this.distance, 0, -Math.sin(turn) * this.distance);
    this.group.rotation.y = turn;
    this.group.scale.setScalar(1);
    const beat = seconds / PERIOD, sway = Math.sin(beat * Math.PI * 8) * 0.5;
    this.mesh.setMatrixAt(this.hull, m.makeRotationZ(Math.sin(beat * Math.PI * 4) * 0.018).setPosition(0, sway, 0));
    for (const l of this.legs) {
      const t = (((beat + l.phase) % 1) + 1) % 1, air = t < AIR, k = air ? t / AIR : (t - AIR) / (1 - AIR), ease = k * k * (3 - 2 * k);
      hip.set(l.hip[0], l.hip[1] + sway, l.hip[2]);
      foot.set(l.hip[0] * SPLAY[0], air ? Math.sin(Math.PI * k) * LIFT : 0, l.hip[2] * SPLAY[1] + (air ? ease - 0.5 : 0.5 - k) * STRIDE);
      this.leg(l);
    }
    this.smoke(seconds);
  }

  /** Leg number `leg` ends at the ankle: somebody else draws a better foot. */
  bare(leg: number): void {
    this.mesh.setVisibleAt(this.legs[leg].sole, false);
  }

  /** Takes it off its round and puts it somewhere for one picture, facing along `yaw`: its middle, how far it sinks, and where in the world each foot is. */
  stand(x: number, z: number, yaw: number, sway: number, feet: readonly THREE.Vector3[], seconds: number): void {
    const { group, legs } = this;
    group.position.set(x, 0, z);
    group.rotation.y = yaw;
    group.scale.setScalar(NEAR);
    group.updateMatrixWorld();
    this.mesh.setMatrixAt(this.hull, m.makeRotationZ(sway * 0.02).setPosition(0, sway, 0));
    for (let i = 0; i < legs.length; i++) {
      const l = legs[i];
      hip.set(l.hip[0], l.hip[1] + sway, l.hip[2]);
      group.worldToLocal(foot.copy(feet[i]));
      this.leg(l);
    }
    this.smoke(seconds);
  }

  /** Where its hull or the shin of leg number `part` is right now, for whoever hangs something on it. */
  where(part: 'hull' | number, o: THREE.Matrix4): THREE.Matrix4 {
    this.mesh.getMatrixAt(part === 'hull' ? this.hull : this.legs[part].shin, o);
    return o.premultiply(this.group.matrixWorld);
  }

  /** Bends a leg so that it reaches from `hip` to `foot`. */
  private leg(l: HorizonColossus['legs'][number]): void {
    way.subVectors(foot, hip);
    const far = Math.min(THIGH + SHIN - 0.1, way.length());
    way.normalize();
    // Front knees bend forwards and back knees backwards: it is seen from the side, where a knee bent outwards does not show
    side.set(Math.sign(l.hip[0]) * 0.35, 0.6, Math.sign(l.hip[2]));
    side.addScaledVector(way, -side.dot(way)).normalize();
    const along = (THIGH * THIGH - SHIN * SHIN + far * far) / (2 * far), high = Math.sqrt(Math.max(0, THIGH * THIGH - along * along));
    knee.copy(hip).addScaledVector(way, along).addScaledVector(side, high);
    this.bone(l.thigh, hip, knee);
    this.bone(l.shin, knee, foot);
    this.bone(l.sole, knee, foot);
  }

  private smoke(seconds: number): void {
    STACKS.forEach(([x, z, h], s) => {
      for (let i = 0; i < PUFFS; i++) {
        const age = (((seconds / 9 + i / PUFFS + s * 0.37) % 1) + 1) % 1, r = (1.7 + age * 8.5) * (0.75 + 0.5 * ((i * 0.618) % 1)) * Math.min(1, (1 - age) * 5);
        at.set(x + Math.sin(i * 2.4 + s) * age * 3, DECK + 1 + h + age * 24, z - age * age * 40 - age * 12);
        this.mesh.setMatrixAt(this.puffs[s * PUFFS + i], m.compose(at, q.setFromAxisAngle(way.set(0, 0, 1), i * 1.7 + age), back.setScalar(Math.max(0.01, r))));
      }
    });
  }

  /** Puts a bone's -y along a to b. */
  private bone(id: number, a: THREE.Vector3, b: THREE.Vector3): void {
    q.setFromUnitVectors(DOWN, way.subVectors(b, a).normalize());
    this.mesh.setMatrixAt(id, m.compose(a, q, one));
  }

  dispose(): void {
    this.group.removeFromParent();
    this.mesh.dispose();
  }
}
const DOWN = new THREE.Vector3(0, -1, 0);
