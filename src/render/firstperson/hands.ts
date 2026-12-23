import type { Element, Finisher } from '../../game/core/vocab';
import * as THREE from 'three';
import { inkMaterial, type InkRampColors } from '../ink';
import { COCKPITS } from './cockpit-styles';
import { BLAZE, lightStrip, Tint, type Edge } from './dress';
import { EjectView } from './eject';
import { MuzzleFlash } from './flash';
import { Rig, Sketch, Spring, UNITS_PER_METRE, type HandPen, type V3 } from './rig';
import { GUNS, track, type Grasp, type GunId, type GunMotion } from './weapons';
import { mirrorPoly, rect } from '../titan/pen';
import type { Worn } from './worn';

/** What the hands need to know each frame. Plain data; the simulation's own types stay outside. */
export interface HandsInput {
  /** Null for empty hands. Changing it plays the swap. */
  gun: GunId | null;
  /**
   * The last three are the eject: thrown up out of the cockpit, floating at the top, falling
   * hands first. They put the gun away; a shot, a reload, a bow draw or a swap brings it back.
   */
  move: 'stand' | 'sprint' | 'slide' | 'wallLeft' | 'wallRight' | 'air' | 'launch' | 'apex' | 'dive';
  /** Ground speed in m/s, for the bob. */
  speed: number;
  /** View angles in radians, as in three.js: +yaw turns left, +pitch looks up. */
  yaw: number;
  pitch: number;
  /** Progress 0..1 while it happens, else null. */
  reload: number | null;
  /** Bow draw 0..1. */
  charge: number;
  /** 0..1 throws the grapple; hold it at 1 while hooked. */
  grapple: number | null;
  /** Where the hook is, in the world camera's view space in metres, or null for no cable. */
  hook: THREE.Vector3 | null;
  /** 0..1 through a jab with the left hand, or through a glory kill. */
  punch: { at: number; move: Finisher | 'jab' } | null;
  /** 0..1 thrown off a titan: both arms windmill. */
  toss: number | null;
  /** 0..1 tears off what `carry` put in both hands, else null. */
  rip: number | null;
  /** What each hand has hold of in the world, in the world camera's view space in metres; null for a hand that is busy out of sight. `collar`: the right one has a person. */
  grips: { R: THREE.Vector3 | null; L: THREE.Vector3 | null; collar: boolean } | null;
}

type Side = 'R' | 'L';
/** Bend of each joint: four fingers from the index down, three joints each; then the thumb. */
interface Curl { fingers: number[][]; spread: number; thumb: [V3, number, number] }
const row = (a: number, b: number, c: number) => [a, b, c];
const CURLS: Record<Grasp['curl'] | 'float' | 'reach', Curl> = {
  grip: { fingers: [row(0.95, 1.35, 0.8), row(1.0, 1.4, 0.8), row(1.05, 1.4, 0.8), row(1.1, 1.4, 0.8)], spread: 0, thumb: [[-0.1, 0.75, 0.15], 0.35, 0.3] },
  trigger: { fingers: [row(0.7, 1.15, 0.7), row(1.0, 1.4, 0.8), row(1.05, 1.4, 0.8), row(1.1, 1.4, 0.8)], spread: 0.02, thumb: [[-0.05, 0.7, 0.1], 0.35, 0.25] },
  cradle: { fingers: [row(0.55, 0.75, 0.5), row(0.6, 0.8, 0.5), row(0.65, 0.85, 0.5), row(0.7, 0.85, 0.5)], spread: 0.06, thumb: [[-0.55, 0.5, 0], 0.2, 0.3] },
  pinch: { fingers: [row(0.75, 1.0, 0.45), row(0.85, 1.05, 0.5), row(1.0, 1.25, 0.7), row(1.15, 1.35, 0.8)], spread: 0.03, thumb: [[-0.1, 0.8, 0], 0.4, 0.25] },
  open: { fingers: [row(0.12, 0.3, 0.2), row(0.05, 0.25, 0.2), row(0.1, 0.28, 0.2), row(0.2, 0.35, 0.25)], spread: 0.2, thumb: [[-0.75, 0.35, 0], 0.15, 0.15] },
  float: { fingers: [row(0.3, 0.5, 0.35), row(0.45, 0.65, 0.4), row(0.6, 0.7, 0.45), row(0.65, 0.7, 0.45)], spread: 0.1, thumb: [[-0.35, 0.5, 0], 0.25, 0.25] },
  reach: { fingers: [row(-0.06, 0.12, 0.12), row(-0.16, 0.1, 0.1), row(-0.1, 0.14, 0.12), row(0.02, 0.2, 0.16)], spread: 0.14, thumb: [[-0.85, 0.15, 0], 0.1, 0.12] },
  fist: { fingers: [row(1.1, 1.5, 0.9), row(1.15, 1.5, 0.9), row(1.2, 1.5, 0.9), row(1.25, 1.5, 0.9)], spread: 0, thumb: [[0.05, 0.95, 0.2], 0.5, 0.5] },
};
const FINGERS = [
  { y: 0.36, z: 0.98, len: [0.46, 0.32, 0.27], w: 0.25 }, { y: 0.12, z: 1.03, len: [0.5, 0.35, 0.28], w: 0.26 },
  { y: -0.13, z: 1.0, len: [0.47, 0.33, 0.27], w: 0.25 }, { y: -0.36, z: 0.92, len: [0.38, 0.26, 0.24], w: 0.22 },
];

/** Chunky gloves read better than true-to-life ones. */
const GLOVE_SIZE = 1.25;
const HOOK_AT: V3 = [0, 0.98, -1.75];

/** A right glove pointing along +Z with the thumb up and the palm facing +X. The left one is mirrored. */
function drawArm(s: Sketch, side: Side): void {
  const k = side === 'R' ? 1 : -1, flip = side === 'L';
  const on = (bone: string, draw: (p: HandPen) => void) => s.pen.on(bone, flip, () => draw(s.pen));
  /** Faces the back of the hand: local x runs forward. */
  const onBack = (p: HandPen, x: number, y: number, z: number, draw: () => void) => p.at([x, y, z], [0, -Math.PI / 2, 0], draw);

  const hand = s.bone(`${side}hand`, null);
  on(hand, (p) => {
    p.hullZ('armourDark', 0, [[-0.12, 0.42, 0.62], [0.25, 0.46, 0.86], [0.95, 0.4, 1.0], [1.1, 0.28, 0.9]], 0.06);
    p.at([0.16, 0.26, 0.42], [0, 0.25, 0], () => p.hullZ('armourDark', 0, [[-0.3, 0.26, 0.4], [0.1, 0.34, 0.5], [0.4, 0.2, 0.3]], 0.07));
    // Plate over the back of the hand, with the knuckle bar in front of it
    onBack(p, -0.2, 0, 0.5, () => {
      p.prism('armour', [[-0.42, -0.3], [-0.42, 0.3], [0.1, 0.46], [0.34, 0.4], [0.34, -0.4], [0.1, -0.46]], -0.04, 0.13, 0.06);
      p.seam([[-0.3, 0.05], [0.0, 0.05], [0.14, -0.1], [0.24, -0.1]], 0.035, 0.145);
      p.bolt(-0.28, -0.18, 0.04);
    });
    p.at([-0.2, 0, 0.98], [0, 0, 0], () => p.hullZ('armour', 0, [[-0.1, 0.2, 0.96], [0.06, 0.26, 1.0], [0.16, 0.16, 0.94]], 0.05));
  });
  FINGERS.forEach((f, i) => {
    let parent = hand, at: V3 = [k * -0.02, f.y, f.z];
    f.len.forEach((len, j) => {
      const bone = s.bone(`${side}f${i}${j}`, parent, at), w = f.w * (1 - j * 0.09);
      on(bone, (p) => {
        p.at([0, 0, 0], [0, 0, 0], () => p.cyl('frame', w * 0.45, -w * 0.4, w * 0.4, 8, 0.02));
        p.hullZ('armourDark', 0, [[0.02, w * 0.85, w * 0.86], [len * 0.5, w, w * 0.96], [len + (j === 2 ? 0.05 : -0.02), w * (j === 2 ? 0.62 : 0.86), w * (j === 2 ? 0.66 : 0.88)]], 0.03);
        if (j < 2) onBack(p, -w * 0.46, 0, len * 0.52, () => p.prism('armour', mirrorPoly([[len * 0.24, w * 0.36], [len * 0.36, 0], [len * 0.24, -w * 0.36]]), -0.02, 0.07, 0.03));
      });
      parent = bone;
      at = [0, 0, len];
    });
  });
  let parent = hand, at: V3 = [k * 0.14, 0.36, 0.3];
  [0.5, 0.4, 0.3].forEach((len, j) => {
    const bone = s.bone(`${side}t${j}`, parent, at), w = 0.3 - j * 0.03;
    on(bone, (p) => {
      p.hullZ('armourDark', 0, [[-0.03, w * 0.86, w * 0.9], [len * 0.5, w, w], [len + (j === 2 ? 0.04 : -0.01), w * (j === 2 ? 0.6 : 0.86), w * (j === 2 ? 0.64 : 0.88)]], 0.04);
      if (j < 2) p.at([-0.05, w * 0.46, len * 0.5], [-Math.PI / 2, 0, 0], () => p.prism('armour', rect(w * 0.62, len * 0.6, 0.05), -0.03, 0.06, 0.025));
    });
    parent = bone;
    at = [0, 0, len];
  });

  // Forearm along -Z from the wrist: cloth sleeve, cuff, and one long plate over the top
  const fore = s.bone(`${side}fore`, null);
  on(fore, (p) => {
    p.at([0, 0, 0], [Math.PI / 2, 0, 0], () => {
      p.lathe('frame', [[0.44, -0.75], [0.4, -0.5], [0.43, -0.4], [0.38, -0.24], [0.4, -0.12], [0.32, 0.14]], 12);
      p.lathe('frame', [[0.72, -6.4], [0.72, -2.9], [0.46, -0.7]], 12);
    });
    p.hullZ('armourDark', 0, [[-1.2, 1.06, 1.12], [-0.72, 0.96, 1.02]], 0.07);
    p.at([0, 0.06, 0], [Math.PI / 2, 0, 0], () => p.hull('armour', [
      { y: -6.2, w: 1.7, d: 1.7, c: 0.5 }, { y: -3.4, w: 1.62, d: 1.6, c: 0.46 }, { y: -1.5, w: 1.22, d: 1.24, c: 0.34 }, { y: -1.12, w: 1.1, d: 1.14, c: 0.3 },
    ], 0.06));
    // Local +y runs back to the elbow. Long plate with a stepped outline, banded and bolted
    p.at([0, 0.76, -2.35], [-Math.PI / 2 + 0.09, 0, 0], () => {
      p.prism('armour', mirrorPoly([[0.44, 3.2], [0.44, 0.6], [0.32, 0.35], [0.28, -0.45], [0.12, -0.8]]), -0.06, 0.09, 0.05);
      p.prism('armourDark', rect(0.68, 0.2, 0.03, 0, -0.2), 0.04, 0.12, 0.02);
      for (const x of [-0.13, 0.13]) p.seam([[x, 0.02], [x, 0.42], [x * 1.7, 0.62], [x * 1.7, 2.9]], 0.035, 0.1);
      p.bolt(0, -0.5, 0.06);
      p.ticks(-0.12, 1.0, 3, 0.34, 0.1, 0.05, 0.035);
    });
    onBack(p, -0.72, 0, -2.6, () => {
      p.prism('armour', [[0.95, 0.2], [0.2, 0.38], [-2.2, 0.42], [-2.2, -0.42], [0.2, -0.38], [0.95, -0.2]], -0.12, 0.1, 0.05);
      p.seam([[0.8, 0.0], [0.1, 0.0], [-0.1, 0.16], [-1.6, 0.16]], 0.04, 0.115);
      p.ticks(-1.2, -0.28, 6, 0.26, 0.11, 0.07, 0.035);
      p.bolt(0.75, -0.12, 0.05);
    });
    if (side === 'L') {
      // Grapple launcher strapped to the left forearm
      p.sidePrism('armourDark', [[-4.4, 0.82], [-4.2, 1.2], [-2.5, 1.12], [-2.1, 0.95], [-2.1, 0.7]], -0.3, 0.3, 0.08);
      p.at([0, 0.98, 0], [Math.PI / 2, 0, 0], () => p.lathe('frame', [[0.15, -2.3], [0.15, -1.9], [0.11, -1.88]], 10));
      p.at([0, 1.12, -3.6], [0, 0, 0], () => p.acrossX([0, 0, 0], () => { p.cyl('armour', 0.28, -0.36, 0.36, 12, 0.05); p.cyl('frame', 0.13, -0.4, 0.4, 8, 0.03); }));
    }
  });
  if (side === 'L') {
    s.bone('hook', fore, HOOK_AT);
    s.on('hook', (p) => {
      p.at([0, 0, 0], [Math.PI / 2, 0, 0], () => p.lathe('armour', [[0.09, -0.3], [0.11, 0.05], [0.07, 0.25], [0, 0.5]], 8));
      for (let i = 0; i < 3; i++) p.at([0, 0, 0], [0, 0, i * 2.094], () => p.sidePrism('armourDark', [[0.2, 0.05], [0.0, 0.1], [-0.2, 0.26], [-0.12, 0.08]], -0.035, 0.035, 0.012));
    });
  }
}

const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

/** Turns finger and palm directions into a wrist rotation. */
function wristRotation(out: THREE.Quaternion, fingers: V3, palm: V3, side: Side): THREE.Quaternion {
  _z.set(...fingers).normalize();
  _x.set(...palm).multiplyScalar(side === 'R' ? 1 : -1);
  _x.addScaledVector(_z, -_x.dot(_z)).normalize();
  _y.crossVectors(_z, _x);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

/** One hand: remembers where it was, so a new job starts from there instead of jumping. */
class Arm {
  readonly pos = new THREE.Vector3();
  readonly quat = new THREE.Quaternion();
  private readonly fromPos = new THREE.Vector3();
  private readonly fromQuat = new THREE.Quaternion();
  private blend = 1;
  private job = '';
  private readonly bend = new Float32Array(17);

  private readonly fingers: THREE.Bone[];
  private readonly thumb: THREE.Bone[];

  constructor(private readonly rig: Rig, readonly side: Side) {
    this.fingers = Array.from({ length: 12 }, (_, i) => rig.bone(`${side}f${Math.floor(i / 3)}${i % 3}`));
    this.thumb = [0, 1, 2].map((j) => rig.bone(`${side}t${j}`));
  }

  /** The next job starts in place instead of easing over from wherever the hand was. */
  forget(): void {
    this.job = '';
  }

  /** Starts easing over from the current pose whenever `job` changes. */
  begin(job: string, dt: number, seconds: number): void {
    if (job !== this.job) {
      this.blend = this.job === '' ? 1 : 0;
      this.job = job;
      this.fromPos.copy(this.pos);
      this.fromQuat.copy(this.quat);
    }
    this.blend = Math.min(1, this.blend + dt / seconds);
  }

  /** `pos` and `quat` already hold the goal in view space. */
  finish(curl: Curl, elbow: V3, dt: number, flutter = 0, time = 0): void {
    const u = this.blend * this.blend * (3 - 2 * this.blend);
    if (u < 1) {
      this.pos.lerpVectors(this.fromPos, this.pos, u);
      this.quat.copy(_q.copy(this.fromQuat).slerp(this.quat, u));
    }
    const { rig, side } = this, k = side === 'R' ? 1 : -1;
    const hand = rig.bone(`${side}hand`), fore = rig.bone(`${side}fore`);
    hand.position.copy(this.pos);
    hand.quaternion.copy(this.quat);
    hand.scale.setScalar(GLOVE_SIZE);
    fore.scale.setScalar(GLOVE_SIZE * 0.94);
    // The forearm points from a fixed elbow off screen to the wrist
    fore.position.copy(this.pos);
    _z.set(...elbow).sub(this.pos).negate().normalize();
    _x.crossVectors(UP, _z).normalize();
    _y.crossVectors(_z, _x);
    fore.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));

    const ease = 1 - Math.exp(-dt * 18);
    const b = this.bend;
    let n = 0;
    const to = (v: number) => (b[n] += (v - b[n]) * ease, b[n++]);
    curl.fingers.forEach((joints, i) => joints.forEach((a, j) => {
      const bone = this.fingers[i * 3 + j];
      bone.rotation.y = k * (to(a) + flutter * Math.sin(time * (5 + flutter * 160) + i * 1.3 - j * 0.7 + k));
      if (j === 0) bone.rotation.x = (i - 1.5) * curl.spread;
    }));
    const [base, mid, tip] = curl.thumb;
    this.thumb[0].rotation.set(to(base[0]), k * to(base[1]), k * to(base[2]));
    this.thumb[1].rotation.y = k * to(mid);
    this.thumb[2].rotation.y = k * to(tip);
  }
}

const ELBOW: Record<Side, V3> = { R: [4.4, -5.0, 0.2], L: [-3.6, -5.6, -1.4] };
const FLOAT_ELBOW: Record<Side, V3> = { R: [8.6, -5.4, -2.6], L: [-8.6, -5.4, -2.6] };
const DIVE_ELBOW: Record<Side, V3> = { R: [7.0, -5.6, -2.2], L: [-7.0, -5.6, -2.2] };
const LOAD_ELBOW: Record<Side, V3> = { R: [4.6, -4.4, -1.4], L: [-4.6, -4.4, -1.4] };

/** Every gun is held this much further right, down and away than its own file says, so the lower middle of the screen stays free. */
const CLEAR: V3 = [1.45, -0.95, -2.7];
/** Extra placement of the whole gun for each way of moving: position, then pitch, yaw, roll. */
const STANCE: Record<HandsInput['move'], readonly number[]> = {
  stand: [0, 0, 0, 0, 0, 0],
  sprint: [0.1, -0.75, 0.5, -0.3, 0.34, 0.16],
  slide: [-0.35, 0.25, 0.3, 0.05, 0.06, 0.5],
  wallLeft: [0.25, 0.1, 0.2, 0.05, 0.05, -0.24],
  wallRight: [-0.75, 0.1, 0.5, 0.12, 0.22, 0.3],
  air: [0, 0.18, 0.1, -0.05, 0, 0.03],
  launch: [0, 0.18, 0.1, -0.05, 0, 0.03],
  apex: [0, 0.3, 0.1, -0.08, 0, 0.06],
  dive: [0, 0.18, 0.1, -0.05, 0, 0.03],
};
const LOOK = { ramp: 'hero' as const, patch: 0.1 };
/** Where a hand goes, as [time, x, y, z] in decimetres, and how it is turned. `opens`: a grab, closed only between these two times. */
interface Fist { path: readonly (readonly [number, number, number, number])[]; fingers: V3; palm: V3; opens?: readonly [number, number] }
/** The blow lands at a half, see `PILOT.gloryHit`. */
const FISTS: Record<Finisher | 'jab', { L: Fist; R?: Fist }> = {
  jab: { L: { path: [[0, -3.2, -2.6, -3.4], [0.15, -4, -1.2, -2.6], [0.28, -0.5, -0.55, -8.2], [0.42, -0.2, -0.7, -8], [1, -3.4, -4.2, -3.6]], fingers: [0.12, 0.1, -1], palm: [0.55, -0.85, 0] } },
  // Drawn back beside the face, straight through the middle of the picture, and home again.
  punch: { L: { path: [[0, -3.2, -2.6, -3.4], [0.3, -4.2, -1.1, -2.4], [0.5, -0.5, -0.5, -8.4], [0.66, -0.2, -0.7, -8.2], [1, -3.4, -4.2, -3.6]], fingers: [0.12, 0.1, -1], palm: [0.55, -0.85, 0] } },
  // Up from the hip, under the chin and over the top.
  uppercut: { L: { path: [[0, -3, -3.2, -3.6], [0.3, -2.2, -4.8, -4], [0.5, -0.4, -0.2, -6.6], [0.64, 0.1, 2.9, -5.6], [1, -2.6, -4.4, -3.8]], fingers: [0.1, 1, -0.35], palm: [0.1, 0.35, 1] } },
  // Both hands on the collar, then away with him to the left.
  throw: {
    L: { path: [[0, -3, -2.6, -3.6], [0.26, -1.3, -0.9, -7.4], [0.42, -1.1, -0.6, -6.2], [0.62, -6.4, 0.2, -5], [1, -4.6, -4.4, -3.6]], fingers: [0.2, 0.3, -1], palm: [0.5, -0.85, 0], opens: [0.22, 0.56] },
    R: { path: [[0, 3, -2.6, -3.6], [0.26, 1.3, -0.9, -7.4], [0.42, 1.1, -0.6, -6.2], [0.62, -3.6, 0.1, -6.4], [1, 3.4, -4.4, -3.6]], fingers: [-0.2, 0.3, -1], palm: [-0.5, -0.85, 0], opens: [0.22, 0.56] },
  },
  // A hand on either side of the helmet, and round.
  snap: {
    L: { path: [[0, -3, -2.6, -3.6], [0.3, -1.5, -0.1, -7], [0.42, -1.6, 0, -6.8], [0.54, 1.1, -0.9, -6.4], [0.68, 1.3, -1.2, -6], [1, -3.4, -4.4, -3.6]], fingers: [0.35, 0.35, -1], palm: [1, -0.2, 0], opens: [0.28, 0.6] },
    R: { path: [[0, 3, -2.6, -3.6], [0.3, 1.5, -0.1, -7], [0.42, 1.6, 0, -6.8], [0.54, -1.2, 0.9, -7], [0.68, -1.4, 1.1, -6.6], [1, 3.4, -4.4, -3.6]], fingers: [-0.35, 0.35, -1], palm: [-1, -0.2, 0], opens: [0.28, 0.6] },
  },
  // Both palms in the chest, and the wall does the rest.
  wall: {
    L: { path: [[0, -3, -2.8, -3.4], [0.3, -2.4, -1.4, -3], [0.5, -1.2, -0.7, -8.4], [0.66, -1.2, -0.8, -8.2], [1, -3.4, -4.4, -3.6]], fingers: [0.15, 1, -0.45], palm: [0, -0.2, -1], opens: [2, 2] },
    R: { path: [[0, 3, -2.8, -3.4], [0.3, 2.4, -1.4, -3], [0.5, 1.2, -0.7, -8.4], [0.66, 1.2, -0.8, -8.2], [1, 3.4, -4.4, -3.6]], fingers: [-0.15, 1, -0.45], palm: [0, -0.2, -1], opens: [2, 2] },
  },
  // Both fists together over your head, and down like a hammer.
  slam: {
    L: { path: [[0, -3, -2.6, -3.6], [0.32, -0.6, 1.9, -6.6], [0.42, -0.6, 2, -6.6], [0.52, -0.5, -1.4, -7], [0.68, -0.5, -2.4, -6.4], [1, -3.4, -4.6, -3.6]], fingers: [0.4, 0.5, -1], palm: [0.9, -0.5, 0] },
    R: { path: [[0, 3, -2.6, -3.6], [0.32, 0.6, 1.9, -6.6], [0.42, 0.6, 2, -6.6], [0.52, 0.5, -1.4, -7], [0.68, 0.5, -2.4, -6.4], [1, 3.4, -4.6, -3.6]], fingers: [-0.4, 0.5, -1], palm: [-0.9, -0.5, 0] },
  },
  // Left, and then the right that ends it.
  combo: {
    L: { path: [[0, -3.2, -2.6, -3.4], [0.14, -3.8, -1.2, -2.8], [0.27, -0.6, -0.5, -8.2], [0.36, -1.6, -1, -5.6], [0.6, -3.4, -2.2, -4], [1, -3.4, -4.4, -3.6]], fingers: [0.12, 0.1, -1], palm: [0.55, -0.85, 0] },
    R: { path: [[0, 3.2, -2.6, -3.4], [0.3, 4.4, -0.7, -2.6], [0.4, 3.9, -0.5, -3.4], [0.5, 0.2, -0.4, -8.6], [0.64, -1.4, -0.6, -7.6], [1, 3.4, -4.4, -3.6]], fingers: [-0.12, 0.1, -1], palm: [-0.55, -0.85, 0] },
  },
  // Wound up across your chest, and round with the back of the fist.
  backhand: { L: { path: [[0, -3, -2.6, -3.6], [0.32, 2.6, -0.5, -4.2], [0.4, 2.8, -0.4, -4.2], [0.5, -0.2, -0.2, -7.4], [0.6, -5.2, 0.3, -6], [1, -4.2, -4.4, -3.6]], fingers: [0.75, 0.15, -0.8], palm: [0.6, -0.4, 0.8] } },
  // The plug on your wrist into his helmet, held there while it bites, and out again.
  jack: { L: { path: [[0, -3.2, -2.6, -3.4], [0.2, -3.4, 0.6, -3], [0.34, -0.7, 0, -7.6], [0.5, -0.6, 0.05, -7.8], [0.64, -0.9, 0.2, -7.2], [0.74, -3.6, 0.6, -4.6], [1, -3.4, -4.4, -3.6]], fingers: [0.2, 0.05, -1], palm: [0.2, -1, 0] } },
  // Arms out for balance, down on top of them.
  stomp: {
    L: { path: [[0, -3, -2.6, -3.6], [0.35, -4.6, 1, -5.4], [0.5, -4.2, -1.2, -5.4], [0.7, -4, -1.6, -5.4], [1, -3.4, -4.4, -3.6]], fingers: [-0.7, 0.35, -0.6], palm: [0, -1, 0], opens: [2, 2] },
    R: { path: [[0, 3, -2.6, -3.6], [0.35, 4.6, 1, -5.4], [0.5, 4.2, -1.2, -5.4], [0.7, 4, -1.6, -5.4], [1, 3.4, -4.4, -3.6]], fingers: [0.7, 0.35, -0.6], palm: [0, -1, 0], opens: [2, 2] },
  },
  // A grip on either side, and apart.
  tear: {
    L: { path: [[0, -3, -2.4, -3.8], [0.28, -1.5, -0.3, -7.2], [0.46, -1.7, -0.3, -6.6], [0.6, -5.8, 0.7, -5.4], [1, -4.4, -4.4, -3.6]], fingers: [0.25, 0.45, -1], palm: [1, -0.1, -0.1], opens: [0.24, 0.8] },
    R: { path: [[0, 3, -2.4, -3.8], [0.28, 1.5, -0.3, -7.2], [0.46, 1.7, -0.3, -6.6], [0.6, 5.8, 0.7, -5.4], [1, 4.4, -4.4, -3.6]], fingers: [-0.25, 0.45, -1], palm: [-1, -0.1, -0.1], opens: [0.24, 0.8] },
  },
};
const NONE: readonly Edge[] = [];
const isEject = (m: HandsInput['move']) => m === 'launch' || m === 'apex' || m === 'dive';
// Darker than the scenery, so only the edges that catch the sun print light
const GLOVE = { all: LOOK, armour: { value: -0.12, patch: 0.2 }, armourDark: { value: -0.14 }, frame: { value: -0.12 } };
const METAL = { all: LOOK, armour: { value: -0.14, patch: 0.3 }, armourDark: { value: -0.16 }, frame: { value: -0.16 }, glow: { core: 1 } };

/** Gloves, guns and everything they do. Add `root` to a view-space scene in decimetres. */
export class Hands {
  readonly root = new THREE.Group();
  readonly flash = new MuzzleFlash();
  /** Boots and the torn cockpit, for the way out of a titan. */
  readonly eject = new EjectView(GLOVE, COCKPITS.minigun.colors);
  private readonly arms: Rig;
  /** Where both hands hold what they are tearing off. */
  private readonly held = new THREE.Object3D();
  private readonly guns = new Map<GunId, Rig>();
  /** What shows through the gaps of the guns. */
  private readonly tints: Tint[] = [];
  private readonly edge: Edge = { from: new THREE.Vector3(), to: new THREE.Vector3(), thick: 0 };
  private readonly edges: readonly Edge[] = [this.edge];
  private readonly right: Arm;
  private readonly left: Arm;
  private readonly cable: THREE.Mesh;
  /** In the air since an eject. */
  private aloft = false;
  /** Gun put away by the eject, both hands free. */
  private stowed = false;
  private lastMove: HandsInput['move'] = 'stand';
  private lastGun: GunId | null = null;
  private load: THREE.Object3D | null = null;
  private gun: GunId | null = null;
  /** 1 = gun up, 0 = below the screen. */
  private raised = 0;
  private time = 0;
  private step = 0;
  private seen = false;
  private lastYaw = 0;
  private lastPitch = 0;
  private readonly motion: GunMotion = { sinceShot: 99, shots: 0, reload: -1, charge: 0 };
  private readonly swayX = new Spring(13, 0.75);
  private readonly swayY = new Spring(13, 0.75);
  private readonly back = new Spring(24, 0.62);
  private readonly climb = new Spring(17, 0.6);
  private readonly roll = new Spring(15, 0.55);
  private readonly drop = new Spring(14, 0.5);
  private readonly stance = new Float32Array(6);

  constructor() {
    const both = new Sketch();
    drawArm(both, 'R');
    drawArm(both, 'L');
    this.arms = new Rig(both, GLOVE);
    this.root.add(this.arms.root);
    this.right = new Arm(this.arms, 'R');
    this.left = new Arm(this.arms, 'L');
    for (const id of Object.keys(GUNS) as GunId[]) {
      const sketch = new Sketch();
      GUNS[id].sketch(sketch);
      const rig = new Rig(sketch, METAL);
      rig.root.visible = false;
      rig.root.rotation.order = 'YXZ';
      this.guns.set(id, rig);
      this.tints.push(new Tint(rig.materials.get('frame')));
      this.root.add(rig.root);
    }
    this.root.add(this.held);
    const wire = new THREE.CylinderGeometry(0.075, 0.075, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    this.cable = new THREE.Mesh(wire, inkMaterial('armour', { ramp: 'hero' }));
    this.cable.frustumCulled = false;
    this.cable.visible = false;
    this.root.add(this.cable, this.flash.root, this.eject.root);
    this.wear([], null);
  }

  /** Shows everything until the next update, for loading. */
  reveal(): void {
    this.root.visible = this.cable.visible = true;
    this.guns.forEach((g) => (g.root.visible = true));
    this.eject.reveal();
  }

  /** The first frame back on foot. `colors` are the inks of the cockpit just left. */
  leaveTitan(colors: InkRampColors): void {
    this.aloft = false;
    this.right.forget();
    this.left.forget();
    this.eject.paint(colors);
  }

  /** What your gun upgrades do to every gun: the strongest element glows through it, the other lights the strip. `now` colours the flash. */
  wear(worn: readonly Worn[], now: Element | null): void {
    const first = worn[0]?.element ?? null, second = worn[1]?.element ?? first;
    for (const t of this.tints) t.set(worn[0]);
    this.guns.forEach((g) => lightStrip(g.materials.get('glow'), second));
    this.flash.setColor(now ? BLAZE[now] : 0xff8a3a);
  }

  /** The barrel in your hand, or nothing. */
  barrels(): readonly Edge[] {
    const rig = this.gun && this.guns.get(this.gun);
    if (!rig?.root.visible) return NONE;
    const { from, to, thick } = GUNS[this.gun].barrel, { edge } = this;
    edge.from.set(...from).applyMatrix4(rig.root.matrix);
    edge.to.set(...to).applyMatrix4(rig.root.matrix);
    edge.thick = thick;
    return this.edges;
  }

  /** One shot. `strength` scales the kick, for example with a bow's charge. */
  fire(strength = 1): void {
    const def = this.gun && GUNS[this.gun];
    if (!def) return;
    // Shot straight from the hip: the gun is there at once, whatever the hands were doing
    this.stowed = false;
    this.raised = Math.max(this.raised, 0.8);
    this.motion.sinceShot = 0;
    this.motion.shots++;
    this.back.v += def.kick.back * 34 * strength;
    this.climb.v += def.kick.climb * 24 * strength;
    this.roll.v += def.kick.roll * 22 * strength * (this.motion.shots % 2 ? 1 : -0.7);
    if (def.flash > 0) this.flash.pop(def.flash);
  }

  /**
   * What both hands pull on while `rip` runs, or null for nothing. In decimetres, held at the origin.
   * The caller disposes of it.
   */
  carry(load: THREE.Object3D | null): void {
    this.load?.removeFromParent();
    this.load = load;
    if (load) this.held.add(load);
  }

  /** Dip after a landing, 0..1. */
  land(strength: number): void {
    this.drop.v -= 9 * strength;
  }

  /** Muzzle in view space, decimetres. */
  muzzle(out: THREE.Vector3): THREE.Vector3 {
    const rig = this.gun && this.guns.get(this.gun);
    if (!rig) return out.set(1.5, -1.5, -6);
    return out.set(...GUNS[this.gun].muzzle).applyMatrix4(rig.root.matrix);
  }

  update(dt: number, i: HandsInput): void {
    if (!this.seen) {
      this.seen = true;
      this.gun = i.gun;
      this.raised = 1;
      this.lastYaw = i.yaw;
      this.lastPitch = i.pitch;
    }
    this.time += dt;
    const { grips } = i, busy = i.rip !== null || grips !== null || i.toss !== null || !!(i.punch && FISTS[i.punch.move].R);
    const beat = isEject(i.move);
    if (beat && !this.aloft) {
      this.aloft = this.stowed = true;
      if (i.move === 'launch') {
        this.raised = 0;
        this.eject.start();
      }
    } else if (!beat && i.grapple === null && (i.move !== 'air' || busy)) this.aloft = this.stowed = false;
    if (i.reload !== null || i.charge > 0 || i.punch || i.toss !== null || (i.gun !== this.lastGun && i.move === this.lastMove)) this.stowed = false;
    this.lastGun = i.gun;
    this.lastMove = i.move;
    const m = this.motion;
    m.sinceShot += dt;
    m.reload = i.reload ?? -1;
    m.charge = i.charge;

    // The gun goes down for a swap or when both hands are needed, and comes up again after
    const wantDown = this.stowed || busy || i.gun !== this.gun;
    this.raised = THREE.MathUtils.clamp(this.raised + (wantDown ? -dt / 0.13 : dt / 0.2), 0, 1);
    if (this.raised === 0 && i.gun !== this.gun) {
      this.gun = i.gun;
      m.sinceShot = 99;
    }

    const turn = dt > 0 ? 1 / Math.max(dt, 1 / 240) : 0;
    const dYaw = Math.atan2(Math.sin(i.yaw - this.lastYaw), Math.cos(i.yaw - this.lastYaw)) * turn;
    const dPitch = (i.pitch - this.lastPitch) * turn;
    this.lastYaw = i.yaw;
    this.lastPitch = i.pitch;
    const sx = this.swayX.step(THREE.MathUtils.clamp(dYaw * 0.055, -0.3, 0.3), dt);
    const sy = this.swayY.step(THREE.MathUtils.clamp(-dPitch * 0.055, -0.25, 0.25), dt);
    const kick = this.back.step(0, dt), climb = this.climb.step(0, dt), roll = this.roll.step(0, dt), dip = this.drop.step(0, dt);
    const stance = STANCE[i.move], ease = 1 - Math.exp(-dt * 11);
    for (let n = 0; n < 6; n++) this.stance[n] += (stance[n] * (i.reload !== null ? 0.35 : 1) - this.stance[n]) * ease;
    const st = this.stance;

    const grounded = i.move === 'stand' || i.move === 'sprint' || i.move === 'wallLeft' || i.move === 'wallRight';
    const pace = grounded ? Math.min(i.speed / 9, 1.3) : 0;
    this.step += dt * (4 + i.speed * 0.95) * (pace > 0.05 ? 1 : 0);
    const bobX = Math.cos(this.step) * 0.17 * pace, bobY = -Math.abs(Math.sin(this.step)) * 0.2 * pace;
    const breath = Math.sin(this.time * 1.7) * 0.035, drift = Math.sin(this.time * 0.9) * 0.025;

    const def = this.gun && GUNS[this.gun];
    for (const [id, rig] of this.guns) rig.root.visible = id === this.gun && this.raised > 0;
    let reach: Grasp | null = null;
    const low = 1 - this.raised * this.raised * (3 - 2 * this.raised);
    // Reloads bring the gun up and in, so the busy hand is on screen
    const work = m.reload >= 0 && this.gun !== 'bow' ? track(m.reload, [[0, 0], [0.12, 1], [0.86, 1], [1, 0]]) : 0;
    const rig = def && this.guns.get(this.gun);
    if (def) {
      reach = def.move?.(rig, m) ?? null;
      const { at, turn: t } = def.hold;
      rig.root.position.set(
        at[0] + CLEAR[0] + st[0] + bobX + sx * 2.2 + drift - work * 0.5,
        at[1] + CLEAR[1] + st[1] + bobY + breath + sy * 2.2 + dip * 0.6 - low * 4.5 + work * 0.62,
        at[2] + CLEAR[2] + st[2] + kick,
      );
      rig.root.rotation.set(
        -(t[0] + st[3] + sy * 0.55 + climb + work * 0.34 - low * 0.9),
        Math.PI + t[1] + st[4] + sx * 0.6 + work * 0.2 + low * 0.3,
        -(t[2] + st[5] + roll + sx * 0.5 - work * 0.42 + bobX * 0.12),
      );
      rig.root.updateMatrix();
    }

    // Right hand
    const R = this.right, L = this.left;
    const ripping = i.rip !== null;
    if (ripping) this.poseLoad(i.rip);
    const free = this.stowed && !busy;
    let flutter = 0;
    let curlR: Curl = CURLS.open, curlL: Curl = CURLS.open, elbowR = ELBOW.R, elbowL = ELBOW.L;
    if (ripping) {
      R.begin('rip', dt, 0.12);
      this.hold(R, this.held, LOAD_GRASP.R);
      curlR = CURLS.grip;
      elbowR = LOAD_ELBOW.R;
    } else if (i.punch && i.punch.move !== 'jab' && FISTS[i.punch.move].R) {
      curlR = this.fist(R, FISTS[i.punch.move].R, i.punch.at, dt);
      elbowR = [3.6, -4.2, 0.6];
    } else if (i.toss !== null) {
      this.windmill(R, 1, i.toss, dt);
      curlR = CURLS.reach;
      elbowR = FLOAT_ELBOW.R;
    } else if (grips) {
      this.grab(R, 1, grips.R, grips.collar, dt);
      curlR = grips.collar ? CURLS.fist : CURLS.grip;
      elbowR = LOAD_ELBOW.R;
    } else if (free) {
      flutter = this.fly(R, 1, i, dt, sx, sy);
      curlR = i.move === 'dive' ? CURLS.reach : CURLS.float;
      elbowR = i.move === 'dive' ? DIVE_ELBOW.R : FLOAT_ELBOW.R;
    } else if (def) {
      R.begin('gun', dt, 0.18);
      this.hold(R, rig.root, def.right);
      curlR = CURLS[def.right.curl];
    } else {
      R.begin('empty', dt, 0.25);
      this.idle(R, 1, bobX, bobY + breath, i.move === 'sprint' ? pace : 0);
    }

    // Left hand: the busiest job wins
    if (ripping) {
      L.begin('rip', dt, 0.12);
      this.hold(L, this.held, LOAD_GRASP.L);
      curlL = CURLS.grip;
      elbowL = LOAD_ELBOW.L;
    } else if (i.toss !== null) {
      this.windmill(L, -1, i.toss, dt);
      curlL = CURLS.reach;
      elbowL = FLOAT_ELBOW.L;
    } else if (grips) {
      this.grab(L, -1, grips.L, false, dt);
      curlL = CURLS.grip;
      elbowL = LOAD_ELBOW.L;
    } else if (i.punch) {
      curlL = this.fist(L, FISTS[i.punch.move].L, i.punch.at, dt);
      elbowL = [-3.6, -4.2, 0.6];
    } else if (i.grapple !== null) {
      L.begin('grapple', dt, 0.07);
      const g = i.grapple;
      L.pos.set(
        track(g, [[0, -3.0], [0.3, -2.6], [0.55, -1.5], [1, -2.0]]) + sx * 2,
        track(g, [[0, -1.6], [0.3, -1.2], [0.55, -1.0], [1, -1.75]]) + bobY + sy * 2,
        track(g, [[0, -2.6], [0.3, -2.2], [0.55, -6.2], [1, -5.4]]),
      );
      wristRotation(L.quat, [0.12, 0.16, -1], [0.35, -1, -0.1], 'L');
      curlL = g < 0.35 ? CURLS.fist : CURLS.open;
      elbowL = [-3.4, -3.6, 0.2];
    } else if (i.move === 'wallLeft' && !reach) {
      L.begin('wall', dt, 0.16);
      L.pos.set(-3.1 + bobX * 0.6, -0.3 + bobY * 1.5, -4.4 + Math.sin(this.step) * 0.35 * pace);
      wristRotation(L.quat, [-0.45, 0.75, -0.6], [-1, -0.1, 0.35], 'L');
      elbowL = [-3.6, -4.6, 0.6];
    } else if (free) {
      this.fly(L, -1, i, dt, sx, sy);
      curlL = i.move === 'dive' ? CURLS.reach : CURLS.float;
      elbowL = i.move === 'dive' ? DIVE_ELBOW.L : FLOAT_ELBOW.L;
    } else if (def) {
      const g = reach ?? def.left;
      L.begin(reach ? 'busy' : 'gun', dt, reach && this.gun !== 'bow' ? 0.1 : 0.16);
      this.hold(L, rig.root, g);
      curlL = CURLS[g.curl];
      elbowL = def.elbow ?? ELBOW.L;
    } else {
      L.begin('empty', dt, 0.25);
      this.idle(L, -1, bobX, bobY + breath, i.move === 'sprint' ? pace : 0);
    }
    R.finish(curlR, elbowR, dt, flutter, this.time);
    L.finish(curlL, elbowL, dt, i.grapple === null ? flutter : 0, this.time);
    this.poseCable(i);
    this.eject.update(dt, this.aloft, i.pitch, this.time);

    if (def) this.muzzle(this.flash.root.position);
    this.flash.update(dt);
  }

  /** The same place on screen in this scene for a point in the world camera's view, and back. */
  fovRatio = 1;

  private hold(arm: Arm, on: THREE.Object3D, g: Grasp): void {
    on.updateMatrix();
    arm.pos.set(...g.at).applyMatrix4(on.matrix);
    wristRotation(arm.quat, g.fingers, g.palm, arm.side).premultiply(on.quaternion);
  }

  /** One hand on something out in the world: the side of a hatch, or the front of somebody's jacket. */
  private grab(arm: Arm, side: 1 | -1, at: THREE.Vector3 | null, collar: boolean, dt: number): void {
    if (!at) {
      arm.begin('away', dt, 0.1);
      arm.pos.set(side * 5.6, -6.2, -4.2);
      wristRotation(arm.quat, [side * -0.4, 0.4, -0.8], [side * -0.6, -0.8, 0], arm.side);
      return;
    }
    arm.begin(collar ? 'collar' : 'rim', dt, collar ? 0.07 : 0.1);
    arm.pos.copy(at).multiplyScalar(UNITS_PER_METRE);
    arm.pos.x *= this.fovRatio; arm.pos.y *= this.fovRatio;
    // The wrist stays a hand's length short of what the fingers close on.
    if (collar) { arm.pos.y -= 0.35; arm.pos.z += 1.1; wristRotation(arm.quat, [side * -0.22, 0.25, -1], [side * -0.5, -0.9, 0], arm.side); }
    else { arm.pos.x += side * 0.3; arm.pos.y -= 0.9; arm.pos.z += 0.5; wristRotation(arm.quat, [side * -0.2, 1, -0.35], [side * -1, 0, 0], arm.side); }
  }

  /** One hand's share of a punch or a finisher. */
  private fist(arm: Arm, f: Fist, t: number, dt: number): Curl {
    arm.begin('punch', dt, 0.045);
    arm.pos.set(track(t, f.path.map(([at, x]) => [at, x])), track(t, f.path.map(([at, , y]) => [at, y])), track(t, f.path.map(([at, , , z]) => [at, z])));
    wristRotation(arm.quat, f.fingers, f.palm, arm.side);
    return CURLS[f.opens !== undefined && (t < f.opens[0] || t > f.opens[1]) ? 'open' : 'fist'];
  }

  /** Torn off what they were holding: flung up and out, then clawing at the air for something to hold. */
  private windmill(arm: Arm, side: 1 | -1, t: number, dt: number): void {
    arm.begin('toss', dt, 0.06);
    const turn = t * 13 + (side > 0 ? 0 : 2.1), much = 1 - t * 0.55;
    arm.pos.set(side * (3.0 + Math.cos(turn) * 0.7 * much), -0.7 + Math.sin(turn) * 1.7 * much - t * 1.6, -5.8 + Math.cos(turn) * 0.9 * much);
    wristRotation(arm.quat, [side * -0.25, 0.75 + Math.sin(turn) * 0.3, -0.6], [side * -0.2, -0.35, -1], arm.side);
  }

  private idle(arm: Arm, side: 1 | -1, bobX: number, bobY: number, run: number): void {
    const swing = Math.sin(this.step) * run * side;
    arm.pos.set(side * (2.5 - run * 0.4) + bobX, -2.3 + bobY + run * 0.7 + Math.max(0, swing) * 0.9, -4.0 - swing * 1.1);
    wristRotation(arm.quat, [side * -0.35, 0.3 + run * 0.5, -1], [side * -1, run ? 0 : -0.5, 0], arm.side);
  }

  /** Free hands between titans: gone at the blast, weightless at the top, reaching on the way down. Returns the finger flutter. */
  private fly(arm: Arm, side: 1 | -1, i: HandsInput, dt: number, sx: number, sy: number): number {
    const { time } = this, up = Math.sin(time * 1.5 + side * 0.6), out = Math.sin(time * 1.1 + side);
    if (i.move === 'launch' || i.grapple !== null) {
      // Left behind by the launch, or trailing while the other hand is on the cable
      arm.begin('launch', dt, 0.12);
      arm.pos.set(side * 6.4, -7.5, -4.4);
      wristRotation(arm.quat, [side * -0.5, 0.5, -0.7], [side * -0.4, -1, 0], arm.side);
      return 0;
    }
    if (i.move === 'dive') {
      arm.begin('dive', dt, 0.38);
      const shiver = Math.sin(time * 37 + side * 2) * 0.035;
      arm.pos.set(side * (3.55 + out * 0.07) + sx * 2 + shiver, -0.85 + up * 0.1 + sy * 2 + shiver, -6.7);
      wristRotation(arm.quat, [side * -0.1, 0.94, -0.3], [side * -0.22, -0.3, -1], arm.side);
      return 0.045;
    }
    arm.begin('apex', dt, 0.5);
    arm.pos.set(side * (4.35 + out * 0.16) + sx * 3, -1.75 + up * 0.24 + sy * 3, -6.1);
    wristRotation(arm.quat, [side * -0.86, 0.4 + up * 0.05, -0.5], [side * -0.15, -1, -0.12 + out * 0.08], arm.side);
    return 0.018;
  }

  private poseLoad(t: number): void {
    const b = this.held;
    const strain = track(t, [[0.12, 0], [0.7, 1], [0.78, 1], [0.84, 0]]);
    const shake = strain * strain * 0.09;
    const up = track(t, [[0.78, 0], [1, 1]]);
    b.position.set(
      Math.sin(this.time * 61) * shake,
      track(t, [[0, -0.9], [0.15, -0.7], [0.75, 0.1]]) + up * 6.5 + Math.sin(this.time * 47) * shake,
      -7.6 + strain * 0.5 + up * 3.2,
    );
    _e.set(track(t, [[0, 0.75], [0.75, 0.42]]) - up * 1.7, 0, Math.sin(this.time * 53) * shake * 0.4);
    b.quaternion.setFromEuler(_e);
    b.updateMatrix();
  }

  private poseCable(i: HandsInput): void {
    const hook = this.arms.bone('hook'), out = i.grapple !== null && i.grapple > 0.45;
    hook.scale.setScalar(out ? 0 : 1);
    this.cable.visible = out && i.hook !== null;
    if (!this.cable.visible) return;
    const fore = this.arms.bone('Lfore');
    fore.updateMatrix();
    this.cable.position.set(...HOOK_AT).applyMatrix4(fore.matrix);
    _x.copy(i.hook).multiplyScalar(UNITS_PER_METRE);
    _x.x *= this.fovRatio;
    _x.y *= this.fovRatio;
    this.cable.scale.set(1, 1, this.cable.position.distanceTo(_x));
    this.cable.lookAt(_x);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.arms.dispose();
    this.guns.forEach((g) => g.dispose());
    this.cable.geometry.dispose();
    (this.cable.material as THREE.Material).dispose();
    this.flash.dispose();
    this.eject.dispose();
  }
}

// Fingers hooked over the far edge from both sides
const LOAD_GRASP: Record<Side, Grasp> = {
  R: { at: [2.95, -0.75, 0.9], fingers: [-0.15, 1, -0.25], palm: [-1, 0, 0], curl: 'grip' },
  L: { at: [-2.95, -0.75, 0.9], fingers: [0.15, 1, -0.25], palm: [1, 0, 0], curl: 'grip' },
};

/** A gun on its own, for doors, racks and menus. In decimetres, +Z forward. */
export function gunModel(id: GunId): Rig {
  const sketch = new Sketch();
  GUNS[id].sketch(sketch);
  const rig = new Rig(sketch, METAL);
  GUNS[id].move?.(rig, { sinceShot: 99, shots: 0, reload: -1, charge: 0 });
  return rig;
}
