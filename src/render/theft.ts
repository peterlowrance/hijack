// The steal, staged: both hands on the hatch, the hatch comes off, the pilot is dragged out past the lens, you drop in.
// Everything is placed from the tick alone, so it looks the same at every frame rate.
import * as THREE from 'three';
import { PILOT } from '../game/player/tuning';
import type { WorldView } from '../game/core/world';
import type { LooseParts } from './loose';
import { clamp01, smooth, type Body, type Frame } from './part';
import type { DetachedPart, EliteGear, Titan } from './titan';

/** Ticks after the hatch came off at which the hand lets go of it, reaches for the pilot, and has thrown him past the lens. */
const LET_GO = 7, REACH = 3, GONE = PILOT.seatAt;
/** Metres in front of the hatch and above its middle from which the whole of it fits in the picture. */
const BACK = 1.3, ABOVE = 0.1;
/** Metres from the driver's eyes out to the window, and down to its middle, on a six metre titan. */
const WINDOW_OUT = 0.58, WINDOW_DOWN = 0.14;

/** Ticks the right hand takes to jab at a padlock. */
const JAB = 9;

type Place = readonly [t: number, x: number, y: number, z: number, pitch: number, yaw: number, roll: number];
/** The hatch on its way off, in metres in front of the eye, then its turn. It swings aside at once, so it never covers what is behind it. */
const HATCH: readonly Place[] = [
  [1.5, -0.42, 0.04, -1.2, -0.12, 0.35, 0.22],
  [4, -1.05, 0.22, -1.12, -0.3, 0.85, 0.7],
  [LET_GO, -2.3, 0.75, -0.5, -0.6, 1.3, 1.4],
];
/** The pilot's hips on the way out of the seat: hauled up close, face to face, then past your shoulder. */
const PILOT_OUT: readonly Place[] = [
  [PILOT.throwAt + 3.5, 0, -0.74, -1.2, 0.12, -0.15, 0.16],
  [PILOT.throwAt + 8.5, 0.28, -0.66, -1.06, 0.06, -0.4, -0.14],
  [GONE, 1.55, -0.5, -0.8, 0, -1.0, -0.8],
];

const v = new THREE.Vector3(), eye = new THREE.Vector3(), q = new THREE.Quaternion(), turn = new THREE.Euler(0, 0, 0, 'YXZ');
const inverse = new THREE.Quaternion();
interface Pose { pos: THREE.Vector3; quat: THREE.Quaternion }
const pose = (): Pose => ({ pos: new THREE.Vector3(), quat: new THREE.Quaternion() });

/** Where `path` is at tick `t`, coming from `from` at tick `start`, in front of the camera. All in the world. */
function along(path: readonly Place[], from: Pose, start: number, t: number, camera: THREE.Camera, out: Pose): void {
  out.pos.copy(from.pos); out.quat.copy(from.quat);
  let since = start;
  for (const [at, x, y, z, pitch, yaw, roll] of path) {
    const k = smooth(clamp01((t - since) / (at - since)));
    if (k === 0) return;
    out.pos.lerp(camera.localToWorld(v.set(x, y, z)), k);
    out.quat.slerp(q.setFromEuler(turn.set(pitch, yaw, roll)).premultiply(camera.quaternion), k);
    since = at;
  }
}

export class Theft {
  /** A titan is being robbed, and you are not behind its window yet. */
  active = false;
  /** Where each hand is in the world, and whether it has hold of anything there. */
  readonly hands = { R: new THREE.Vector3(), L: new THREE.Vector3() };
  readonly holds = { R: false, L: false };
  /** The right hand has the pilot by the collar, not the hatch. */
  collar = false;

  private hatch: DetachedPart | null = null;
  /** The hatch's middle seen from its hinge, and where it was when it came loose. */
  private readonly middle = new THREE.Vector3();
  private readonly hatchFrom = pose();
  private readonly pilotFrom = pose();
  private seated = false;
  /** Whose pilot has his arms up. */
  private victim: Titan | null = null;
  private readonly at = pose();

  constructor(private readonly loose: LooseParts) {}

  /**
   * Where to stand in front of a titan's hatch and what to look at, both from its feet.
   * `deep` 0..1 leans in through the opening and over the seat.
   */
  static stand(model: Titan, w: WorldView, deep: number, from: THREE.Vector3, to: THREE.Vector3): void {
    const { root } = model, size = root.scale.x, seat = model.sockets.get('cockpit');
    seat.getWorldPosition(eye);
    const out = v.set(0, 0, 1).applyQuaternion(seat.getWorldQuaternion(q));
    to.copy(eye).addScaledVector(out, WINDOW_OUT * size);
    to.y -= WINDOW_DOWN * size;
    // A titan bent over its knees faces the ground: stay in front of it, not underneath.
    out.y *= 0.35;
    out.normalize();
    const wall = w.solids.ray(to, out, BACK * size + 0.3);
    from.copy(to).addScaledVector(out, Math.max(0.6, Math.min(BACK * size, wall ? wall.dist - 0.3 : Infinity)));
    from.y += ABOVE * size;
    from.lerp(eye.addScaledVector(out, 0.2 * size), deep);
    from.sub(root.position);
    to.addScaledVector(out, -deep * 0.8).sub(root.position);
  }

  /** The hatch has come off. It stays in the hands for a moment. */
  tear(model: Titan): void {
    this.drop(null);
    this.seated = false;
    const part = this.hatch = model.detach('hatch');
    if (!part) return;
    part.object.worldToLocal(this.middle.copy(part.centre));
    this.hatchFrom.pos.copy(part.centre);
    this.hatchFrom.quat.copy(part.object.quaternion);
    this.loose.group.add(part.object);
  }

  /** After the titan has been posed: moves the hatch, its pilot and the grips on them. `model` is the titan being robbed, `mine` once you look out of it. */
  sync(f: Frame, model: Titan | null, titan: Body | null, mine: boolean, gold: EliteGear | null = null): void {
    const { mode } = f.w.player;
    this.holds.R = this.holds.L = this.collar = false;
    this.active = model !== null && !mine;
    // You jumped off again: he sits back down.
    if (this.victim && this.victim !== model) flail(this.victim, 0, 0);
    this.victim = model;
    if (!model || (mode.k !== 'latched' && mode.k !== 'boarding')) { this.drop(f.camera); return; }
    const { buckUntil } = f.w.player;
    if (mode.k === 'latched' && mode.climb) { this.climb(model, clamp01((f.w.tick + f.alpha - mode.climb.since) / PILOT.climbTicks)); return; }
    if (mode.k === 'latched' && buckUntil) this.denied(model, clamp01(1 - (buckUntil - f.w.tick - f.alpha) / PILOT.buckTicks), f.time);
    else if (mode.k === 'latched' && gold && mode.lock && mode.lock.openAt === null) this.type(model, gold, f.w.tick + f.alpha - mode.lock.hitAt);
    else if (mode.k === 'latched') this.pull(model, titan, mode.rip > 0 ? clamp01((mode.rip + f.alpha) / Math.max(1, mode.need)) : 0, f.time);
    else this.haul(f, model, titan, f.w.tick + f.alpha - mode.since, mine);
  }

  /** On the way up: the right hand finds the plate under the hatch, the left one goes past it to the rim, and the right follows. */
  private climb(model: Titan, t: number): void {
    if (t < 0.12 || !model.isAttached('hatch')) return;
    const hatch = model.node('hatch');
    hatch.updateMatrixWorld(true);
    if (t > 0.5) this.rim(hatch, 'L');
    if (t > 0.78) { this.rim(hatch, 'R'); return; }
    hatch.localToWorld(this.hands.R.set(0.38, -1.75, 0.2));
    this.holds.R = true;
  }

  /** You pull, it gives a little, and it slams shut under your hands as the titan heaves. `t` 0..1. Its pilot never even flinches. */
  private denied(model: Titan, t: number, time: number): void {
    if (!model.isAttached('hatch')) return;
    const hatch = model.node('hatch'), open = t < 0.42 ? smooth(t / 0.42) : Math.max(0, 1 - (t - 0.42) / 0.06), after = t > 0.48 ? Math.exp(-(t - 0.48) * 16) : 0;
    hatch.rotation.x = model.restRotationX('hatch') - 0.2 * open - Math.sin(time * 71) * 0.012 * open + Math.sin(t * 90) * 0.05 * after;
    hatch.rotation.z = Math.sin(time * 53) * 0.012 * open;
    hatch.updateMatrixWorld(true);
    this.rim(hatch, 'R');
    // One hand is shaken loose first.
    if (t < 0.62) this.rim(hatch, 'L');
  }

  /** The left hand holds on for dear life, the right one works at the padlock and jabs it at every right key. */
  private type(model: Titan, gold: EliteGear, since: number): void {
    if (!model.isAttached('hatch')) return;
    const hatch = model.node('hatch');
    hatch.updateMatrixWorld(true);
    this.rim(hatch, 'L');
    const jab = since < JAB ? Math.sin(Math.PI * clamp01(since / JAB)) : 0;
    gold.lockAt(this.hands.R).addScaledVector(v.set(0.55, -0.35, 0.8).transformDirection(hatch.matrixWorld), 0.3 - 0.24 * jab);
    this.holds.R = true;
  }

  /** The padlock is open and flies off past your shoulder. */
  unlocked(lock: DetachedPart | null): void {
    if (!lock) return;
    v.set(0.75, 0, 1).applyQuaternion(lock.object.quaternion).setY(0).normalize();
    this.loose.fling(lock, { x: v.x * 5, y: 5.5, z: v.z * 5 }, 14);
  }

  /** Still on its hinge: bent open a hand's width, shaking, with the pilot behind it. */
  private pull(model: Titan, titan: Body, strain: number, time: number): void {
    if (!model.isAttached('hatch')) return;
    const hatch = model.node('hatch'), hard = strain * strain, shake = hard * 0.02;
    hatch.rotation.x = model.restRotationX('hatch') - 0.03 * clamp01(strain * 6) - 0.42 * hard - Math.sin(time * 71) * shake;
    hatch.rotation.z = Math.sin(time * 53) * shake;
    hatch.updateMatrixWorld(true);
    this.rim(hatch, 'R'); this.rim(hatch, 'L');
    if (model.isAttached('pilot')) flail(model, strain * 0.55, time + titan.id);
  }

  private haul(f: Frame, model: Titan, titan: Body, t: number, mine: boolean): void {
    const { camera } = f, { at } = this;
    if (!mine && !model.anim.kneeling) slack(model, clamp01((t + 1) / 5));
    if (this.hatch) {
      if (t >= LET_GO) this.drop(camera);
      else {
        const { object } = this.hatch;
        along(HATCH, this.hatchFrom, -0.6, t, camera, at);
        object.quaternion.copy(at.quat);
        object.position.copy(at.pos).sub(v.copy(this.middle).multiply(object.scale).applyQuaternion(at.quat));
        object.updateMatrixWorld(true);
        this.rim(object, 'L');
        if (t < REACH) this.rim(object, 'R');
      }
    }
    if (!model.isAttached('pilot')) return;
    const pilot = model.node('pilot'), pod = pilot.parent;
    pod.updateWorldMatrix(true, false);
    if (!this.seated) {
      this.seated = true;
      pilot.updateWorldMatrix(false, false);
      this.pilotFrom.pos.setFromMatrixPosition(pilot.matrixWorld);
      pilot.getWorldQuaternion(this.pilotFrom.quat);
    }
    if (mine || t >= GONE) {
      // Behind your back by now. Thrown on ahead of the titan, to go tumbling away past the window.
      const s = Math.sin(titan.yaw), c = Math.cos(titan.yaw);
      at.pos.set(titan.pos.x - s * 3.4 - c * 1.3, (camera.position.y + titan.pos.y + titan.eye) / 2 - 0.6, titan.pos.z - c * 3.4 + s * 1.3);
      at.quat.setFromEuler(turn.set(-0.5, titan.yaw, 0.5));
      seat(pilot, pod, at);
      flail(model, 1, f.time);
      this.loose.fling(model.detach('pilot'), { x: s * -9, y: 5, z: c * -9 }, 6);
      return;
    }
    along(PILOT_OUT, this.pilotFrom, PILOT.throwAt, t, camera, at);
    seat(pilot, pod, at);
    flail(model, 0.55 + 0.45 * clamp01((t - PILOT.throwAt) / 4), f.time);
    if (t < REACH) return;
    pilot.localToWorld(this.hands.R.set(-0.06, 0.52, 0.24));
    this.holds.R = this.collar = true;
  }

  /** The side of the hatch a hand has hold of, a little below the middle. */
  private rim(hatch: THREE.Object3D, side: 'R' | 'L'): void {
    hatch.localToWorld(this.hands[side].set(side === 'R' ? 0.56 : -0.56, -0.84, 0.14));
    this.holds[side] = true;
  }

  /** Lets go of the hatch: over the shoulder and out ahead of the titan. */
  private drop(camera: THREE.Camera | null): void {
    const part = this.hatch;
    if (!part) return;
    this.hatch = null;
    part.object.localToWorld(part.centre.copy(this.middle));
    if (camera) v.set(-0.04, 0, 1).applyQuaternion(camera.quaternion).setY(0).normalize();
    else v.set(0, 0, 0);
    this.loose.fling(part, { x: v.x * 8, y: 5, z: v.z * 8 }, 8);
  }

  clear(): void {
    this.drop(null);
    this.victim = null;
    this.active = this.holds.R = this.holds.L = false;
  }
}

/** Puts the pilot somewhere in the world, still part of the titan. */
function seat(pilot: THREE.Object3D, pod: THREE.Object3D, at: Pose): void {
  pilot.position.copy(pod.worldToLocal(v.copy(at.pos)));
  pilot.quaternion.copy(pod.getWorldQuaternion(inverse).invert().multiply(at.quat));
  pilot.updateMatrixWorld(true);
}

/** Nobody at the sticks: the arms drop to the sides, out of the way of whoever is climbing in. */
function slack(model: Titan, much: number): void {
  for (const [side, s] of [['L', 1], ['R', -1]] as const) {
    const upper = model.nodes.get(`upperArm${side}`);
    if (!upper) continue;
    upper.quaternion.slerp(q.setFromEuler(turn.set(0.55, 0, s * 0.5)), much);
    model.node(`foreArm${side}`).quaternion.slerp(q.identity(), much);
  }
}

/** Arms thrown up, legs kicking. `much` 0 sits at the sticks. */
function flail(model: Titan, much: number, time: number): void {
  const limb = (name: string, x: number, z: number) => model.node(name).rotation.set(x * much, 0, z * much);
  limb('pilotArmL', -1.35 + Math.sin(time * 21) * 0.35, 0.75);
  limb('pilotArmR', -1.15 - Math.sin(time * 18) * 0.4, -0.75);
  limb('pilotLegL', 0.75 + Math.sin(time * 19) * 0.4, 0.2);
  limb('pilotLegR', 0.45 - Math.sin(time * 16) * 0.4, -0.2);
  model.node('pilot').updateMatrixWorld(true);
}
