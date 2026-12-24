import * as THREE from 'three';
import { ACTIONS, AIM_UPPER, BLOCK, CLAW, DRAWN, REST, type ArmPose, type Dir, type Key, type KeyedAction, type TitanAction } from './poses';
import type { Titan } from './titan';
import type { ArmDef, ArmKind, LegDef } from './types';

/**
 * Something the body did that effects and sound want to hear about. The object
 * is only valid during the call; copy `position` if you keep it.
 */
export type TitanEvent =
  | { type: 'footfall'; leg: string; position: THREE.Vector3; strength: number }
  | { type: 'stomp'; leg: string; position: THREE.Vector3; strength: number }
  | { type: 'collapse'; position: THREE.Vector3; strength: number }
  /** A punch, blade, lunge or shield connects. */
  | { type: 'strike'; position: THREE.Vector3; strength: number }
  /** Back on the ground after being airborne. */
  | { type: 'slam'; position: THREE.Vector3; strength: number }
  /** A missile or bomb leaves. `direction` is unit length. */
  | { type: 'launch'; position: THREE.Vector3; direction: THREE.Vector3; strength: number }
  /** The thrown pilot has hit the ground and left this model. */
  | { type: 'pilotGone'; position: THREE.Vector3; strength: number };

/** Damped spring, stepped semi-implicitly. */
export class Spring {
  x = 0;
  v = 0;
  constructor(private readonly hz: number, private readonly damping: number) {}
  step(target: number, dt: number): number {
    const w = this.hz * Math.PI * 2;
    this.v += (w * w * (target - this.x) - 2 * this.damping * w * this.v) * dt;
    return (this.x += this.v * dt);
  }
}

interface BonePose { at: THREE.Vector3; turn: THREE.Quaternion }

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
  /** Scratch: the ankle target in root space. */
  ankle: THREE.Vector3;
}

interface ArmState {
  def: ArmDef;
  s: 1 | -1;
  upper: THREE.Bone;
  fore: THREE.Bone;
  spin: THREE.Bone | null;
  pauldron: THREE.Bone | null;
  swing: Spring;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const ramp = (x: number, a: number, b: number) => smooth(clamp((x - a) / (b - a), 0, 1));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

const DOWN = new THREE.Vector3(0, -1, 0);
const STOMP_RAISE = 0.42;
const STOMP_SLAM = 0.13;
const STOMP_RECOVER = 0.55;
const THROW_SECONDS = 1.25;
/** Order a four-legged titan moves its feet in when walking slowly. */
const CRAWL = [0, 3, 1, 2];
/** Which arm a melee action prefers. */
const FISTS: ArmKind[] = ['fist', 'talon', 'claw', 'bracer', 'shield'];

// Scratch space. Nothing here survives a call, so every titan can share it.
const v0 = new THREE.Vector3();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const v4 = new THREE.Vector3();
const hipAt = new THREE.Vector3();
const knee = new THREE.Vector3();
const poleDir = new THREE.Vector3();
const q0 = new THREE.Quaternion();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();
const q3Hold = new THREE.Quaternion();
const q4Hold = new THREE.Quaternion();
const thighQ = new THREE.Quaternion();
const shinQ = new THREE.Quaternion();
const hipsInv = new THREE.Quaternion();
const chestQ = new THREE.Quaternion();
const m0 = new THREE.Matrix4();
const mBasis = new THREE.Matrix4();
const rootInv = new THREE.Matrix4();
const chestM = new THREE.Matrix4();
const euler = new THREE.Euler();
const ONE = new THREE.Vector3(1, 1, 1);
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);

/** Orientation whose -y runs down `dir` and whose +z leans towards `front`. */
function limbQuat(dir: THREE.Vector3, front: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  const y = v3.copy(dir).normalize().negate();
  const z = v4.copy(front).addScaledVector(y, -front.dot(y)).normalize();
  const x = v2.crossVectors(y, z);
  return out.setFromRotationMatrix(mBasis.makeBasis(x, y, z));
}

/** Same for a limb in chest space, choosing a front that never lines up with it. */
function aimLimb(dir: THREE.Vector3, roll: number, out: THREE.Quaternion): THREE.Quaternion {
  v1.set(0, dir.z, dir.x * dir.x - dir.y + 1e-4);
  limbQuat(dir, v1, out);
  return roll ? out.multiply(q3.setFromAxisAngle(AXIS_Y, roll)) : out;
}

const set = (out: THREE.Vector3, d: Dir, s: number) => out.set(d[0] * s, d[1], d[2]).normalize();

/**
 * Procedural motion for one titan. Move and turn `titan.root`, then call
 * `update(dt)` once per frame: speed is read from the root, feet stay planted in
 * the world until a step carries them, and a root held above the ground counts
 * as airborne. Nothing here allocates per frame.
 */
export class TitanAnimator {
  /** World-space point to look and shoot at, or null to relax. */
  aim: THREE.Vector3 | null = null;
  /** 0 shut, 1 fully raised. Ignored once the hatch is ripped off. */
  hatch = 0;
  /** Spins the cannon up, lights the flamethrowers and crackles the coils. */
  firing = false;
  /** Lowers the stance: typing a code, or bracing a railgun shot. */
  brace = false;
  /** Shield held in front. */
  block = false;
  /** Head down behind the shield; move the root quickly to go with it. */
  charge = false;
  /** The leg it can hardly stand on, by its place in the rig: 0 left, 1 right. Null walks normally. */
  lame: number | null = null;
  /** Staggered: down on one knee until cleared. */
  kneeling = false;
  /** Somebody hangs on its hatch: null, or how desperate it is to be rid of them, 0..1. It shudders, then swings, then stands up and claws at them, then coils to throw. */
  struggle: number | null = null;
  /**
   * They hang somewhere else than on the hatch, so its arms leave them alone and never cross their view: on one shoulder it
   * keeps that arm down behind it, on its chest or knees it throws both up, and over a knee it rears back, or its belly would
   * hang between them and the part. 'top' reaches ahead, away from its back. It does not coil: that would drive the part into them.
   */
  heldAt: 'L' | 'R' | 'core' | 'legs' | 'top' | null = null;
  /** 1 fights with its whole body, less only moves less. */
  vigour = 1;
  /** Ground height at a world position. */
  ground: (x: number, z: number) => number = () => 0;
  onEvent: (e: TitanEvent) => void = () => {};

  /** 0..1, how fast the barrels turn. Fire once it passes about 0.8. */
  spin = 0;

  /** Metres of world to one of its own: a boss drawn larger lifts its feet higher and takes its time. */
  private size = 1;
  private readonly legs: LegState[];
  private readonly arms: ArmState[];
  private readonly quad: boolean;
  private readonly hipsBase: number;
  private readonly hips: THREE.Bone;
  private readonly chest: THREE.Bone;
  private started = false;
  private time = 0;
  private readonly lastPos = new THREE.Vector3();
  private lastYaw = 0;
  private readonly velocity = new THREE.Vector3();
  private yawRate = 0;
  private lastGroup = 1;
  private crawlStep = 0;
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
  private kneel = 0;
  private kneelDown = false;
  private guard = 0;
  /** The fight with whoever is on the hatch: how hard it goes on, where in its swing it is, how far it is up off its knee, and how much a blow has just taken out of it. */
  private fight = 0;
  private wrestle = 0;
  private up = 0;
  private spent = 0;
  private buckTime = -1;
  private readonly heave = { yaw: 0, pitch: 0, roll: 0, x: 0, drop: 0, claw: 0 };
  /** 0..1, how much it limps, and on which leg. */
  private hurt = 0;
  private hurtLeg = 0;
  private fireGlow = 0;
  private jet = 0;
  private airborne = 0;
  private fallSpeed = 0;
  private lastY = 0;

  private current: TitanAction | null = null;
  private actionTime = 0;
  private actionSeconds = 1;
  private struck = false;
  private launched = 0;
  /** Muzzle blast left on each missile rack, 0..1. */
  private blastL = 0;
  private blastR = 0;
  private working: ArmState | null = null;
  private fireSide = 0;
  private readonly actW = { w: 0, yaw: 0, pitch: 0, drop: 0, fwd: 0 };
  private keyFrom: Key | null = null;
  private keyTo: Key | null = null;
  private keyMix = 0;

  private readonly arcs: THREE.Bone[];

  private limp: { from: BonePose[]; to: BonePose[] } | null = null;

  private readonly pilotHome = new THREE.Vector3();
  private readonly pilotStart = new THREE.Vector3();
  private readonly pilotLand = new THREE.Vector3();

  private readonly dip = new Spring(2.1, 0.42);
  private readonly pitch = new Spring(1.5, 0.45);
  private readonly roll = new Spring(1.4, 0.45);
  private readonly sway = new Spring(1.6, 0.8);
  private readonly sag = new Spring(2.2, 0.6);
  private readonly surge = new Spring(1.6, 0.8);
  private readonly chestPitch = new Spring(1.9, 0.4);
  private readonly chestRoll = new Spring(1.7, 0.4);
  private readonly hatchSpring = new Spring(2.6, 0.5);
  private readonly recoil = new Spring(5, 0.4);
  private readonly rackTilt = new Spring(2.4, 0.6);
  private readonly rackKick = new Spring(6, 0.35);

  constructor(private readonly titan: Titan) {
    const { blueprint, recipe } = titan;
    this.hipsBase = recipe.stance.hipHeight;
    this.hips = titan.node('hips');
    this.chest = titan.node('chest');
    this.legs = blueprint.legs.map((def) => ({
      def, foot: new THREE.Vector3(), yaw: 0, pitch: 0, from: new THREE.Vector3(), fromYaw: 0, t: 0, dur: 0, lift: 0,
      mode: 'planted' as const, ankle: new THREE.Vector3(),
    }));
    this.arcs = [...titan.nodes].filter(([name]) => name.startsWith('arcs')).map(([, bone]) => bone);
    this.quad = this.legs.length > 2;
    this.arms = blueprint.arms.map((def) => ({
      def,
      s: def.side === 'L' ? 1 : -1,
      upper: titan.node(def.upper),
      fore: titan.node(def.fore),
      spin: def.spin ? titan.node(def.spin) : null,
      pauldron: def.pauldron ? titan.node(def.pauldron) : null,
      swing: new Spring(1.3, def.side === 'L' ? 0.5 : 0.6),
    }));
  }

  get collapsed(): boolean {
    return this.collapseTime > 2.6;
  }

  /** Too occupied to start a stomp. */
  get busy(): boolean {
    return this.stompTime >= 0 || this.collapseTime >= 0 || this.kneel > 0.05;
  }

  /** How far the torso is tipped to its left by a fight on its hatch, in radians. */
  get lean(): number {
    return this.heave.roll;
  }

  /** The action playing now, or null. */
  get action(): TitanAction | null {
    return this.current;
  }

  /**
   * Play a one-off action, stretched to `seconds` if given. Melee actions use
   * the arm that suits them; a titan with no arms stamps with a front leg.
   */
  play(action: TitanAction, seconds?: number): void {
    // A pilot in mid-air has to land before anything else starts.
    if (this.collapseTime >= 0 || this.current === 'throwPilot') return;
    if (!this.arms.length && (action === 'punch' || action === 'swing' || action === 'lunge' || action === 'bash')) {
      this.stomp();
      return;
    }
    if (action === 'fire') {
      this.fire();
      return;
    }
    this.current = action;
    this.actionTime = 0;
    this.struck = false;
    this.launched = 0;
    this.actionSeconds = seconds ?? (action === 'shake' ? 1.3 : action === 'throwPilot' ? THROW_SECONDS : ACTIONS[action].seconds);
    this.working = this.pickArm(action);
    if (action === 'throwPilot') this.startThrow();
  }

  /** One shot's kick: railgun, shotgun, a lobbed bomb or a single missile. */
  private fire(): void {
    let arm: ArmState | null = null;
    let seen = 0;
    for (const a of this.arms) if (a.def.aims) seen++;
    if (seen) {
      let k = this.fireSide++ % seen;
      for (const a of this.arms) if (a.def.aims && k-- === 0) arm = a;
    }
    this.recoil.v += 14;
    this.chestPitch.v -= 2.4;
    this.dip.v -= 0.8;
    const yaw = this.titan.root.rotation.y;
    this.shove.x -= Math.sin(yaw) * 0.22;
    this.shove.z -= Math.cos(yaw) * 0.22;
    if (arm && arm.def.kind === 'bombs') this.launchFrom(this.titan.sockets.get(arm.def.side === 'L' ? 'muzzleL' : 'muzzleR'), 0, 0);
    else if (!arm) this.launchRack();
  }

  private pickArm(action: TitanAction): ArmState | null {
    const want: ArmKind[] = action === 'swing' || action === 'lunge' ? ['blade', ...FISTS] : action === 'bash' ? ['shield', ...FISTS] : FISTS;
    for (const kind of want) {
      for (const a of this.arms) if (a.def.kind === kind) return a;
    }
    return this.arms[0] ?? null;
  }

  /** Raise the leg nearest `at` (or the right one) and drive it into the ground. */
  stomp(at?: THREE.Vector3): void {
    if (this.busy) return;
    this.stompTime = 0;
    let pick = this.legs[this.quad ? 0 : 1];
    if (at) for (const l of this.legs) if (l.foot.distanceToSquared(at) < pick.foot.distanceToSquared(at)) pick = l;
    this.stompLeg = pick;
    // Whatever was mid-step has to be down before this leg leaves the ground.
    for (const l of this.legs) if (l.mode === 'step') this.land(l, 0.4);
    pick.mode = 'stomp';
    pick.t = 0;
    pick.dur = STOMP_RAISE + STOMP_SLAM;
    pick.fromYaw = pick.yaw;
    pick.from.copy(pick.foot);
  }

  /** Something in it gave way: it jerks, and for a beat it has no strength. */
  jerk(strength = 1): void {
    const side = this.wrestle % 2 > 1 ? 1 : -1;
    this.spent = 1;
    this.chestPitch.v += 2.6 * strength;
    this.chestRoll.v += side * 2.4 * strength;
    this.dip.v -= 2.2 * strength;
  }

  /** Throws off whoever hangs on it, with everything it has. */
  buck(): void {
    this.buckTime = 0;
    this.dip.v += 3;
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
    for (const a of this.arms) a.swing.v += (a.s > 0 ? 4 : 3) * strength;
    this.shove.addScaledVector(direction, 0.75 * strength);
    this.dwell = 0;
  }

  /** Death: knees go, then the torso pitches over them. */
  collapse(): void {
    if (this.collapseTime >= 0) return;
    if (this.current === 'throwPilot') this.finishThrow();
    this.collapseTime = 0;
    this.stompTime = -1;
    this.stompLeg = null;
    this.current = null;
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
    this.stepAction(dt);
    this.stepAirborne(dt);
    this.stepLegs(dt);
    this.stepStruggle(dt);
    this.poseBody(dt);
    this.solveLegs();
    this.poseArms(dt);
    this.poseDetails(dt);
    this.titan.root.updateMatrixWorld(true);
    this.aimPistons();
    if (this.current === 'throwPilot') this.posePilotThrow();
  }

  /**
   * For a body that is tipped over whole, instead of `update`: eases it, as `k` goes from 0 to 1, out of
   * whatever it was doing and into its standing rest. A wreck then always lies the same way, and boxes
   * measured once fit it. Leaves the root alone.
   */
  lay(k: number): void {
    const { titan } = this, { root } = titan, bones = [...titan.nodes.values()];
    if (!this.limp) {
      const pose = () => bones.map((b) => ({ at: b.position.clone(), turn: b.quaternion.clone() }));
      const from = pose(), at = root.position.clone(), turn = root.quaternion.clone(), scale = root.scale.clone(), parent = root.parent;
      root.removeFromParent();
      root.position.set(0, 0, 0);
      root.quaternion.identity();
      root.scale.setScalar(1);
      // An animator that has never done anything knows how this body stands.
      const calm = new TitanAnimator(titan);
      for (let i = 0; i < 60; i++) calm.update(1 / 60);
      this.limp = { from, to: pose() };
      parent?.add(root);
      root.position.copy(at);
      root.quaternion.copy(turn);
      root.scale.copy(scale);
    }
    const { from, to } = this.limp, t = smooth(clamp(k, 0, 1));
    bones.forEach((b, i) => {
      b.position.lerpVectors(from[i].at, to[i].at, t);
      b.quaternion.slerpQuaternions(from[i].turn, to[i].turn, t);
    });
  }

  /** Put every foot at rest under the body; call after teleporting the root. */
  settle(): void {
    this.titan.root.updateWorldMatrix(true, false);
    this.started = true;
    this.lastPos.setFromMatrixPosition(this.titan.root.matrixWorld);
    this.lastY = this.lastPos.y;
    this.lastYaw = this.titan.root.rotation.y;
    this.velocity.set(0, 0, 0);
    this.airborne = 0;
    this.fallSpeed = 0;
    for (const l of this.legs) {
      this.home(l, l.foot);
      l.yaw = this.lastYaw + l.def.yaw;
      l.mode = 'planted';
      l.pitch = 0;
    }
  }

  private home(l: LegState, out: THREE.Vector3): THREE.Vector3 {
    out.fromArray(l.def.rest).applyMatrix4(this.titan.root.matrixWorld).add(this.shove);
    out.y = this.ground(out.x, out.z);
    return out;
  }

  private readRoot(dt: number): void {
    this.size = this.titan.root.scale.y;
    const p = v0.setFromMatrixPosition(this.titan.root.matrixWorld);
    const v = v1.copy(p).sub(this.lastPos).divideScalar(dt).setY(0);
    this.velocity.lerp(v, damp(12, dt));
    const yaw = this.titan.root.rotation.y;
    this.yawRate = lerp(this.yawRate, wrap(yaw - this.lastYaw) / dt, damp(10, dt));
    this.lastPos.copy(p);
    this.lastYaw = yaw;
    this.shove.multiplyScalar(Math.exp(-dt * 1.4));
  }

  private emitAt(type: 'footfall' | 'stomp', leg: string, position: THREE.Vector3, strength: number): void {
    this.onEvent({ type, leg, position, strength });
  }

  private land(l: LegState, strength: number): void {
    const wasStomp = l.mode === 'stomp';
    l.mode = 'planted';
    l.pitch = 0;
    l.foot.y = this.ground(l.foot.x, l.foot.z);
    this.dip.v -= wasStomp ? 3.4 : (0.55 + 0.9 * strength) * (this.quad ? 0.4 : 1);
    this.pitch.v += wasStomp ? 0.7 : 0.1 * strength;
    this.chestPitch.v += wasStomp ? 1.5 : 0.28 * strength;
    this.roll.v += (l.def.rest[0] > 0 ? -1 : 1) * 0.22 * strength;
    this.emitAt(wasStomp ? 'stomp' : 'footfall', l.def.id, l.foot, strength);
  }

  // ---------------------------------------------------------------- actions

  private stepAction(dt: number): void {
    const a = this.actW;
    a.w = a.yaw = a.pitch = a.drop = a.fwd = 0;
    this.keyFrom = this.keyTo = null;
    const name = this.current;
    if (!name) return;
    const before = this.actionTime / this.actionSeconds;
    this.actionTime += dt;
    const t = Math.min(1, this.actionTime / this.actionSeconds);

    if (name === 'shake') {
      // Whip the torso back and forth to throw climbers off.
      const env = Math.sin(Math.PI * t) ** 0.6;
      const beat = this.actionTime * 17;
      a.w = env;
      a.yaw = Math.sin(beat) * 0.8;
      a.pitch = Math.sin(beat * 2) * 0.12 + 0.08;
      a.drop = 0.28;
      a.fwd = Math.cos(beat) * 0.18;
    } else if (name === 'throwPilot') {
      a.w = 0;
      a.pitch = 0;
      if (before < 0.12 && t >= 0.12) {
        this.chestPitch.v -= 2.2;
        this.dip.v -= 1.2;
        this.shove.x -= Math.sin(this.lastYaw) * 0.2;
        this.shove.z -= Math.cos(this.lastYaw) * 0.2;
      }
    } else if (name !== 'fire') {
      const def = ACTIONS[name];
      let i = 0;
      while (i < def.keys.length - 2 && def.keys[i + 1].t <= t) i++;
      const from = (this.keyFrom = def.keys[i]);
      const to = (this.keyTo = def.keys[i + 1]);
      let k = clamp((t - from.t) / (to.t - from.t), 0, 1);
      // Blows accelerate into their target; everything else eases.
      k = def.strike !== undefined && to.t === def.strike ? k * k * k : smooth(k);
      this.keyMix = k;
      a.w = lerp(from.w, to.w, k);
      a.yaw = lerp(from.yaw, to.yaw, k);
      a.pitch = lerp(from.pitch, to.pitch, k);
      a.drop = lerp(from.drop, to.drop, k);
      a.fwd = lerp(from.fwd, to.fwd, k);
      if (def.strike !== undefined && !this.struck && t >= def.strike) this.strike();
      if (name === 'salvo') while (this.launched < 12 && t >= 0.22 + this.launched * 0.045) this.launchRack();
    }
    if (this.actionTime >= this.actionSeconds) {
      if (name === 'throwPilot') this.finishThrow();
      this.current = null;
    }
  }

  private strike(): void {
    this.struck = true;
    const arm = this.working;
    if (!arm) return;
    const at = this.titan.sockets.get(arm.def.side === 'L' ? 'muzzleL' : 'muzzleR').getWorldPosition(v0);
    this.chestPitch.v += 1.4;
    this.dip.v -= 1;
    this.onEvent({ type: 'strike', position: at, strength: 1 });
  }

  private launchFrom(socket: THREE.Object3D, dx: number, dy: number): void {
    const position = v0.set(dx, dy, 0).applyMatrix4(socket.matrixWorld);
    const direction = socket.name.startsWith('socket:muzzle') ? v1.set(0, -1, 0) : v1.set(0, 0, 1);
    this.onEvent({ type: 'launch', position, direction: direction.transformDirection(socket.matrixWorld), strength: 1 });
  }

  /** Next missile, alternating racks and walking across their tubes. */
  private launchRack(): void {
    const n = this.launched++;
    const rack = this.titan.sockets.get(n % 2 ? 'rackR' : 'rackL');
    if (!rack) return;
    const tube = (n * 4) % 9;
    this.launchFrom(rack, ((tube % 3) - 1) * 0.4, (Math.floor(tube / 3) - 1) * 0.38);
    this.rackKick.v += 2.2;
    if (n % 2) this.blastR = 1;
    else this.blastL = 1;
    this.chestPitch.v -= 0.35;
    this.dip.v -= 0.22;
  }

  private stepAirborne(dt: number): void {
    const p = this.lastPos;
    const height = p.y - this.ground(p.x, p.z);
    const rise = (p.y - this.lastY) / dt;
    this.lastY = p.y;
    if (height > 0.25) {
      this.airborne = Math.min(1, this.airborne + dt * 6);
      this.fallSpeed = Math.max(this.fallSpeed, -rise);
    } else if (this.airborne > 0) {
      const strength = clamp(this.fallSpeed / 7, 0.6, 2.5);
      this.airborne = 0;
      this.fallSpeed = 0;
      for (const l of this.legs) {
        this.home(l, l.foot);
        l.mode = 'planted';
        l.pitch = 0;
      }
      this.dip.v -= 2.4 * strength;
      this.chestPitch.v += 1.2 * strength;
      if (this.current !== 'throwPilot') this.play('land');
      this.onEvent({ type: 'slam', position: p, strength });
    }
    const thrust = this.airborne > 0 ? (rise > -1 ? 1 : 0.55) : this.current === 'leap' ? ramp(this.actionTime / this.actionSeconds, 0.3, 0.8) : 0;
    this.jet = lerp(this.jet, thrust, damp(18, dt));
  }

  // ---------------------------------------------------------------- legs

  private stepLegs(dt: number): void {
    if (this.airborne > 0) {
      // Feet hang tucked under the body until it comes down.
      for (const l of this.legs) {
        this.home(l, v0);
        v0.y = this.lastPos.y + (l.def.hang ?? (this.quad ? 0.5 : l.def.rest[0] > 0 ? 0.95 : 0.35)) * this.size;
        l.foot.lerp(v0, damp(9 + this.airborne * 20, dt));
        l.foot.y = Math.max(l.foot.y, v0.y * this.airborne);
        l.yaw = this.lastYaw + l.def.yaw;
        l.pitch = 0.5 * this.airborne;
        l.mode = 'planted';
      }
      return;
    }
    const { size } = this;
    const speed = this.velocity.length() / size;
    const crawl = this.quad && speed < 2.6;
    const stepTime = this.quad ? clamp((crawl ? 0.34 : 0.4) - speed * 0.032, 0.17, 0.34) : clamp(0.66 - speed * 0.062, 0.24, 0.62) * Math.sqrt(size);
    const rest = crawl ? 0.03 : clamp(0.16 - speed * 0.02, 0.05, 0.16);

    for (const l of this.legs) {
      if (l.mode === 'planted') continue;
      l.t = Math.min(1, l.t + dt / l.dur);
      const home = this.home(l, v0);
      const targetYaw = this.lastYaw + l.def.yaw + this.yawRate * 0.2;
      if (l.mode === 'step') {
        // Aim for where the hip will be halfway through the coming stance.
        home.addScaledVector(this.velocity, (1 - l.t) * l.dur + (crawl ? l.dur * 1.6 : (l.dur + rest) * 0.5));
        const k = smooth(clamp(l.t / 0.86, 0, 1));
        l.foot.lerpVectors(l.from, home, k);
        // Slow lift, long hang, hard drop: that is what makes it weigh something.
        const arc = l.t < 0.5 ? smooth(l.t / 0.5) : 1 - Math.pow((l.t - 0.5) / 0.5, 3);
        l.foot.y = lerp(l.from.y, this.ground(home.x, home.z), k) + arc * l.lift;
        if (this.quad) {
          // Spider legs swing outwards as they rise.
          const out = v1.set(home.x - this.lastPos.x, 0, home.z - this.lastPos.z).normalize();
          l.foot.addScaledVector(out, Math.sin(Math.PI * l.t) * 0.3);
        }
        l.pitch = l.t < 0.3 ? 0.6 * smooth(l.t / 0.3) : lerp(0.6, -0.2, smooth(clamp((l.t - 0.3) / 0.45, 0, 1))) * (l.t > 0.85 ? (1 - l.t) / 0.15 : 1);
      } else {
        const s = l.t * l.dur;
        const fwd = v1.set(Math.sin(this.lastYaw), 0, Math.cos(this.lastYaw));
        const up = ramp(s, 0, STOMP_RAISE * 0.8);
        const slam = clamp((s - STOMP_RAISE) / STOMP_SLAM, 0, 1);
        home.addScaledVector(fwd, (this.quad ? 0.8 : 0.55) * size);
        l.foot.lerpVectors(l.from, home, up);
        l.foot.y = this.ground(home.x, home.z) + (this.quad ? 2.1 : 1.35) * size * up * (1 - slam * slam);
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
    if (this.collapseTime >= 0 || this.kneeling || this.kneel > 0.1) return;
    // At a run the next foot leaves before the last one is down.
    const overlap = speed > 4.5 ? 0.6 : 1;
    for (const l of this.legs) if (l.mode !== 'planted' && l.t < overlap) return;
    this.dwell -= dt;
    if (this.dwell > 0) return;

    if (crawl) {
      // One leg at a time, the other three holding the body up.
      for (let i = 0; i < 4; i++) {
        const l = this.legs[CRAWL[(this.crawlStep + i) % 4]];
        if (this.drift(l) > (speed > 0.3 ? 0.14 : 0.35)) {
          this.crawlStep = (this.crawlStep + i + 1) % 4;
          this.lift(l, stepTime, 0.62);
          return;
        }
      }
      return;
    }
    // Step the group that has drifted furthest; keep alternating while moving.
    let drift0 = 0;
    let drift1 = 0;
    for (const l of this.legs) {
      const d = this.drift(l);
      if (l.def.group === 0) drift0 = Math.max(drift0, d);
      else drift1 = Math.max(drift1, d);
    }
    const other = 1 - this.lastGroup;
    const moving = speed > 0.4;
    let pick = -1;
    if ((other ? drift1 : drift0) > (moving ? 0.12 : 0.3)) pick = other;
    else if ((this.lastGroup ? drift1 : drift0) > (moving ? 1.1 : 0.3)) pick = this.lastGroup;
    if (pick < 0) return;
    this.lastGroup = pick;
    for (const l of this.legs) if (l.def.group === pick && l.mode === 'planted') this.lift(l, stepTime, clamp(0.32 + speed * 0.07, 0.32, 0.7) * size);
  }

  private drift(l: LegState): number {
    const home = this.home(l, v0);
    return Math.hypot(l.foot.x - home.x, l.foot.z - home.z) / this.size + Math.abs(wrap(l.yaw - this.lastYaw - l.def.yaw)) * 0.8;
  }

  private lift(l: LegState, seconds: number, height: number): void {
    // The bad leg barely clears the ground, and the good one hurries to take the weight off it.
    const bad = l === this.legs[this.hurtLeg];
    l.mode = 'step';
    l.t = 0;
    l.dur = seconds * (1 + this.hurt * (bad ? 0.12 : -0.22));
    l.lift = height * (1 - (bad ? 0.5 * this.hurt : 0));
    l.from.copy(l.foot);
    l.fromYaw = l.yaw;
  }

  // ---------------------------------------------------------------- body

  /** What the fight against whoever is on its hatch does to the pose. */
  private stepStruggle(dt: number): void {
    const h = this.heave, on = this.struggle !== null && this.collapseTime < 0, hard = on ? this.struggle : 0;
    this.spent = Math.max(0, this.spent - dt / 0.45);
    const might = this.vigour * (1 - 0.8 * smooth(this.spent));
    this.fight = lerp(this.fight, on ? might : 0, damp(on ? 14 : 5, dt));
    this.up = lerp(this.up, on ? ramp(hard, 0.52, 0.72) * (0.35 + 0.65 * might) * 0.8 : 0, damp(on ? 9 : 5, dt));
    h.yaw = h.pitch = h.roll = h.x = h.drop = 0;
    h.claw = lerp(h.claw, on && !this.heldAt ? ramp(hard, 0.5, 0.64) * (0.4 + 0.6 * might) : 0, damp(8, dt));
    if (this.fight > 0.002) {
      // Faster and wider the less time is left. A slow swing carries the weight, a quick one the anger.
      this.wrestle += dt * (4.4 + 4.2 * hard);
      const f = this.fight, beat = this.wrestle, swing = ramp(hard, 0.12, 0.42) * f, coil = this.heldAt ? 0 : ramp(hard, 0.9, 1) * f, tremble = (0.35 + 0.65 * ramp(hard, 0, 0.3)) * f;
      h.yaw = Math.sin(beat) * 0.5 * swing;
      h.roll = Math.sin(beat - 0.5) * 0.24 * swing + Math.sin(this.time * 57) * 0.022 * tremble;
      h.pitch = Math.sin(beat * 2 + 0.6) * 0.1 * swing + Math.sin(this.time * 71) * 0.02 * tremble;
      h.x = Math.sin(beat - 0.3) * 0.3 * swing + Math.sin(this.time * 63) * 0.02 * tremble;
      // Gathers itself for the throw.
      h.yaw = lerp(h.yaw, -0.6, coil);
      h.pitch = lerp(h.pitch, 0.34, coil);
      h.drop = 0.4 * coil;
      if (this.heldAt === 'legs') { h.pitch -= 0.42 * f; h.drop -= 0.12 * f; }
    }
    if (this.buckTime >= 0) {
      const t = (this.buckTime += dt), v = this.vigour, whip = ramp(t, 0, 0.17), back = 1 - ramp(t, 0.42, 1.05);
      h.yaw += lerp(-0.6, 1.05, whip) * back * v;
      h.pitch += lerp(0.34, -0.5, whip) * back * v;
      h.roll += lerp(0, -0.24, whip) * back * v;
      h.drop += lerp(0.4, -0.12, whip) * back * v;
      if (!this.heldAt) h.claw = Math.max(h.claw, back);
      this.up = Math.max(this.up, 0.8 * back);
      if (t > 1.05) this.buckTime = -1;
    }
  }

  private poseBody(dt: number): void {
    const { hips, chest, quad, heave } = this;
    const { lean } = this.titan.recipe.stance;
    const act = this.actW;
    rootInv.copy(this.titan.root.matrixWorld).invert();
    const speed = this.velocity.length() / this.size;
    const localVel = v4.copy(this.velocity).transformDirection(rootInv).multiplyScalar(speed);
    const velX = localVel.x;
    const velZ = localVel.z;

    // Weight goes over whichever feet are on the ground.
    let sx = 0;
    let sz = 0;
    let n = 0;
    for (const l of this.legs) {
      if (l.mode !== 'planted') continue;
      const p = v0.copy(l.foot).applyMatrix4(rootInv);
      sx += p.x;
      sz += p.z;
      n++;
    }
    const lifted = n < this.legs.length;
    if (this.lame !== null) this.hurtLeg = this.lame;
    this.hurt = lerp(this.hurt, this.lame === null ? 0 : 1, damp(3, dt));
    // It gives way whenever the bad leg has to carry the body. Only the hips drop: the feet stay where they are.
    const weak = this.hurt * (quad ? 0.5 : 1), giving = this.sag.step(lifted && this.legs[this.hurtLeg].mode === 'planted' ? 1 : 0, dt);
    const tilt = -(this.hurtLeg ? -1 : 1) * weak * (0.02 + 0.075 * giving);
    const swayed = this.sway.step(n && lifted ? (sx / n) * (quad ? 0.24 : this.stompLeg ? 0.42 : 0.26) : 0, dt);
    const surged = this.surge.step(n && lifted && quad ? (sz / n) * 0.24 : 0, dt);

    this.guard = lerp(this.guard, this.block || this.charge ? 1 : 0, damp(9, dt));
    // Going down is a fall, getting up is a heave.
    const kneelGoal = this.kneeling && this.collapseTime < 0 ? 1 : 0;
    this.kneel = clamp(this.kneel + (kneelGoal ? dt / 0.5 : -dt / 0.9), 0, 1);
    const knelt = (kneelGoal ? this.kneel * this.kneel : smooth(this.kneel)) * (1 - this.up);
    if (this.kneel >= 1 && !this.kneelDown) {
      this.kneelDown = true;
      this.dip.v -= 2;
      this.chestPitch.v += 1.6;
      this.onEvent({ type: 'collapse', position: this.lastPos, strength: 0.8 });
    } else if (this.kneel < 0.5) this.kneelDown = false;

    let drop = weak * (0.05 + 0.17 * giving) + (this.brace ? 0.4 : 0) + act.drop * act.w + (this.charge ? 0.16 : this.guard * 0.18);
    let lean2 = act.pitch * act.w + (this.charge ? 0.22 : 0);
    let hipZ = act.fwd * act.w + (this.charge ? 0.25 : 0);
    if (this.stompTime >= 0) {
      const t = this.stompTime;
      const up = ramp(t, 0, STOMP_RAISE) * (1 - ramp(t, STOMP_RAISE, STOMP_RAISE + STOMP_SLAM));
      const down = ramp(t, STOMP_RAISE, STOMP_RAISE + STOMP_SLAM) * (1 - ramp(t, STOMP_RAISE + STOMP_SLAM + 0.15, STOMP_RAISE + STOMP_SLAM + STOMP_RECOVER));
      drop += 0.38 * down - 0.05 * up;
      lean2 += (-0.16 * up + 0.24 * down) * (quad ? 0.5 : 1);
      hipZ += 0.2 * down;
    }

    const bob = this.dip.step(0, dt);
    const pitch = this.pitch.step(clamp(velZ * 0.018, -0.08, 0.12) + lean2 * 0.4, dt);
    const roll = this.roll.step(clamp(-velX * 0.02, -0.08, 0.08) + (lifted && !quad ? -swayed * 0.1 : 0) + tilt * 0.4, dt);
    const cPitch = this.chestPitch.step(lean + clamp(velZ * 0.014, -0.05, 0.1) + lean2 + knelt * 0.3, dt);
    const cRoll = this.chestRoll.step(clamp(this.yawRate * 0.05, -0.1, 0.1) + (lifted && !quad ? swayed * 0.12 : 0) + tilt, dt);
    const breathe = Math.sin(this.time * 1.5) * 0.012;

    hips.position.set(
      swayed + this.local(this.shove, true) * 0.6,
      this.hipsBase + clamp(bob * 0.32, -0.6, 0.2) - drop - speed * 0.028,
      hipZ + surged + this.local(this.shove, false) * 0.6 + (n && !quad ? clamp(sz / n, -0.5, 0.5) * 0.12 : 0),
    );
    hips.rotation.set(pitch, heave.yaw * 0.25, roll + heave.roll * 0.5, 'YXZ');
    if (knelt > 0) {
      hips.position.y = lerp(hips.position.y, quad ? 1.15 : Math.min(1.78, this.hipsBase * 0.66), knelt);
      hips.rotation.x += knelt * 0.06;
      hips.rotation.z += knelt * (quad ? 0.12 : 0.06);
    }

    hips.position.x += heave.x;
    hips.position.y -= heave.drop;

    // Turn the torso towards the target, up to what the waist allows.
    let yawGoal = 0;
    let pitchGoal = 0;
    const looking = this.aim && this.collapseTime < 0 && !kneelGoal;
    if (looking) {
      const p = v0.copy(this.aim).applyMatrix4(rootInv).sub(hips.position);
      p.y -= 1.9;
      yawGoal = clamp(Math.atan2(p.x, p.z), -1.25, 1.25);
      pitchGoal = clamp(-Math.atan2(p.y, Math.hypot(p.x, p.z)), -0.3, 0.38);
    }
    const lag = damp(5.5, dt);
    this.aimYaw += (yawGoal - this.aimYaw) * lag;
    this.aimPitch += (pitchGoal - this.aimPitch) * lag;
    this.aimWeight += ((looking ? 1 : 0) - this.aimWeight) * damp(7, dt);
    const twist = n && lifted && !quad ? Math.sign(sx) * 0.045 * Math.min(1, speed) : 0;
    const side = this.working?.s ?? 1;
    const actYaw = act.yaw * act.w * (this.current === 'sweep' || this.current === 'shake' ? 1 : side);
    chest.rotation.set(cPitch + this.aimPitch * (this.heldAt ? 0.7 * (1 - Math.min(1, this.fight)) : 0.7) + breathe + heave.pitch, this.aimYaw + twist + actYaw + heave.yaw * 0.75 - this.guard * 0.4, cRoll + heave.roll, 'YXZ');

    if (this.collapseTime >= 0) this.poseCollapse(dt);
  }

  /** Component of a world vector along the root's left (x) or forward (z) axis. */
  private local(v: THREE.Vector3, left: boolean): number {
    const s = Math.sin(this.lastYaw);
    const c = Math.cos(this.lastYaw);
    return left ? v.x * c - v.z * s : v.x * s + v.z * c;
  }

  private poseCollapse(dt: number): void {
    const { hips, chest, quad } = this;
    const t = (this.collapseTime += dt);
    const s = this.collapseSide;
    const shudder = Math.sin(t * 46) * 0.02 * (1 - ramp(t, 0.2, 0.7));
    // Falls accelerate, so each stage is a squared ramp cut off by its impact.
    const knees = Math.min(1, Math.pow(clamp((t - 0.3) / 0.6, 0, 1), 2.2));
    const fold = Math.min(1, Math.pow(clamp((t - 0.95) / 0.75, 0, 1), 2));
    const settle = Math.exp(-Math.max(0, t - 1.7) * 5) * Math.sin(Math.max(0, t - 1.7) * 18) * 0.04;
    const low = quad ? 1.05 : Math.min(1.42, this.hipsBase * 0.62);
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
    this.onEvent({ type: 'collapse', position: this.lastPos, strength });
  }

  /** Two-bone IK from each hip to its planted ankle, solved in root space. */
  private solveLegs(): void {
    const { hips, quad } = this;
    rootInv.copy(this.titan.root.matrixWorld).invert();
    const limp = this.legLimp;
    const knelt = (this.kneeling ? this.kneel * this.kneel : smooth(this.kneel)) * (1 - this.up);

    for (const l of this.legs) {
      const a = l.ankle.copy(l.foot).applyMatrix4(rootInv);
      // Falling onto the knees drags the feet out behind.
      if (!quad) {
        a.z -= limp * 1.15;
        a.x += Math.sign(l.def.rest[0]) * limp * 0.15;
        // Kneeling: left knee down behind, right foot planted ahead.
        a.z += knelt * (l.def.rest[0] > 0 ? -1.55 - l.def.rest[2] : 0.75);
        a.x += Math.sign(l.def.rest[0]) * knelt * 0.12;
      } else {
        const out = 1 + limp * 0.22 + knelt * 0.16;
        a.x *= out;
        a.z *= out;
      }
      a.y += l.def.ankle * (1 - limp * (quad ? 0 : 0.25) - knelt * (quad || l.def.rest[0] < 0 ? 0 : 0.15));
      // The ankle rises as the heel peels off the ground.
      a.y += Math.abs(Math.sin(l.pitch)) * 0.42;
    }
    // Sink the hips rather than let a planted leg stretch past its length.
    hips.updateMatrix();
    let excess = 0;
    for (const l of this.legs) {
      if (l.mode === 'stomp' || this.airborne > 0) continue;
      const h = v0.fromArray(l.def.hip).applyMatrix4(hips.matrix);
      const reach = (l.def.thighLen + l.def.shinLen) * 0.985;
      const flat = Math.hypot(h.x - l.ankle.x, h.z - l.ankle.z);
      const top = l.ankle.y + Math.sqrt(Math.max(0.05, reach * reach - flat * flat));
      excess = Math.max(excess, h.y - top);
    }
    // Beyond this the foot drags instead; a titan never squats to reach it.
    hips.position.y -= Math.min(excess, 0.45);
    hips.updateMatrix();
    hipsInv.setFromEuler(hips.rotation).invert();

    for (const l of this.legs) {
      const { def } = l;
      const H = hipAt.fromArray(def.hip).applyMatrix4(hips.matrix);
      const dir = v0.copy(l.ankle).sub(H);
      const L1 = def.thighLen;
      const L2 = def.shinLen;
      const d = clamp(dir.length(), Math.abs(L1 - L2) + 0.05, (L1 + L2) * 0.999);
      dir.normalize();
      const along = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
      const off = Math.sqrt(Math.max(0, L1 * L1 - along * along));
      poleDir.fromArray(def.pole).normalize();
      poleDir.addScaledVector(dir, -poleDir.dot(dir)).normalize();
      knee.copy(H).addScaledVector(dir, along).addScaledVector(poleDir, off);
      const front = poleDir.multiplyScalar(def.front);

      limbQuat(v0.copy(knee).sub(H), front, thighQ);
      limbQuat(v1.copy(l.ankle).sub(knee), front, shinQ);
      const trail = quad ? 0 : limp * 1.15 + (def.rest[0] > 0 ? knelt * 0.9 : 0);
      q0.setFromEuler(euler.set(l.pitch + trail, l.yaw - this.lastYaw, 0, 'YXZ'));
      this.titan.node(def.thigh).quaternion.copy(hipsInv).multiply(thighQ);
      this.titan.node(def.shin).quaternion.copy(thighQ).invert().multiply(shinQ);
      this.titan.node(def.foot).quaternion.copy(shinQ).invert().multiply(q0);
    }
  }

  // ---------------------------------------------------------------- arms

  /** Upper and forearm orientations of a pose, in chest space, into the two targets. */
  private orient(pose: ArmPose, s: number, swing: number, lean: number, upper: THREE.Quaternion, fore: THREE.Quaternion): void {
    aimLimb(set(v0, pose.upper, s), 0, upper);
    aimLimb(set(v0, pose.fore, s), (pose.roll ?? 0) * s, fore);
    // Swing with the stride, and hang against the torso's lean.
    q2.setFromAxisAngle(AXIS_X, swing - lean);
    upper.premultiply(q2);
    q2.setFromAxisAngle(AXIS_X, swing * 0.6 - lean);
    fore.premultiply(q2);
  }

  private poseArms(dt: number): void {
    if (!this.arms.length) return;
    const { hips, chest } = this;
    rootInv.copy(this.titan.root.matrixWorld).invert();
    hips.updateMatrix();
    chest.updateMatrix();
    chestM.copy(hips.matrix).multiply(chest.matrix);
    chestQ.setFromRotationMatrix(chestM);
    const dead = this.collapseTime >= 0 ? ramp(this.collapseTime, 0.15, 1.1) : 0;
    const { claw } = this.heave;
    const knelt = smooth(this.kneel) * (1 - Math.max(this.up, claw));
    const kick = this.recoil.step(this.firing && this.spin > 0.8 ? 0.05 + 0.05 * Math.sin(this.time * 74) : 0, dt);
    const act = this.actW;

    for (const arm of this.arms) {
      const { def, s, upper, fore } = arm;
      // Kneeling, the left arm props the body up and the right one only sags.
      const limp = this.collapseTime >= 0 ? dead : knelt * (s > 0 ? 0.9 : 0.25);
      // Each arm swings against the leg on its own side.
      let footZ = 0;
      for (const l of this.legs) if (l.def.id === def.side) footZ = v0.copy(l.foot).applyMatrix4(rootInv).z - l.def.rest[2];
      const swing = arm.swing.step(clamp(footZ * 0.3, -0.4, 0.4), dt);
      const w = def.aims && !this.charge ? this.aimWeight * (1 - limp) : 0;
      // q0 and q1 are the chest-space targets of upper arm and forearm.
      this.orient(REST[def.kind as keyof typeof REST], s, swing, chest.rotation.x * 0.6 + (this.brace ? 0.25 : 0), q0, q1);
      if (w > 0.001 && this.aim) {
        aimLimb(set(v0, AIM_UPPER, s), 0, thighQ);
        q0.slerp(thighQ, w);
        const elbow = v2.set(0, fore.position.y, 0).applyQuaternion(q2.copy(chestQ).multiply(q0)).add(v1.copy(upper.position).applyMatrix4(chestM));
        const dir = v0.copy(this.aim).applyMatrix4(rootInv).sub(elbow).normalize().applyQuaternion(q2.copy(chestQ).invert());
        // Do not let the weapon fold back through the body.
        if (dir.z < 0.2) {
          dir.z = 0.2;
          dir.normalize();
        }
        aimLimb(dir, 0, thighQ);
        q1.slerp(thighQ, w);
      }
      if (this.guard > 0.001) {
        const shield = def.kind === 'shield';
        if (shield) {
          this.orient(BLOCK, s, 0, chest.rotation.x * 0.8, thighQ, shinQ);
          q0.slerp(thighQ, this.guard);
          q1.slerp(shinQ, this.guard);
        }
      }
      if (this.keyFrom && this.keyTo && act.w > 0.001) {
        const mine = arm === this.working;
        const from = mine ? this.keyFrom.a : this.keyFrom.b;
        const to = mine ? this.keyTo.a : this.keyTo.b;
        const lean = chest.rotation.x * 0.7;
        this.orient(from, s, 0, lean, thighQ, shinQ);
        this.orient(to, s, 0, lean, q3Hold, q4Hold);
        thighQ.slerp(q3Hold, this.keyMix);
        shinQ.slerp(q4Hold, this.keyMix);
        q0.slerp(thighQ, act.w);
        q1.slerp(shinQ, act.w);
      } else if (this.current === 'shake') {
        const flail = Math.sin(this.actionTime * 17 + s) * 0.5;
        aimLimb(v0.set(s * 0.9, -0.25 + flail * 0.5, flail).normalize(), 0, thighQ);
        aimLimb(v0.set(s * 0.6, -0.1 - flail, 0.6).normalize(), 0, shinQ);
        q0.slerp(thighQ, act.w);
        q1.slerp(shinQ, act.w);
      }
      if (this.heldAt && this.fight > 0.001) {
        const wave = Math.sin(this.wrestle * 2 + s * 1.3) * 0.3, near = (this.heldAt === 'L' && s > 0) || (this.heldAt === 'R' && s < 0);
        const [ux, uy, uz, fx, fy, fz] = near ? [0.3, -0.85, -0.6, 0.15, -0.8, -0.5] : this.heldAt === 'top' ? [0.55, 0.1, 0.9, 0.1, 0.5, 0.8] : [0.85, 0.55, -0.3, 0.45, 0.95, -0.1];
        aimLimb(v0.set(s * ux, uy + wave * (near ? 0.2 : 0.7), uz).normalize(), 0, thighQ);
        aimLimb(v0.set(s * fx + wave * (near ? 0.2 : 1), fy, fz).normalize(), 0, shinQ);
        const much = Math.min(1, this.fight * 1.6);
        q0.slerp(thighQ, much);
        q1.slerp(shinQ, much);
      }
      if (claw > 0.001) {
        // One arm reaches for the hatch while the other draws back. Once it throws, both fly out.
        const reach = this.buckTime >= 0 ? 0 : smooth(0.5 + 0.5 * Math.sin(this.wrestle * 1.1 + (s > 0 ? 0 : Math.PI)));
        this.orient(DRAWN, s, 0, chest.rotation.x * 0.6, thighQ, shinQ);
        this.orient(CLAW, s, 0, chest.rotation.x * 0.3, q3Hold, q4Hold);
        q0.slerp(thighQ.slerp(q3Hold, reach), claw);
        q1.slerp(shinQ.slerp(q4Hold, reach), claw);
      }
      upper.quaternion.copy(q0);
      fore.quaternion.copy(q0).invert().multiply(q1);
      if (limp > 0) this.dropArm(arm, limp);
      if (def.aims || def.spin) fore.quaternion.multiply(q2.setFromAxisAngle(AXIS_X, -kick * 0.45));
      if (arm.pauldron) {
        // The shoulder plate follows the upper arm a little.
        const out = v0.copy(DOWN).applyQuaternion(upper.quaternion);
        const raise = clamp(out.z * 0.14, -0.08, 0.2);
        arm.pauldron.rotation.set(-raise, 0, s * (clamp(Math.abs(out.x) - 0.3, 0, 0.6) * 0.35 - limp * 0.18));
      }
      if (arm.spin) this.poseSpin(arm.spin, dt);
    }
  }

  /** Lets a dead or kneeling arm fall until it rests on the ground instead of going through it. */
  private dropArm(arm: ArmState, limp: number): void {
    const { upper, fore, s } = arm;
    const shoulder = v0.copy(upper.position).applyMatrix4(chestM);
    const L1 = -fore.position.y;
    const lie = (height: number, length: number, clear: number, out: number, target: THREE.Quaternion) => {
      const down = clamp((height - clear) / length, -0.3, 1);
      const flat = Math.sqrt(1 - down * down) / Math.hypot(out, 1);
      v1.set(0, 1, 0.3);
      limbQuat(hipAt.set(s * out * flat, -down, flat), v1, target);
    };
    lie(shoulder.y, L1, 0.75, 0.9, q0);
    const elbowY = shoulder.y + v2.set(0, -L1, 0).applyQuaternion(q0).y;
    upper.quaternion.slerp(q1.copy(chestQ).invert().multiply(q0), limp);
    lie(elbowY, arm.def.reach, 0.6, 0.35, q0);
    fore.quaternion.slerp(q1.copy(chestQ).multiply(upper.quaternion).invert().multiply(q0), limp);
  }

  private poseSpin(spin: THREE.Bone, dt: number): void {
    // Slow to start, slower to stop.
    this.spin = clamp(this.spin + (this.firing ? dt / 0.9 : -dt / 1.8), 0, 1);
    this.spinAngle += smooth(this.spin) * 24 * dt;
    spin.rotation.y = this.spinAngle;
  }

  // ---------------------------------------------------------------- pilot

  private startThrow(): void {
    const pilot = this.titan.nodes.get('pilot');
    if (!pilot || !this.titan.isAttached('pilot')) {
      this.current = null;
      return;
    }
    this.pilotHome.copy(pilot.position);
    this.titan.root.updateMatrixWorld(true);
    pilot.getWorldPosition(this.pilotStart);
    // Land to one side and ahead of the titan.
    const s = Math.sin(this.lastYaw);
    const c = Math.cos(this.lastYaw);
    this.pilotLand.set(this.lastPos.x + s * 2.6 - c * 5.5, 0, this.lastPos.z + c * 2.6 + s * 5.5);
    this.pilotLand.y = this.ground(this.pilotLand.x, this.pilotLand.z) + 0.3;
  }

  /** Yanked up out of the seat, then thrown in an arc, limbs going everywhere. */
  private posePilotThrow(): void {
    const pilot = this.titan.node('pilot');
    const t = this.actionTime / this.actionSeconds;
    const pod = pilot.parent;
    const out = v0.copy(this.pilotStart);
    const fwd = v1.set(Math.sin(this.lastYaw), 0, Math.cos(this.lastYaw));
    const yank = ramp(t, 0.02, 0.2);
    out.addScaledVector(fwd, yank * 1.3);
    out.y += yank * 1.1;
    const k = clamp((t - 0.2) / 0.8, 0, 1);
    if (k > 0) {
      out.lerp(this.pilotLand, k);
      out.y += Math.sin(Math.PI * k) * 3;
    }
    pod.worldToLocal(out);
    pilot.position.copy(out);
    const spin = this.actionTime;
    pilot.rotation.set(-spin * 7 * ramp(t, 0.1, 0.3), spin * 2.5, Math.sin(spin * 9) * 0.5);
    const flail = ramp(t, 0.05, 0.25);
    this.flailLimb('pilotArmL', -2.4 + Math.sin(spin * 19) * 0.9, 0.5 * flail);
    this.flailLimb('pilotArmR', -2.0 - Math.sin(spin * 17) * 1.1, -0.5 * flail);
    this.flailLimb('pilotLegL', 1.1 + Math.sin(spin * 15) * 0.8, 0.25 * flail);
    this.flailLimb('pilotLegR', 0.6 - Math.sin(spin * 13) * 0.8, -0.25 * flail);
    pilot.updateMatrixWorld(true);
  }

  private flailLimb(name: string, x: number, z: number): void {
    const bone = this.titan.nodes.get(name);
    const k = ramp(this.actionTime / this.actionSeconds, 0.04, 0.22);
    bone.rotation.set(x * k, 0, z);
  }

  private finishThrow(): void {
    const pilot = this.titan.node('pilot');
    this.titan.remove('pilot');
    pilot.position.copy(this.pilotHome);
    this.onEvent({ type: 'pilotGone', position: this.pilotLand, strength: 1 });
  }

  // ---------------------------------------------------------------- details

  private poseDetails(dt: number): void {
    const { titan } = this;
    const throwing = this.current === 'throwPilot';
    const open = this.hatchSpring.step(throwing ? 1.15 : this.hatch, dt);
    if (titan.isAttached('hatch')) titan.node('hatch').rotation.x = titan.restRotationX('hatch') - clamp(open, -0.03, 1.15) * 1.75;
    if (!throwing && titan.isAttached('pilot')) {
      // The pilot braces against the ride and looks where the titan aims.
      titan.node('pilot').rotation.set(-this.chestPitch.x * 0.35 + clamp(this.chestPitch.v * 0.04, -0.2, 0.2), 0, -this.chestRoll.x * 0.6);
      titan.node('pilotHead').rotation.set(this.collapseTime >= 0 ? 0.5 * ramp(this.collapseTime, 0.9, 1.4) : -open * 0.25 + this.kneel * 0.3, clamp(this.aimYaw * 0.4, -0.5, 0.5), 0);
    }

    // Flames, exhaust and arcs are geometry folded to nothing until they are on.
    const sweeping = this.current === 'sweep' && this.actW.w > 0.6;
    this.fireGlow = lerp(this.fireGlow, this.firing || sweeping ? 1 : 0, damp(14, dt));
    this.flame('flameL', this.fireGlow, 0);
    this.flame('flameR', this.fireGlow, 2.1);
    this.flame('jetFlameL', this.jet, 1.3);
    this.flame('jetFlameR', this.jet, 4.2);
    // Lightning jumps between shapes rather than moving.
    const beat = Math.floor(this.time * 18);
    this.arcs.forEach((arcs, i) => {
      // One bundle turns round; of several, a different one is dark each time.
      const lit = this.fireGlow > 0.3 && beat % 4 && (this.arcs.length === 1 || beat % this.arcs.length !== i);
      arcs.scale.setScalar(lit ? 1 : 0);
      if (this.arcs.length === 1) arcs.rotation.y = (beat % 2) * Math.PI;
    });

    if (titan.nodes.has('rackL')) {
      const tilt = this.rackTilt.step(this.current === 'salvo' ? 1 : 0, dt);
      const kick = this.rackKick.step(0, dt);
      if (titan.isAttached('rackL')) titan.node('rackL').rotation.x = titan.restRotationX('rackL') - tilt * 0.7 - kick * 0.12;
      if (titan.isAttached('rackR')) titan.node('rackR').rotation.x = titan.restRotationX('rackR') - tilt * 0.7 - kick * 0.12;
      const fade = Math.exp(-dt * 9);
      this.flame('rackFlameL', (this.blastL *= fade), 0.7);
      this.flame('rackFlameR', (this.blastR *= fade), 3.1);
    }
  }

  private flame(name: string, amount: number, phase: number): void {
    const bone = this.titan.nodes.get(name);
    if (!bone || !this.titan.isAttached(name)) return;
    if (amount < 0.02) {
      bone.scale.setScalar(0);
      return;
    }
    const flicker = 1 + 0.16 * Math.sin(this.time * 47 + phase) + 0.1 * Math.sin(this.time * 81 + phase * 3);
    bone.scale.set(amount * (2 - flicker), amount * flicker, amount * (2 - flicker));
    bone.rotation.y = this.time * 23 + phase;
  }

  private aimPistons(): void {
    const { titan } = this;
    for (const p of titan.blueprint.pistons) {
      const sleeve = titan.node(p.sleeve);
      const rod = titan.node(p.rod);
      const a = v0.setFromMatrixPosition(sleeve.matrixWorld);
      const b = v1.setFromMatrixPosition(rod.matrixWorld);
      this.pointAt(sleeve, a, b);
      this.pointAt(rod, b, a);
    }
  }

  private pointAt(o: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3): void {
    const dir = v2.copy(to).sub(from).transformDirection(m0.copy(o.parent.matrixWorld).invert());
    o.quaternion.setFromUnitVectors(DOWN, dir);
    o.updateMatrixWorld(true);
  }
}
