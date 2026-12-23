import * as THREE from 'three';
import { PIVOT, RUIN, SUNK, TOPPLED } from '../../../../game/boss/ruin';
import { between, clamp01, ease, smooth, wrap, type Body, type Frame } from '../../../part';
import { setInkColor } from '../../../ink';
import { Titan, titanMaterials } from '../../../titan';
import { bolt } from '../../boss';
import { Looks } from '../../index';
import type { PartModel } from '../../part';
import { ANKLE, BATTERIES, chance, CORNERS, CROUCH, FACE, FOOT, HIP, isRamp, KNEE, LAID, LIFT, RAMP, S, SHIN, STACKS, THIGH, TWIN, U, X } from './layout';

/** Metres a foot is lifted when it steps. */
const STEP = 2;
/** How high it throws itself up on its legs one last time, metres, and how far over each funnel falls: about x and z, in radians. */
const HEAVE = 3.6, FELLED = { stackA: [-2.1, 0.5], stackB: [-1.95, -0.35], stackC: [-0.7, 1.75] } as const;
/** Seconds a funnel and a tower take to come down, and between one and the next. */
const TOPPLE = 0.75, SINK = 1.1, APART = 0.22;
/** Every window once the power is gone. */
const DARK = 0x0c1b22;
const SIDES = ['front', 'back', 'left', 'right'] as const;
/** The way down a ramp in the plane across the hull, the way out of its face, and where a leg's hip goes to become one. */
const long = RAMP.half * 2, slope = Math.atan2(7, RAMP.run), DOWNHILL = { x: Math.cos(slope), y: -Math.sin(slope) }, UPWARD = { x: Math.sin(slope), y: Math.cos(slope) };
const TOP = { x: RAMP.x - DOWNHILL.x * RAMP.half + UPWARD.x * RAMP.thick, y: 7 / 2 - 0.35 - DOWNHILL.y * RAMP.half + UPWARD.y * RAMP.thick };

type Foot = Body['boss']['fortress']['feet'][number];
interface Leg {
  thigh: THREE.Bone; shin: THREE.Bone; rod: THREE.Bone; sole: THREE.Bone; shell: THREE.Bone; glow: THREE.Bone; wreck: THREE.Bone;
  wings: { bone: THREE.Bone; side: number }[];
  /** Where the foot is drawn, in metres from the body, facing its way. */
  at: THREE.Vector3;
  limp: number;
}

const DOWN = new THREE.Vector3(0, -1, 0), AXIS_X = new THREE.Vector3(1, 0, 0), AXIS_Z = new THREE.Vector3(0, 0, 1);
const hip = new THREE.Vector3(), knee = new THREE.Vector3(), ankle = new THREE.Vector3(), goal = new THREE.Vector3(), way = new THREE.Vector3(), pole = new THREE.Vector3(), out = new THREE.Vector3();
const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), tilt = new THREE.Quaternion(), back = new THREE.Quaternion();

/** Turns a bone so that it runs from a to b with its face towards `front`. */
function point(bone: THREE.Bone, a: THREE.Vector3, b: THREE.Vector3, front: THREE.Vector3): void {
  by.subVectors(a, b).normalize();
  bz.copy(front).addScaledVector(by, -front.dot(by)).normalize();
  bone.quaternion.setFromRotationMatrix(m.makeBasis(bx.crossVectors(by, bz), by, bz));
}

/**
 * The walking fortress. Call `sync` once a frame: its whole pose comes from the simulation, which
 * plants its feet, brings it down and opens it up. Everything magenta on it is a weak point that
 * can be hurt right now, so nothing else has to be drawn over it.
 */
export class ColossusModel {
  readonly titan: Titan;
  readonly root: THREE.Group;
  /** The guns it carries, by part id. Set when it first appears. */
  parts: ReadonlyMap<string, PartModel> = new Map();
  private body: number | null = null;
  private readonly legs: Leg[];
  private readonly bones: (name: string) => THREE.Bone;
  private lift = LIFT;
  private crouch = 0;
  private ramp = 0;
  private sway = { roll: 0, pitch: 0, drop: 0 };
  private readonly up = BATTERIES.map(() => 0);
  private heart = 0;
  /** Seconds since it was killed, or -1; how far it is through its last fall, 0..1; and how high it was then. */
  private age = -1;
  private ruin = 0;
  private from = 0;
  private barrage = 0;
  private loss = 0;
  private kick = [0, 0];
  private turn = 0;
  private flash = 0;
  private lamps = true;

  constructor() {
    const { recipe } = Looks.bosses.get('colossus');
    this.titan = new Titan(recipe, titanMaterials(recipe));
    this.root = this.titan.root;
    this.root.scale.setScalar(S);
    this.bones = (name) => this.titan.node(name);
    // It is far bigger than the box a titan is culled by.
    for (const mesh of this.titan.meshes.values()) mesh.frustumCulled = false;
    this.legs = CORNERS.map(([x, z], i) => ({
      thigh: this.bones(`thigh${i}`), shin: this.bones(`shin${i}`), rod: this.bones(`rod${i}`), sole: this.bones(`sole${i}`),
      shell: this.bones(`shell${i}`), glow: this.bones(`glow${i}`), wreck: this.bones(`wreck${i}`),
      wings: ['thighWing', 'shinWing', 'rodWing'].flatMap((n) => [{ bone: this.bones(`${n}${i}L`), side: 1 }, { bone: this.bones(`${n}${i}R`), side: -1 }]),
      at: new THREE.Vector3(x * FOOT.x, 0, z * FOOT.z), limp: 0,
    }));
  }

  hit(amount: number): void {
    this.flash = Math.max(this.flash, Math.min(0.7, 0.2 + amount / 300));
  }

  /** One of its weapons went off: its own autocannons, or a part it carries. */
  fired(weapon: string): void {
    if (weapon === 'colossus') this.kick[(this.turn = 1 - this.turn)] = 1;
    else this.parts.get(weapon)?.fire();
  }

  /** Where its own guns fire from, taking turns with `fired`. */
  muzzle(to: THREE.Vector3): THREE.Vector3 {
    return this.bones(this.turn ? 'twinR' : 'twinL').localToWorld(to.set(0, 0, 5.2 * U));
  }

  /** Where a knee is drawn, for what bursts out of it. */
  knee(i: number, to: THREE.Vector3): THREE.Vector3 {
    return this.legs[i].shin.getWorldPosition(to);
  }
  /** A place on its hull, in metres from the middle of its foot with the bow at +z, wherever the hull is now. */
  onHull(x: number, y: number, z: number, to: THREE.Vector3): THREE.Vector3 {
    return this.bones('hips').localToWorld(to.set(x * U, y * U, z * U));
  }
  /** The same on the keep, `up` metres from its foot. */
  onKeep(up: number, to: THREE.Vector3): THREE.Vector3 {
    return this.bones('keep').localToWorld(to.set(0, up * U, 0));
  }

  /** The mouth of a funnel, for smoke. Null once it has fallen over. */
  funnel(i: number, to: THREE.Vector3): THREE.Vector3 | null {
    const s = STACKS[i];
    return s && this.stands(i) ? this.bones(s.name).localToWorld(to.set(0, s.tall * U, 0)) : null;
  }
  private stands = (i: number): boolean => this.age < RUIN.funnels && (i > 1 || this.loss < 1 + i * 2);

  sync(a: Body, f: Frame): void {
    const fort = a.boss.fortress, dt = f.gameDt, now = f.w.tick + f.alpha;
    if (this.body !== a.id) this.meet(a);
    if (!fort) return;
    const { stage } = fort;
    if (a.alive) this.age = -1;
    else { if (this.age < 0) this.from = this.lift; this.age = stage === 'ruin' ? Math.max(0, now - fort.since) / 60 : 0; }
    const low = fort.hull.length > 0 || !a.alive, along = clamp01((now - fort.since) / Math.max(1, fort.until - fort.since));
    between(a, f.alpha, this.root.position);
    this.root.rotation.y = fort.yaw + Math.PI;

    // Down hard, up slowly
    const height = stage === 'march' ? LIFT : stage === 'fall' ? LIFT * (1 - along ** 3) : stage === 'rise' ? LIFT * smooth(along) : 0;
    this.lift = ease(this.lift, low && stage !== 'rise' ? 0 : height, low && stage !== 'rise' ? 30 : 20, dt);
    if (this.age >= 0) this.lift = this.sink();
    this.crouch = Math.max(0, 1 - this.lift / LIFT);
    // The last of the fall, the ramps slam down; getting up, they are the first thing to move
    const laid = stage === 'rise' ? 1 - smooth(clamp01(along * 2.4)) : low ? 1 : stage === 'fall' ? smooth(clamp01((along - 0.55) / 0.45)) : 0;
    this.ramp = ease(this.ramp, this.age < 0 ? laid : this.from < 1 ? 1 : smooth(clamp01((this.age - RUIN.crash + 0.5) / 0.5)), 24, dt);
    this.ruin = clamp01(this.age / RUIN.crash);
    this.weak(a.boss.weak, f.w.tick, dt);
    this.guns(a, fort.yaw, dt);
    this.fall();
    // The city flickers, longer and longer, and goes dark
    this.light(this.age < 0 || (this.age < RUIN.dark && chance(Math.floor(this.age * 8)) > (this.age / RUIN.dark) * 0.75));
    this.carry(fort.feet as Foot[], now, stage === 'march' && a.alive, dt);
    fort.feet.forEach((foot, i) => this.step(i, foot as Foot, a, fort.yaw, stage, now, dt));

    this.flash = ease(this.flash, 0, 11, dt);
    const white = Math.max(this.flash, a.status.has('frozen') ? 0.5 : 0);
    this.titan.flash(white < 0.01 ? 0 : white);
    // Once it lies still they glow where they can be reached, and no longer hang on its hull. See render/bosses.ts.
    for (const p of this.parts.values()) { p.visible = a.boss.wreck === null; p.flash(white < 0.01 ? 0 : white); p.update(dt); }
  }

  /** How wildly it moves on its way down, 0..1. Before and after that it lies as the boxes of the simulation do. */
  private get throes(): number { return Math.sin(Math.PI * this.ruin); }

  /** Height of the hull after the killing blow: it rears up, its legs go, it hits the sand and bounces, and jumps once more under the keep. */
  private sink(): number {
    const { age, from } = this, k = clamp01((age - 0.35) / (RUIN.crash - 0.35)), jolt = (at: number, high: number): number => {
      const t = age - at;
      return t < 0 ? 0 : high * Math.abs(Math.sin(t * 10)) * Math.exp(-t * 6);
    };
    if (age < RUIN.crash) return from * (1 - k ** 2.2) + HEAVE * (1 - from / LIFT) * Math.sin(Math.PI * (age / RUIN.crash) ** 0.8);
    return jolt(RUIN.crash, 1.5) + jolt(RUIN.towers + 0.5, 0.35) + jolt(RUIN.keep, 0.9);
  }

  /** A new fight: another body, with other guns. */
  private meet(a: Body): void {
    this.body = a.id;
    for (const p of this.parts.values()) p.dispose();
    // Its core is deep inside, where nobody sees it.
    this.parts = bolt(this.titan, a.boss.parts.filter((p) => p.slot === 'arm' && Looks.parts.has(p.id)).map((p) => p.id), 'live');
    for (const p of this.parts.values()) for (const mesh of p.meshes) mesh.frustumCulled = false;
    this.bones('gun2').scale.setScalar(this.parts.size > 2 ? 1 : 0);
    this.age = -1; this.lift = LIFT; this.ramp = this.heart = this.ruin = this.loss = this.barrage = this.flash = 0;
    this.up.fill(0);
    this.sway = { roll: 0, pitch: 0, drop: 0 };
    this.legs.forEach((l, i) => { l.at.set(CORNERS[i][0] * FOOT.x, 0, CORNERS[i][1] * FOOT.z); l.limp = 0; });
  }

  private light(on: boolean): void {
    if (on === this.lamps) return;
    this.lamps = on;
    setInkColor(this.titan.meshes.get('glow').material as THREE.ShaderMaterial, on ? this.titan.recipe.paint.glow : DARK);
  }

  /** Lights, hatches, doors and burnt-out stumps. */
  private weak(points: Body['boss']['weak'], tick: number, dt: number): void {
    const show = (name: string, on: boolean): void => { this.bones(name).scale.setScalar(on ? 1 : 0); };
    let leg = 0, cell = 0, gone = 0;
    for (const p of points) {
      const broken = p.brokenUntil > tick;
      if (p.kind === 'leg') {
        const l = this.legs[leg++];
        l.glow.scale.setScalar(p.open && !broken ? 1 : 0);
        l.wreck.scale.setScalar(broken ? 1 - this.ramp * (isRamp(leg - 1) ? 1 : 0) : 0);
        l.limp = ease(l.limp, broken ? 1 : 0, 7, dt);
      } else if (p.kind === 'battery') {
        const i = cell++, open = p.open && !broken, k = (this.up[i] = ease(this.up[i], open || broken ? 1 : 0, 6, dt));
        if (broken) gone++;
        show(`burnt${i}`, broken);
        show(`cell${i}`, !broken && k > 0.02);
        this.bones(`cell${i}`).position.y = (7 - 3.4 * (1 - k)) * U;
        this.bones(`lid${i}L`).rotation.z = -k * Math.PI * 0.98;
        this.bones(`lid${i}R`).rotation.z = k * Math.PI * 0.98;
      } else if (p.kind === 'heart') this.heart = ease(this.heart, p.open || this.ruin > 0 ? 1 : 0, 3.2, dt);
      else {
        const part = this.parts.get(p.part);
        if (part) part.state = p.open && !broken && !this.ruin ? 'live' : 'dead';
      }
    }
    this.loss = ease(this.loss, gone, 2.5, dt);
    const dead = this.ruin > 0, h = this.heart;
    // Doors like jaws, and the column slides out between them
    this.bones('doorL').rotation.y = h * 1.5 + this.ruin * 0.2;
    this.bones('doorR').rotation.y = -h * 1.5 + this.ruin * 0.5;
    this.bones('core').position.z = (8.6 + 2.6 * h) * U;
    show('core', h > 0.02 && !dead); show('coreBurnt', dead);
    show('crown', h > 0.02 && !dead); show('crownBurnt', dead);
    for (const s of SIDES) this.bones(`shutter-${s}`).rotation.x = -h * (1.95 - (dead ? this.ruin * (s === 'left' ? 1.6 : 0.5) : 0));
  }

  private guns(a: Body, yaw: number, dt: number): void {
    const to = wrap(a.intent.yaw - yaw), dead = this.ruin;
    const aim = (name: string, lo: number, hi: number, drop: number): void => {
      const bone = this.bones(name);
      bone.rotation.order = 'YXZ';
      bone.rotation.y = ease(bone.rotation.y, Math.min(hi, Math.max(lo, to)), 5, dt);
      bone.rotation.x = ease(bone.rotation.x, dead ? drop : -Math.min(0.5, Math.max(-0.6, a.intent.pitch)), 5, dt);
    };
    aim('gun0', -1.9, -0.3, 0.5); aim('gun1', 0.3, 1.9, 0.35); aim('gun2', -1, 1, 0.5);
    aim('twinL', -0.5, 1.6, 0.4); aim('twinR', -1.6, 0.5, 0.6);
    [this.bones('twinL'), this.bones('twinR')].forEach((bone, i) => {
      this.kick[i] = ease(this.kick[i], 0, 14, dt);
      bone.position.z = (TWIN.z - this.kick[i] * 0.5) * U;
    });
    // The three long ones rise before a barrage
    this.barrage = ease(this.barrage, a.boss.move.k === 'ult' || a.ultAt !== null ? 1 : 0, 4, dt);
    this.bones('big').rotation.x = -0.32 - this.barrage * 0.6 + dead * 0.75;
  }

  /** What each lost battery takes with it, and the end of the city: funnels, towers, and last of all the keep. */
  private fall(): void {
    const gone = (n: number): number => { const k = clamp01(this.loss - n + 1); return k * k; };
    // Slowly over, then all at once
    const over = (at: number, seconds: number, how = 2.6): number => clamp01((this.age - at) / seconds) ** how, mix = (x: number, y: number, k: number): number => x + (y - x) * k;
    const { funnels, towers, leans, keep: lands } = RUIN, tip = (name: keyof typeof FELLED, x: number, z: number, n: number): void => {
      const k = over(funnels + n * APART, TOPPLE);
      this.bones(name).rotation.set(mix(x, FELLED[name][0], k), 0, mix(z, FELLED[name][1], k));
    };
    tip('stackA', -0.1 - gone(1) * 0.75, gone(1) * 0.5, 0);
    tip('stackC', -0.1, 0, 1);
    tip('stackB', -0.1 - gone(3), -gone(3) * 0.4, 2);
    // Straight down into the sand, as a tower block does
    for (const [name, side, n] of [['towerR', 1, 0], ['towerL', -1, 1]] as const) {
      const k = over(towers + n * APART, SINK, 1.8), bone = this.bones(name), lean = gone(side > 0 ? 2 : 4);
      bone.position.y = (0.6 - SUNK * k) * U;
      bone.rotation.set(side * lean * 0.06 + Math.sin(k * 9) * 0.05 * (1 - k), 0, side * (lean * 0.16 + Math.sin(k * Math.PI) * 0.12));
    }
    // The keep goes over the bow in one piece, as the boxes of the simulation do, and bounces once
    const k = over(leans, lands - leans), t = Math.max(0, this.age - lands), keep = this.bones('keep');
    keep.rotation.set(mix(gone(4) * 0.05, TOPPLED, k) - Math.abs(Math.sin(t * 8)) * Math.exp(-t * 6) * 0.14, 0, gone(3) * 0.05 * (1 - k));
    keep.position.y = PIVOT * U;
  }

  /** The hull leans away from the leg it lifts and sags over one that is broken. */
  private carry(feet: readonly Foot[], now: number, walking: boolean, dt: number): void {
    let roll = 0, pitch = 0, drop = 0;
    if (walking) feet.forEach((foot, i) => {
      const [x, z] = CORNERS[i], limp = this.legs[i].limp;
      roll -= x * limp * 0.05; pitch += z * limp * 0.03; drop += limp * 0.2;
      if (!foot.lands || foot.dead) return;
      const up = Math.sin(Math.PI * clamp01((now - foot.lifts) / Math.max(1, foot.lands - foot.lifts)));
      roll += x * up * 0.016; pitch -= z * up * 0.01; drop += up * 0.16;
    });
    // Rearing up it throws its bow into the air and rolls over the first leg to go
    pitch -= this.throes * 0.17; roll += this.throes * 0.11 * Math.sin(this.ruin * 5);
    const s = this.sway;
    s.roll = ease(s.roll, roll, 6, dt); s.pitch = ease(s.pitch, pitch, 6, dt); s.drop = ease(s.drop, drop, 7, dt);
    const hips = this.bones('hips');
    hips.position.set(0, (this.lift - s.drop * (1 - this.crouch)) * U, 0);
    hips.quaternion.setFromAxisAngle(AXIS_X, s.pitch).multiply(tilt.setFromAxisAngle(AXIS_Z, s.roll));
    back.copy(hips.quaternion).invert();
  }

  /** One leg, worked out in metres from the body and then turned into the hull's own space. */
  private step(i: number, foot: Foot, a: Body, yaw: number, stage: string, now: number, dt: number): void {
    const leg = this.legs[i], [sx, sz] = CORNERS[i], ramp = isRamp(i) ? this.ramp : 0, low = this.crouch;
    if (stage === 'march') {
      goal.set(foot.at.x, foot.at.y, foot.at.z);
      let up = 0;
      if (foot.lands && !foot.dead) {
        const t = clamp01((now - foot.lifts) / Math.max(1, foot.lands - foot.lifts)), k = smooth(t);
        up = Math.sin(Math.PI * t) * STEP;
        goal.set(foot.from.x + (foot.to.x - foot.from.x) * k, foot.from.y + (foot.to.y - foot.from.y) * k, foot.from.z + (foot.to.z - foot.from.z) * k);
      }
      goal.sub(this.root.position).applyAxisAngle(way.set(0, 1, 0), -(yaw + Math.PI));
      goal.y += up;
      leg.at.lerp(goal, 1 - Math.exp(-40 * dt));
    } else {
      // Off its feet: they slide out as it comes down, and shoot from under it when it dies
      const wide = low * 3 + this.throes * 5;
      goal.set(sx * (FOOT.x + wide), 0, sz * (FOOT.z + low * 2.4));
      leg.at.lerp(goal, 1 - Math.exp(-7 * dt));
    }

    const spread = 0.42 * (1 - ramp);
    out.set(sx, 0, sz * spread).normalize();
    hip.set(sx * HIP.x, HIP.y, sz * HIP.z);
    // The knee keeps to the volume that can be hit; what is left of a step goes into the sliding shin
    knee.set(sx * KNEE.x + (leg.at.x - sx * FOOT.x) * 0.05, KNEE.y, sz * KNEE.z + (leg.at.z - sz * FOOT.z) * 0.05);
    knee.lerp(goal.set(sx * CROUCH.x, CROUCH.y - this.throes * 3, sz * CROUCH.z), low);
    knee.x += sx * leg.limp * 1.3 * (1 - low); knee.y -= leg.limp * 1.5 * (1 - low);
    // A foot too far behind for the shin scrapes along at the end of it, or it would pull the light in the knee off its volume
    ankle.copy(leg.at).setY(leg.at.y + ANKLE);
    const flat = Math.hypot(ankle.x - knee.x, ankle.z - knee.z), most = Math.sqrt(Math.max(1, (SHIN[1] - 0.3) ** 2 - (knee.y - ankle.y) ** 2));
    if (flat > most) { ankle.x = knee.x + ((ankle.x - knee.x) * most) / flat; ankle.z = knee.z + ((ankle.z - knee.z) * most) / flat; leg.at.set(ankle.x, leg.at.y, ankle.z); }
    this.toHull(ankle); this.toHull(knee); out.applyQuaternion(back);
    if (ramp > 0) {
      // Straight from the deck to the sand, along the simulation's box
      const spot = (s: number, to: THREE.Vector3): THREE.Vector3 => to.set(sx * (TOP.x + DOWNHILL.x * s - UPWARD.x * FACE), TOP.y + DOWNHILL.y * s - UPWARD.y * FACE - this.lift * (s / long), sz * RAMP.z);
      hip.lerp(spot(0.1, goal), ramp);
      knee.lerp(spot(THIGH + 0.1, goal), ramp);
      ankle.lerp(spot(THIGH + 0.1 + LAID, goal), ramp);
      pole.set(sx * UPWARD.x, UPWARD.y, 0);
      out.lerp(pole, ramp).normalize();
    }
    const shin = Math.min(SHIN[1], Math.max(SHIN[0], knee.distanceTo(ankle)));
    pole.subVectors(knee, hip);
    way.subVectors(ankle, hip);
    const far = Math.min(THIGH + shin - 0.01, Math.max(Math.abs(shin - THIGH) + 0.05, way.length()));
    way.normalize();
    pole.addScaledVector(way, -pole.dot(way));
    if (pole.lengthSq() < 1e-6) pole.copy(out).addScaledVector(way, -out.dot(way));
    pole.normalize();
    const near = (THIGH * THIGH - shin * shin + far * far) / (2 * far), high = Math.sqrt(Math.max(0, THIGH * THIGH - near * near));
    knee.copy(hip).addScaledVector(way, near).addScaledVector(pole, high);
    ankle.copy(hip).addScaledVector(way, far);

    leg.thigh.position.copy(hip).multiplyScalar(U);
    // The thigh's face looks up as well as out, or it would turn over when the knee is high
    point(leg.thigh, hip, knee, goal.copy(out).setY(out.y + 0.8));
    leg.shin.position.copy(knee).multiplyScalar(U);
    point(leg.shin, knee, ankle, out);
    leg.rod.position.copy(ankle).multiplyScalar(U);
    leg.rod.quaternion.copy(leg.shin.quaternion);
    leg.sole.position.copy(ankle).addScaledVector(goal.copy(DOWN).applyQuaternion(back), ANKLE).multiplyScalar(U);
    leg.sole.quaternion.copy(back).multiply(q.setFromAxisAngle(way.set(0, 1, 0), Math.atan2(sx, sz * 0.6)));
    leg.sole.scale.setScalar(1 - ramp * 0.999);
    // Side plates lie back along the leg, and open flat for the ramp
    for (const { bone, side } of leg.wings) bone.rotation.y = side * (1 - ramp) * 1.62;
    // The slab swings out and down off a broken knee
    leg.shell.rotation.x = leg.limp * (1 - ramp) * 0.5;
    leg.shell.position.set(0, -leg.limp * (1 - ramp) * 0.9 * U, leg.limp * (1 - ramp) * 0.5 * U);
  }
  private toHull(v: THREE.Vector3): void {
    v.y -= this.bones('hips').position.y * S;
    v.applyQuaternion(back);
  }

  /** Forget the fight: the next body it sees is a new one, whatever its id. */
  clear(): void {
    this.body = null;
  }

  dispose(): void {
    for (const p of this.parts.values()) p.dispose();
    for (const mesh of this.titan.meshes.values()) (mesh.material as THREE.Material).dispose();
    this.titan.dispose();
  }
}
