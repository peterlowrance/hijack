import * as THREE from 'three';
import type { Titan } from './titan';
import type { ArmDef, LegDef } from './types';

export type TitanEvent =
  | { type: 'footfall'; leg: string; position: THREE.Vector3; strength: number }
  | { type: 'stomp'; leg: string; position: THREE.Vector3; strength: number }
  | { type: 'collapse'; position: THREE.Vector3; strength: number };

/** Damped spring, stepped semi-implicitly. */
class Spring {
  x = 0;
  v = 0;
  constructor(private readonly hz: number, private readonly damping: number) {}
  step(target: number, dt: number): number {
    const w = this.hz * Math.PI * 2;
    this.v += (w * w * (target - this.x) - 2 * this.damping * w * this.v) * dt;
    return (this.x += this.v * dt);
  }
}

interface LegState {
  def: LegDef;
  /** Where the sole is, in world space. Does not move while planted. */
  foot: THREE.Vector3;
  yaw: number;
  /** Heel-to-toe angle; positive points the toes down. */
  pitch: number;
  from: THREE.Vector3;
  fromYaw: number;
  t: number;
  dur: number;
  lift: number;
  mode: 'planted' | 'step' | 'stomp';
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const ramp = (x: number, a: number, b: number) => smooth(clamp((x - a) / (b - a), 0, 1));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** How far each arm hangs forward from the elbow, so long weapons clear the ground. */
const REST_BEND: Record<ArmDef['kind'], number> = {
  minigun: -0.72, fist: -0.45, railgun: -0.95, flamer: -0.6, blade: -1.05, shield: -0.35, shotgun: -0.6, bombs: -0.55, none: 0,
};

const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const STOMP_RAISE = 0.42;
const STOMP_SLAM = 0.13;
const STOMP_RECOVER = 0.55;

/**
 * Procedural motion for one titan. Move and turn `titan.root`, then call
 * `update(dt)` once per frame: speed is read from the root, feet stay planted in
 * the world until a step carries them, and the body reacts to its own footfalls.
 */
export class TitanAnimator {
  /** World-space point to look and shoot at, or null to relax. */
  aim: THREE.Vector3 | null = null;
  /** 0 shut, 1 fully raised. Ignored once the hatch is ripped off. */
  hatch = 0;
  /** Spins the cannon up; the barrels take a moment to follow. */
  firing = false;
  /** Lowers the stance while a code is typed. */
  brace = false;
  /** Ground height at a world position. */
  ground: (x: number, z: number) => number = () => 0;
  onEvent: (e: TitanEvent) => void = () => {};

  /** 0..1, how fast the barrels turn. Fire once it passes about 0.8. */
  spin = 0;

  private readonly legs: LegState[];
  private readonly hipsBase: number;
  private started = false;
  private time = 0;
  private readonly lastPos = new THREE.Vector3();
  private lastYaw = 0;
  private readonly velocity = new THREE.Vector3();
  private yawRate = 0;
  private lastGroup = 1;
  private dwell = 0;
  private spinAngle = 0;
  private aimWeight = 0;
  private aimYaw = 0;
  private aimPitch = 0;
  private stompTime = -1;
  private stompLeg: LegState | null = null;
  private collapseTime = -1;
  private collapseHit = 0;
  private collapseSide = 1;
  private readonly shove = new THREE.Vector3();
  private legLimp = 0;
  private readonly dip = new Spring(2.1, 0.42);
  private readonly pitch = new Spring(1.5, 0.45);
  private readonly roll = new Spring(1.4, 0.45);
  private readonly sway = new Spring(1.6, 0.8);
  private readonly chestPitch = new Spring(1.9, 0.4);
  private readonly chestRoll = new Spring(1.7, 0.4);
  private readonly hatchSpring = new Spring(2.6, 0.5);
  private readonly recoil = new Spring(7, 0.35);
  private readonly armSwing: Record<string, Spring> = { L: new Spring(1.3, 0.5), R: new Spring(1.3, 0.6) };

  constructor(private readonly titan: Titan) {
    this.hipsBase = titan.recipe.stance.hipHeight;
    this.legs = titan.blueprint.legs.map((def) => ({
      def, foot: new THREE.Vector3(), yaw: 0, pitch: 0, from: new THREE.Vector3(), fromYaw: 0, t: 0, dur: 0, lift: 0, mode: 'planted' as const,
    }));
  }

  get collapsed(): boolean {
    return this.collapseTime > 2.6;
  }

  get busy(): boolean {
    return this.stompTime >= 0 || this.collapseTime >= 0;
  }

  /** Raise the leg nearest `at` (or the right one) and drive it into the ground. */
  stomp(at?: THREE.Vector3): void {
    if (this.busy) return;
    this.stompTime = 0;
    this.stompLeg = at
      ? this.legs.reduce((a, b) => (a.foot.distanceToSquared(at) <= b.foot.distanceToSquared(at) ? a : b))
      : this.legs[this.legs.length > 2 ? 0 : 1];
    // Whatever was mid-step has to be down before this leg leaves the ground.
    for (const l of this.legs) if (l.mode === 'step') this.land(l, 0.4);
    const l = this.stompLeg;
    Object.assign(l, { mode: 'stomp', t: 0, dur: STOMP_RAISE + STOMP_SLAM, fromYaw: l.yaw });
    l.from.copy(l.foot);
  }

  /** Knock the titan along a world direction. Strength 1 is a heavy hit; it catches itself with a step. */
  stagger(direction: THREE.Vector3, strength = 1): void {
    const yaw = this.titan.root.rotation.y;
    const fwd = direction.x * Math.sin(yaw) + direction.z * Math.cos(yaw);
    const left = direction.x * Math.cos(yaw) - direction.z * Math.sin(yaw);
    this.pitch.v += fwd * 1.5 * strength;
    this.roll.v -= left * 1.5 * strength;
    this.chestPitch.v += fwd * 3.6 * strength;
    this.chestRoll.v -= left * 3.4 * strength;
    this.dip.v -= 1.3 * strength;
    this.armSwing.L.v += 4 * strength;
    this.armSwing.R.v += 3 * strength;
    this.shove.addScaledVector(direction, 0.75 * strength);
    this.dwell = 0;
  }

  /** Death: knees go, then the torso pitches over them. */
  collapse(): void {
    if (this.collapseTime >= 0) return;
    this.collapseTime = 0;
    this.stompTime = -1;
    this.stompLeg = null;
    this.firing = false;
    this.collapseSide = this.roll.x >= 0 ? 1 : -1;
    for (const l of this.legs) if (l.mode !== 'planted') this.land(l, 0.3);
  }

  update(dtIn: number): void {
    const dt = Math.min(dtIn, 1 / 20);
    if (dt <= 0) return;
    this.time += dt;
    this.titan.root.updateWorldMatrix(true, false);
    if (!this.started) this.settle();
    this.readRoot(dt);
    this.stepLegs(dt);
    this.poseBody(dt);
    this.solveLegs();
    this.poseArms(dt);
    this.poseDetails(dt);
    this.titan.root.updateMatrixWorld(true);
    this.aimPistons();
  }

  /** Put every foot at rest under the body; call after teleporting the root. */
  settle(): void {
    this.titan.root.updateWorldMatrix(true, false);
    this.started = true;
    this.lastPos.setFromMatrixPosition(this.titan.root.matrixWorld);
    this.lastYaw = this.titan.root.rotation.y;
    this.velocity.set(0, 0, 0);
    for (const l of this.legs) {
      this.home(l, l.foot);
      l.yaw = this.lastYaw + l.def.yaw;
      l.mode = 'planted';
      l.pitch = 0;
    }
  }

  private home(l: LegState, out: THREE.Vector3): THREE.Vector3 {
    out.set(...l.def.rest).applyMatrix4(this.titan.root.matrixWorld).add(this.shove);
    out.y = this.ground(out.x, out.z);
    return out;
  }

  private readRoot(dt: number): void {
    const p = new THREE.Vector3().setFromMatrixPosition(this.titan.root.matrixWorld);
    const v = p.clone().sub(this.lastPos).divideScalar(dt).setY(0);
    this.velocity.lerp(v, 1 - Math.exp(-dt * 12));
    const yaw = this.titan.root.rotation.y;
    this.yawRate = lerp(this.yawRate, wrap(yaw - this.lastYaw) / dt, 1 - Math.exp(-dt * 10));
    this.lastPos.copy(p);
    this.lastYaw = yaw;
    this.shove.multiplyScalar(Math.exp(-dt * 1.4));
  }

  private land(l: LegState, strength: number): void {
    const wasStomp = l.mode === 'stomp';
    l.mode = 'planted';
    l.pitch = 0;
    l.foot.y = this.ground(l.foot.x, l.foot.z);
    this.dip.v -= wasStomp ? 3.4 : 0.55 + 0.9 * strength;
    this.pitch.v += wasStomp ? 0.7 : 0.1 * strength;
    this.chestPitch.v += wasStomp ? 1.5 : 0.28 * strength;
    this.roll.v += (l.def.rest[0] > 0 ? -1 : 1) * 0.22 * strength;
    this.onEvent({ type: wasStomp ? 'stomp' : 'footfall', leg: l.def.id, position: l.foot.clone(), strength });
  }

  private stepLegs(dt: number): void {
    const speed = this.velocity.length();
    const quad = this.legs.length > 2;
    const stepTime = clamp((quad ? 0.46 : 0.62) - speed * 0.045, 0.34, 0.62);
    const rest = clamp(0.16 - speed * 0.02, 0.05, 0.16);
    const home = new THREE.Vector3();

    for (const l of this.legs) {
      if (l.mode === 'planted') continue;
      l.t = Math.min(1, l.t + dt / l.dur);
      this.home(l, home);
      const targetYaw = this.lastYaw + l.def.yaw + this.yawRate * 0.2;
      if (l.mode === 'step') {
        // Aim for where the hip will be halfway through the coming stance.
        home.addScaledVector(this.velocity, (1 - l.t) * l.dur + (l.dur + rest) * 0.5);
        const k = smooth(clamp(l.t / 0.86, 0, 1));
        l.foot.lerpVectors(l.from, home, k);
        // Slow lift, long hang, hard drop: that is what makes it weigh something.
        const arc = l.t < 0.5 ? smooth(l.t / 0.5) : 1 - Math.pow((l.t - 0.5) / 0.5, 3);
        l.foot.y = lerp(l.from.y, this.ground(home.x, home.z), k) + arc * l.lift;
        l.pitch = l.t < 0.3 ? 0.6 * smooth(l.t / 0.3) : lerp(0.6, -0.2, smooth(clamp((l.t - 0.3) / 0.45, 0, 1))) * (l.t > 0.85 ? (1 - l.t) / 0.15 : 1);
      } else {
        const s = l.t * l.dur;
        const fwd = new THREE.Vector3(Math.sin(this.lastYaw), 0, Math.cos(this.lastYaw));
        const up = ramp(s, 0, STOMP_RAISE * 0.8);
        const slam = clamp((s - STOMP_RAISE) / STOMP_SLAM, 0, 1);
        home.addScaledVector(fwd, 0.55);
        l.foot.lerpVectors(l.from, home, up);
        l.foot.y = this.ground(home.x, home.z) + 1.35 * up * (1 - slam * slam);
        l.pitch = -0.28 * up * (1 - slam);
      }
      l.yaw = l.fromYaw + wrap(targetYaw - l.fromYaw) * smooth(l.t);
      if (l.t >= 1) {
        const strength = l.mode === 'stomp' ? 2 : clamp(0.55 + speed * 0.12, 0.5, 1.2);
        this.land(l, strength);
        this.dwell = rest;
      }
    }

    if (this.stompTime >= 0) {
      this.stompTime += dt;
      if (this.stompTime > STOMP_RAISE + STOMP_SLAM + STOMP_RECOVER) {
        this.stompTime = -1;
        this.stompLeg = null;
        this.lastGroup = 1;
      }
      return;
    }
    if (this.collapseTime >= 0) return;
    if (this.legs.some((l) => l.mode !== 'planted')) return;
    this.dwell -= dt;
    if (this.dwell > 0) return;

    // Step the group that has drifted furthest; keep alternating while moving.
    const drift = [0, 0];
    for (const l of this.legs) {
      this.home(l, home);
      const d = Math.hypot(l.foot.x - home.x, l.foot.z - home.z) + Math.abs(wrap(l.yaw - this.lastYaw - l.def.yaw)) * 0.8;
      drift[l.def.group] = Math.max(drift[l.def.group], d);
    }
    const other = 1 - this.lastGroup;
    const moving = speed > 0.4;
    let pick = -1;
    if (drift[other] > (moving ? 0.12 : 0.3)) pick = other;
    else if (drift[this.lastGroup] > (moving ? 1.1 : 0.3)) pick = this.lastGroup;
    if (pick < 0) return;
    this.lastGroup = pick;
    for (const l of this.legs) {
      if (l.def.group !== pick) continue;
      l.mode = 'step';
      l.t = 0;
      l.dur = stepTime;
      l.lift = clamp(0.32 + speed * 0.07, 0.32, 0.7);
      l.from.copy(l.foot);
      l.fromYaw = l.yaw;
    }
  }

  private poseBody(dt: number): void {
    const { titan } = this;
    const hips = titan.node('hips');
    const chest = titan.node('chest');
    const { lean } = titan.recipe.stance;
    const inverse = titan.root.matrixWorld.clone().invert();
    const localVel = this.velocity.clone().transformDirection(inverse).multiplyScalar(this.velocity.length());

    // Weight goes over whichever feet are on the ground.
    let sx = 0;
    let sz = 0;
    let n = 0;
    const p = new THREE.Vector3();
    for (const l of this.legs) {
      if (l.mode !== 'planted') continue;
      p.copy(l.foot).applyMatrix4(inverse);
      sx += p.x;
      sz += p.z;
      n++;
    }
    const lifted = n < this.legs.length;
    const quad = this.legs.length > 2;
    const swayTarget = n && lifted && !quad ? (sx / n) * (this.stompLeg ? 0.42 : 0.26) : 0;
    const swayed = this.sway.step(swayTarget, dt);
    const speed = this.velocity.length();

    let drop = this.brace ? 0.4 : 0;
    let lean2 = 0;
    let hipZ = 0;
    if (this.stompTime >= 0) {
      const t = this.stompTime;
      const up = ramp(t, 0, STOMP_RAISE) * (1 - ramp(t, STOMP_RAISE, STOMP_RAISE + STOMP_SLAM));
      const down = ramp(t, STOMP_RAISE, STOMP_RAISE + STOMP_SLAM) * (1 - ramp(t, STOMP_RAISE + STOMP_SLAM + 0.15, STOMP_RAISE + STOMP_SLAM + STOMP_RECOVER));
      drop += 0.38 * down - 0.05 * up;
      lean2 += -0.16 * up + 0.24 * down;
      hipZ += 0.2 * down;
    }

    const bob = this.dip.step(0, dt);
    const pitch = this.pitch.step(clamp(localVel.z * 0.018, -0.08, 0.12) + lean2 * 0.4, dt);
    const roll = this.roll.step(clamp(-localVel.x * 0.02, -0.08, 0.08) + (lifted && !quad ? -swayed * 0.1 : 0), dt);
    const cPitch = this.chestPitch.step(lean + clamp(localVel.z * 0.014, -0.05, 0.1) + lean2, dt);
    const cRoll = this.chestRoll.step(clamp(this.yawRate * 0.05, -0.1, 0.1) + (lifted && !quad ? swayed * 0.12 : 0), dt);
    const breathe = Math.sin(this.time * 1.5) * 0.012;

    hips.position.set(swayed + this.dot(this.shove, true) * 0.6, this.hipsBase + clamp(bob * 0.32, -0.45, 0.2) - drop - speed * 0.028, hipZ + this.dot(this.shove, false) * 0.6 + (n ? clamp(sz / n, -0.5, 0.5) * 0.12 : 0));
    hips.rotation.set(pitch, 0, roll, 'YXZ');

    // Turn the torso towards the target, up to what the waist allows.
    let yawGoal = 0;
    let pitchGoal = 0;
    if (this.aim && this.collapseTime < 0) {
      p.copy(this.aim).applyMatrix4(inverse).sub(hips.position);
      p.y -= 1.9;
      yawGoal = clamp(Math.atan2(p.x, p.z), -1.25, 1.25);
      pitchGoal = clamp(-Math.atan2(p.y, Math.hypot(p.x, p.z)), -0.3, 0.38);
    }
    const lag = 1 - Math.exp(-dt * 5.5);
    this.aimYaw += (yawGoal - this.aimYaw) * lag;
    this.aimPitch += (pitchGoal - this.aimPitch) * lag;
    this.aimWeight += ((this.aim && this.collapseTime < 0 ? 1 : 0) - this.aimWeight) * (1 - Math.exp(-dt * 7));
    const twist = n && lifted && !quad ? Math.sign(sx) * 0.045 * Math.min(1, speed) : 0;
    chest.rotation.set(cPitch + this.aimPitch * 0.7 + breathe, this.aimYaw + twist, cRoll, 'YXZ');

    if (this.collapseTime >= 0) this.poseCollapse(dt, hips, chest, quad);
  }

  /** Component of a world vector along the root's left (x) or forward (z) axis. */
  private dot(v: THREE.Vector3, left: boolean): number {
    const s = Math.sin(this.lastYaw);
    const c = Math.cos(this.lastYaw);
    return left ? v.x * c - v.z * s : v.x * s + v.z * c;
  }

  private poseCollapse(dt: number, hips: THREE.Object3D, chest: THREE.Object3D, quad: boolean): void {
    const t = (this.collapseTime += dt);
    const s = this.collapseSide;
    const shudder = Math.sin(t * 46) * 0.02 * (1 - ramp(t, 0.2, 0.7));
    // Falls accelerate, so each stage is a squared ramp cut off by its impact.
    const knees = Math.min(1, Math.pow(clamp((t - 0.3) / 0.6, 0, 1), 2.2));
    const fold = Math.min(1, Math.pow(clamp((t - 0.95) / 0.75, 0, 1), 2));
    const settle = Math.exp(-Math.max(0, t - 1.7) * 5) * Math.sin(Math.max(0, t - 1.7) * 18) * 0.04;
    const low = quad ? 1.05 : 1.42;
    hips.position.y = lerp(hips.position.y, low, knees) - fold * 0.16;
    hips.position.z += knees * 0.28;
    hips.rotation.x += knees * 0.1 + fold * 0.22 + shudder;
    hips.rotation.z += s * (knees * 0.05 + fold * 0.1);
    chest.rotation.x += knees * -0.08 + fold * (quad ? 0.22 : 0.72) + settle;
    chest.rotation.z += s * (fold * 0.24) + shudder;
    chest.rotation.y += s * fold * 0.22;
    this.legLimp = knees;
    if (this.collapseHit === 0 && t >= 0.9) this.hit(1.4);
    if (this.collapseHit === 1 && t >= 1.7) this.hit(2);
  }

  private hit(strength: number): void {
    this.collapseHit++;
    this.onEvent({ type: 'collapse', position: this.titan.root.getWorldPosition(new THREE.Vector3()), strength });
  }

  /** Two-bone IK from each hip to its planted ankle, solved in root space. */
  private solveLegs(): void {
    const { titan } = this;
    const hips = titan.node('hips');
    const inverse = titan.root.matrixWorld.clone().invert();
    const rootYaw = this.lastYaw;
    const ankles: THREE.Vector3[] = [];

    for (const l of this.legs) {
      const a = l.foot.clone().applyMatrix4(inverse);
      // Falling onto the knees drags the feet out behind.
      if (this.legs.length === 2) {
        a.z -= this.legLimp * 1.15;
        a.x += Math.sign(l.def.rest[0]) * this.legLimp * 0.15;
      } else {
        a.x *= 1 + this.legLimp * 0.22;
        a.z *= 1 + this.legLimp * 0.22;
      }
      a.y += l.def.ankle * (1 - this.legLimp * (this.legs.length === 2 ? 0.25 : 0));
      // The ankle rises as the heel peels off the ground.
      a.y += Math.abs(Math.sin(l.pitch)) * 0.42;
      ankles.push(a);
    }
    // Sink the hips rather than let a planted leg stretch past its length.
    hips.updateMatrix();
    let excess = 0;
    this.legs.forEach((l, i) => {
      const h = new THREE.Vector3(...l.def.hip).applyMatrix4(hips.matrix);
      const reach = (l.def.thighLen + l.def.shinLen) * 0.985;
      const flat = Math.hypot(h.x - ankles[i].x, h.z - ankles[i].z);
      const top = ankles[i].y + Math.sqrt(Math.max(0.05, reach * reach - flat * flat));
      if (l.mode !== 'stomp') excess = Math.max(excess, h.y - top);
    });
    hips.position.y -= excess;
    hips.updateMatrix();
    const hipsQ = new THREE.Quaternion().setFromEuler(hips.rotation);
    const hipsInv = hipsQ.clone().invert();

    this.legs.forEach((l, i) => {
      const { def } = l;
      const H = new THREE.Vector3(...def.hip).applyMatrix4(hips.matrix);
      const dir = ankles[i].clone().sub(H);
      const L1 = def.thighLen;
      const L2 = def.shinLen;
      const d = clamp(dir.length(), Math.abs(L1 - L2) + 0.05, (L1 + L2) * 0.999);
      dir.normalize();
      const along = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
      const off = Math.sqrt(Math.max(0, L1 * L1 - along * along));
      const pole = new THREE.Vector3(...def.pole).normalize();
      const perp = pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const K = H.clone().addScaledVector(dir, along).addScaledVector(perp, off);
      const front = perp.multiplyScalar(def.front);

      const thighQ = this.limbQuat(K.clone().sub(H), front);
      const shinQ = this.limbQuat(ankles[i].clone().sub(K), front);
      const footQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(l.pitch + (this.legs.length === 2 ? this.legLimp * 1.15 : 0), l.yaw - rootYaw, 0, 'YXZ'));
      titan.node(def.thigh).quaternion.copy(hipsInv).multiply(thighQ);
      titan.node(def.shin).quaternion.copy(thighQ).invert().multiply(shinQ);
      titan.node(def.foot).quaternion.copy(shinQ).invert().multiply(footQ);
    });
  }

  /** Orientation whose -y runs down the limb and whose +z leans towards `front`. */
  private limbQuat(limb: THREE.Vector3, front: THREE.Vector3): THREE.Quaternion {
    const y = limb.normalize().negate();
    const z = front.clone().addScaledVector(y, -front.dot(y)).normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  }

  private poseArms(dt: number): void {
    const { titan } = this;
    const { arms } = titan.blueprint;
    if (!arms.length) return;
    const inverse = titan.root.matrixWorld.clone().invert();
    const hips = titan.node('hips');
    const chest = titan.node('chest');
    hips.updateMatrix();
    chest.updateMatrix();
    const chestM = hips.matrix.clone().multiply(chest.matrix);
    const chestQ = new THREE.Quaternion().setFromRotationMatrix(chestM);
    const footZ = (side: string) => {
      const l = this.legs.find((q) => q.def.id === side);
      return l ? new THREE.Vector3().copy(l.foot).applyMatrix4(inverse).z : 0;
    };
    const limp = this.collapseTime >= 0 ? ramp(this.collapseTime, 0.15, 1.1) : 0;
    const kick = this.recoil.step(this.firing && this.spin > 0.8 ? 0.05 + 0.05 * Math.sin(this.time * 74) : 0, dt);

    for (const arm of arms) {
      const s = arm.side === 'L' ? 1 : -1;
      // Each arm swings against the leg on its own side.
      const swing = this.armSwing[arm.side].step(clamp(footZ(arm.side) * 0.3, -0.4, 0.4), dt);
      const w = arm.aims ? this.aimWeight * (1 - limp) : 0;
      const upper = titan.node(arm.upper);
      const fore = titan.node(arm.fore);
      const guard = this.brace ? 0.25 : 0;
      const relaxed = new THREE.Euler(0.16 + swing - guard - chest.rotation.x * 0.6, 0, s * 0.2, 'YXZ');
      const raised = new THREE.Euler(0.42, 0, s * 0.3, 'YXZ');
      upper.quaternion.setFromEuler(relaxed).slerp(new THREE.Quaternion().setFromEuler(raised), w);
      const bend = REST_BEND[arm.kind];
      const rest = new THREE.Quaternion().setFromEuler(new THREE.Euler(bend + Math.min(0, swing) * 0.6 - guard, 0, s * -0.16, 'YXZ'));
      if (w > 0.001 && this.aim) {
        const m = chestM.clone().multiply(new THREE.Matrix4().compose(upper.position, upper.quaternion, new THREE.Vector3(1, 1, 1)));
        const elbow = new THREE.Vector3(0, fore.position.y, 0).applyMatrix4(m);
        const dir = this.aim.clone().applyMatrix4(inverse).sub(elbow).normalize();
        // Do not let the weapon fold back through the body.
        const flat = new THREE.Vector3(0, 0, 1).applyQuaternion(chestQ);
        if (dir.dot(flat) < 0.2) dir.addScaledVector(flat, 0.2 - dir.dot(flat)).normalize();
        const want = this.limbQuat(dir.clone(), UP);
        const local = chestQ.clone().multiply(upper.quaternion).invert().multiply(want);
        rest.slerp(local, w);
      }
      fore.quaternion.copy(rest);
      if (limp > 0) this.dropArm(arm, s, limp, chestM, chestQ, upper, fore);
      if (arm.spin) fore.rotateX(-kick * 0.5);
      if (arm.pauldron) {
        const raise = clamp(-relaxed.x * 0.3, -0.12, 0.2) * (1 - w) + 0.05 * w;
        titan.node(arm.pauldron).rotation.set(-raise, 0, s * (0.03 * w - limp * 0.18));
      }
      this.poseSpin(arm, dt);
    }
  }

  /** Lets a dead arm fall until its elbow and weapon lie on the ground instead of under it. */
  private dropArm(arm: ArmDef, s: number, limp: number, chestM: THREE.Matrix4, chestQ: THREE.Quaternion, upper: THREE.Object3D, fore: THREE.Object3D): void {
    const lie = (y: number, length: number, clear: number, out: number): THREE.Vector3 => {
      const down = clamp((y - clear) / length, -0.3, 1);
      return new THREE.Vector3(s * out, 0, 1).normalize().multiplyScalar(Math.sqrt(1 - down * down)).setY(-down);
    };
    const front = new THREE.Vector3(0, 1, 0.3);
    const shoulder = upper.position.clone().applyMatrix4(chestM);
    const L1 = -fore.position.y;
    const upperQ = this.limbQuat(lie(shoulder.y, L1, 0.75, 0.9), front);
    upper.quaternion.slerp(chestQ.clone().invert().multiply(upperQ), limp);
    const worldQ = chestQ.clone().multiply(upper.quaternion);
    const elbow = new THREE.Vector3(0, -L1, 0).applyQuaternion(worldQ).add(shoulder);
    const reach = -this.titan.blueprint.sockets.find((q) => q.name === `muzzle${arm.side}`).pos[1];
    const foreQ = this.limbQuat(lie(elbow.y, reach, 0.6, 0.35), front);
    fore.quaternion.slerp(worldQ.invert().multiply(foreQ), limp);
  }

  private poseSpin(arm: ArmDef, dt: number): void {
    if (!arm.spin) return;
    // Slow to start, slower to stop.
    this.spin = clamp(this.spin + (this.firing ? dt / 0.9 : -dt / 1.8), 0, 1);
    this.spinAngle += smooth(this.spin) * 24 * dt;
    this.titan.node(arm.spin).rotation.y = this.spinAngle;
  }

  private poseDetails(dt: number): void {
    const { titan } = this;
    const open = this.hatchSpring.step(this.hatch, dt);
    const hatchDef = titan.blueprint.nodes.find((n) => n.name === 'hatch');
    titan.node('hatch').rotation.x = hatchDef.rot[0] - clamp(open, -0.03, 1.12) * 1.75;
    if (titan.isAttached('pilot')) {
      // The pilot braces against the ride and looks where the titan aims.
      titan.node('pilot').rotation.set(-this.chestPitch.x * 0.35 + clamp(this.chestPitch.v * 0.04, -0.2, 0.2), 0, -this.chestRoll.x * 0.6);
      titan.node('pilotHead').rotation.set(this.collapseTime >= 0 ? 0.5 * ramp(this.collapseTime, 0.9, 1.4) : -open * 0.25, clamp(this.aimYaw * 0.4, -0.5, 0.5), 0);
    }
  }

  private aimPistons(): void {
    const { titan } = this;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const inv = new THREE.Matrix4();
    for (const p of titan.blueprint.pistons) {
      const sleeve = titan.node(p.sleeve);
      const rod = titan.node(p.rod);
      a.setFromMatrixPosition(sleeve.matrixWorld);
      b.setFromMatrixPosition(rod.matrixWorld);
      const local = (o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) => {
        const dir = to.clone().sub(from).transformDirection(inv.copy(o.parent.matrixWorld).invert());
        o.quaternion.setFromUnitVectors(DOWN, dir);
        o.updateMatrixWorld(true);
      };
      local(sleeve, a, b);
      local(rod, b, a);
    }
  }
}
