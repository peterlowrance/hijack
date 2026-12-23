import * as THREE from 'three';
import { ELEMENT_COLORS } from '../ink';
import { bonePoint, Crowd, Layer, type Figure } from './crowd';
import { PITCH_PIVOT } from './material';
import { climber } from './models/climber';
import { drone } from './models/drone';
import { engineer } from './models/engineer';
import { grunt } from './models/grunt';
import { jetpack, NOZZLE } from './models/jetpack';
import { harpooner } from './models/harpooner';
import { Pen } from './models/pen';
import { rocketTrooper } from './models/rocket';
import { shieldTrooper } from './models/shield';
import { sniper } from './models/sniper';
import type { PoseLibrary, PoseSet, SetId } from './poses';

export { loadPoses, type PoseLibrary } from './poses';

export type InfantryKind = 'grunt' | 'shield' | 'rocket' | 'sniper' | 'climber' | 'drone' | 'engineer' | 'jetpack' | 'harpooner';
export type InfantryAction = 'idle' | 'run' | 'aim' | 'fire' | 'reload' | 'hit' | 'frozen' | 'thrown' | 'dead' | 'kneel';
export type InfantryStatus = 'shocked' | 'burning' | 'chilled' | 'pulled' | 'dazed';

/** What one enemy is doing right now. Read at once and never kept, so callers may reuse one object. */
export interface InfantryInput {
  id: number;
  kind: InfantryKind;
  /** Feet for walkers, the middle of the body for drones. */
  x: number; y: number; z: number;
  /** 0 faces +Z, positive turns towards +X. */
  yaw: number;
  action: InfantryAction;
  /** Seconds since the action began. */
  actionTime: number;
  /** Seconds the action takes. The clip is stretched to fit; without it the clip runs at its own speed. */
  actionLength?: number;
  /** Metres per second over the ground. */
  speed?: number;
  /** World heading of the movement when it differs from yaw: legs turn, the chest does not. */
  moveYaw?: number;
  /** Aim, radians, up is positive. */
  pitch?: number;
  /** Off the ground: the legs hang instead of standing. */
  aloft?: boolean;
  /** Which way is up for it: off the hull for climbers on a titan, or leaning into a flight. Defaults to straight up. */
  up?: { x: number; y: number; z: number };
  status?: InfantryStatus | null;
  /** 0..1 white-out, or use hit(). */
  flash?: number;
  /** Lights the visor: about to shoot. Defaults to on while firing. */
  warn?: boolean;
}

export interface Fall {
  /** Which way the blow pushed. Need not be unit length. */
  dx?: number; dz?: number;
  /** Metres per second. */
  force?: number;
  lift?: number;
  how?: 'shot' | 'blast' | 'stomp' | 'shatter';
  /** Turns a second while it is in the air, head over heels along the push. */
  spin?: number;
  /** Sets off from here instead of from where it stood. */
  from?: { x: number; y: number; z: number };
  /** Height of the ground the body lands on. Defaults to its own feet. */
  floor?: number;
}

interface KindDef { set: SetId; draw: (p: Pen) => void; group: 'trooper' | 'climber' | 'drone' }
const KINDS: Record<InfantryKind, KindDef> = {
  grunt: { set: 'rifle', draw: grunt, group: 'trooper' },
  shield: { set: 'shield', draw: shieldTrooper, group: 'trooper' },
  rocket: { set: 'rocket', draw: rocketTrooper, group: 'trooper' },
  sniper: { set: 'sniper', draw: sniper, group: 'trooper' },
  climber: { set: 'climber', draw: climber, group: 'climber' },
  drone: { set: 'drone', draw: drone, group: 'drone' },
  engineer: { set: 'rifle', draw: engineer, group: 'trooper' },
  jetpack: { set: 'rifle', draw: jetpack, group: 'trooper' },
  harpooner: { set: 'rocket', draw: harpooner, group: 'trooper' },
};
export const INFANTRY_KINDS = Object.keys(KINDS) as InfantryKind[];
/** Buffers: most alive at once, and bodies kept after that. */
export const INFANTRY_CAPS = { trooper: [48, 24], climber: [80, 16], drone: [12, 6] } as const;

/** How much less than a soldier each kind stands out until it attacks. */
const MEEK: Record<KindDef['group'], number> = { trooper: 0, climber: 0.8, drone: 0.55 };
/** Seconds a body keeps its colours, and takes to lose them. */
const FRESH = 0.35, PALING = 1;

const PITCH_SHARE: Record<string, number> = { spine1: 0.2, spine2: 0.6, cape1: 0.8, cape2: 0.4 };
const FADE = 0.13;
/** Slower than this is standing still, metres per second. */
const MOVING = 0.3;
/** How far past the line between two gaits the speed must go to change them, so nobody dithers on it. */
const GAIT_HOLD = 1.07;
/** One knee down: this far into falling on his face. And legs that hang in the air, one bent: this far into a stride, swinging a little. */
const KNEEL = 0.36, HANG = 0.38, SWING = 0.03;
const BODY_SECONDS = 9, SINK_SECONDS = 1.2;
const UP = new THREE.Vector3(0, 1, 0);
const ICE = new THREE.Color();
/** The green of health: kill these up close and it is yours. */
const GLORY = 0x1fff7a;
const STATUS = {} as Record<InfantryStatus, THREE.Color>;
/** Ink shaders work in display colours. */
const display = (c: THREE.ColorRepresentation, into = new THREE.Color()) => into.set(c).convertLinearToSRGB();

class Trooper implements Figure {
  id = 0;
  kind: InfantryKind = 'grunt';
  matrix = new THREE.Matrix4();
  low = new Layer();
  top = new Layer();
  legs = 0; pitch = 0; flash = 0; heed = 0; seed = 0; wind = 0;
  tint = new THREE.Color(); tintStrength = 0;
  seen = 0;
  /** Share of the walk cycle. Driven by distance, so feet do not skate. */
  stride = 0;
  /** Which of the set's gaits it moves in, slowest first. -1 stands. */
  gait = -1;
  clock = 0;
  pos = new THREE.Vector3();
  turn = new THREE.Quaternion();
  // As a body
  vel = new THREE.Vector3();
  spin = 0; tumble = 0; cartwheel = 0;
  axis = new THREE.Vector3(1, 0, 0);
  floor = 0; age = 0; deathClip = 'dead'; squash = 1;
}

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3();
const STILL = new THREE.Quaternion(), tumbled = new THREE.Quaternion();
const GROUPS = Object.keys(INFANTRY_CAPS) as KindDef['group'][];
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

interface Gait { clip: string; /** Fastest speed it suits, metres per second. */ upTo: number }

/** The clips a set can move in, slowest first. Each takes over where its feet need the smaller change of pace. */
function gaitsOf(set: PoseSet): Gait[] {
  const own = (clip: string) => { const c = set.clips[clip]; return (c.stride * c.fps) / c.frames; };
  const clips = Object.keys(set.clips).filter((c) => set.clips[c].stride > 0).sort((a, b) => own(a) - own(b));
  return clips.map((clip, i) => ({ clip, upTo: i + 1 < clips.length ? Math.sqrt(own(clip) * own(clips[i + 1])) : Infinity }));
}

function pickGait(gaits: Gait[], now: number, speed: number): number {
  if (speed < MOVING) return -1;
  let g = Math.max(now, 0);
  const hold = now < 0 ? 1 : GAIT_HOLD;
  while (speed > gaits[g].upTo * hold) g++;
  while (g > 0 && speed < gaits[g - 1].upTo / hold) g--;
  return g;
}

/**
 * Every enemy soldier, climber and drone. Each frame:
 *   begin(dt); show(state) for each living enemy; end()
 * Anything not shown disappears. kill(id) turns an enemy into a body, which
 * falls, lies and sinks on its own. No allocations once the pools are warm.
 */
export class InfantryView {
  readonly group = new THREE.Group();
  private crowds = {} as Record<InfantryKind, Crowd>;
  private byId = new Map<number, Trooper>();
  private bodies: Record<KindDef['group'], Trooper[]> = { trooper: [], climber: [], drone: [] };
  private spare: Trooper[] = [];
  private gaits = {} as Record<SetId, Gait[]>;
  private clock = { value: 0 };
  private frame = 0;
  private dt = 0;

  constructor(private poses: PoseLibrary) {
    display(ELEMENT_COLORS.frost, ICE);
    STATUS.shocked = display(ELEMENT_COLORS.shock);
    STATUS.burning = display(ELEMENT_COLORS.fire);
    STATUS.chilled = display(ELEMENT_COLORS.frost);
    STATUS.pulled = display(ELEMENT_COLORS.magnet);
    STATUS.dazed = display(GLORY);
    for (const kind of INFANTRY_KINDS) {
      const def = KINDS[kind], set = poses.sets[def.set];
      this.gaits[def.set] = gaitsOf(set);
      const pen = new Pen(set, (bone) => (set.bones.indexOf(bone) < set.top ? 0 : PITCH_SHARE[bone] ?? 1));
      def.draw(pen);
      const [alive, dead] = INFANTRY_CAPS[def.group];
      this.crowds[kind] = new Crowd(set, poses.textures[def.set], pen.build(), alive + dead, this.clock, MEEK[def.group]);
      this.crowds[kind].mesh.name = `infantry-${kind}`;
      this.group.add(this.crowds[kind].mesh);
    }
  }

  /** Triangles in one figure of each kind. */
  get triangles(): Record<InfantryKind, number> {
    return Object.fromEntries(INFANTRY_KINDS.map((k) => [k, this.crowds[k].triangles])) as Record<InfantryKind, number>;
  }

  begin(dt: number): void {
    this.dt = dt;
    this.frame++;
    // Wrapped where both cloth sines come round again closely enough to hide it.
    this.clock.value = (this.clock.value + dt) % 1000;
    for (const kind of INFANTRY_KINDS) this.crowds[kind].begin();
  }

  show(i: InfantryInput): void {
    let t = this.byId.get(i.id);
    if (!t) {
      if (i.action === 'dead') return; // already a body, or gone
      t = this.take(i);
    }
    t.seen = this.frame;
    if (i.action === 'dead') return this.kill(i.id);

    const dt = this.dt, def = KINDS[i.kind], set = this.poses.sets[def.set];
    const speed = i.speed ?? 0;
    const frozen = i.action === 'frozen';
    t.pos.set(i.x, i.y, i.z);
    t.turn.setFromAxisAngle(UP, i.yaw);
    if (i.up) t.turn.premultiply(q.setFromUnitVectors(UP, v.set(i.up.x, i.up.y, i.up.z).normalize()));

    if (!frozen) {
      t.clock += dt;
      // Legs follow the movement. Past a right angle they walk backwards instead.
      let heading = speed > MOVING && i.moveYaw !== undefined ? wrap(i.moveYaw - i.yaw) : 0;
      let way = 1;
      if (Math.abs(heading) > 1.75) { heading = wrap(heading + Math.PI); way = -1; }
      t.legs += wrap(heading - t.legs) * Math.min(1, dt * 10);
      t.pitch += ((i.pitch ?? 0) - t.pitch) * Math.min(1, dt * 14);
      const gaits = this.gaits[def.set];
      t.gait = pickGait(gaits, t.gait, speed);
      const gait = t.gait < 0 ? null : gaits[t.gait].clip;
      if (gait) t.stride += (way * speed * dt) / set.clips[gait].stride;
      t.wind += (Math.min(speed / 6, 1) - t.wind) * Math.min(1, dt * 5);
      if (def.group === 'trooper') this.poseTrooper(t, i, gait);
      else this.poseMachine(t, i, gait);
      t.low.step(dt);
      t.top.step(dt);
    }

    m.makeRotationFromQuaternion(t.turn);
    if (i.action === 'thrown') {
      // Cartwheels around its middle.
      t.tumble += dt * 8;
      this.tumbled(t, def.group === 'trooper' ? 0.95 : 0.3);
    } else {
      t.tumble = 0;
      t.matrix.compose(t.pos, t.turn, s.setScalar(1));
    }

    t.flash = Math.max(i.flash ?? 0, t.flash - dt * 9);
    const striking = (i.warn || i.action === 'fire') && !frozen;
    t.heed += ((striking ? 1 : 0) - t.heed) * Math.min(1, dt * (striking ? 24 : 4));
    this.dress(t, frozen ? 'ice' : i.status ?? null);
    this.crowds[i.kind].add(t);
  }

  /** White flash on top of whatever it is doing. */
  hit(id: number): void {
    const t = this.byId.get(id);
    if (t) t.flash = 1;
  }

  /** Turns a living enemy into a body. The view owns it from here. */
  kill(id: number, fall: Fall = {}): void {
    const t = this.byId.get(id);
    if (!t) return;
    this.byId.delete(id);
    if (fall.how === 'shatter') { this.spare.push(t); return; }
    const group = KINDS[t.kind].group, ring = this.bodies[group];
    if (ring.length >= INFANTRY_CAPS[group][1]) this.spare.push(ring.shift()!);
    ring.push(t);

    const force = fall.force ?? 2.5;
    const len = Math.hypot(fall.dx ?? 0, fall.dz ?? 0);
    v.set(0, 0, 1).applyQuaternion(t.turn);
    // With no direction given, fall over backwards.
    const dx = len ? fall.dx! / len : -v.x, dz = len ? fall.dz! / len : -v.z;
    t.vel.set(dx * force, fall.lift ?? (fall.how === 'blast' ? force * 0.8 : 1.2), dz * force);
    // Backwards or forwards, whichever the blow asks for. Then face so that it falls along the push.
    const forward = v.x * dx + v.z * dz > 0;
    t.deathClip = forward && group === 'trooper' ? 'deadFront' : 'dead';
    const yaw = forward ? Math.atan2(dx, dz) : Math.atan2(-dx, -dz);
    const now = Math.atan2(v.x, v.z);
    t.spin = Math.abs(v.y) > 0.5 ? 0 : wrap(yaw - now);
    t.floor = fall.floor ?? (group === 'drone' ? t.pos.y - 1.2 : t.pos.y);
    t.age = 0;
    t.legs = 0;
    t.flash = 1;
    t.squash = fall.how === 'stomp' ? 0.12 : 1;
    t.axis.set(dz, 0, -dx);
    t.tumble = 0;
    t.cartwheel = (fall.spin ?? 0) * Math.PI * 2;
    if (fall.from) t.pos.set(fall.from.x, fall.from.y, fall.from.z);
  }

  end(): void {
    for (const [id, t] of this.byId) {
      if (t.seen !== this.frame) { this.byId.delete(id); this.spare.push(t); }
    }
    for (const group of GROUPS) {
      const ring = this.bodies[group];
      for (let i = 0; i < ring.length; i++) {
        if (this.moveBody(ring[i])) continue;
        this.spare.push(ring[i]);
        ring.splice(i--, 1);
      }
    }
    for (const kind of INFANTRY_KINDS) this.crowds[kind].end();
  }

  /** World position of the barrel's end, or of a drone's or climber's front. False if it is not on screen. */
  muzzle(id: number, out: THREE.Vector3): boolean {
    const t = this.byId.get(id);
    if (!t) return false;
    const def = KINDS[t.kind], tip = this.poses.sets[def.set].muzzle;
    if (tip) bonePoint(this.poses, def.set, t, 'weapon', PITCH_PIVOT, out.set(...tip));
    else out.set(0, def.group === 'climber' ? 0.6 : 0, 0.7).applyMatrix4(t.matrix);
    return true;
  }

  /** Where the flame leaves a jetpack, on its left (1) or right (-1), alive or dead. False if it is not on screen. */
  nozzle(id: number, side: 1 | -1, out: THREE.Vector3): boolean {
    const t = this.byId.get(id) ?? this.bodies.trooper.find((b) => b.id === id);
    if (!t) return false;
    const { set } = KINDS[t.kind], [x, y, z] = this.poses.sets[set].joints.spine3;
    bonePoint(this.poses, set, t, 'spine3', PITCH_PIVOT, out.set(x + NOZZLE[0] * side, y + NOZZLE[1], z + NOZZLE[2]));
    return true;
  }

  get counts(): { alive: number; bodies: number } {
    return { alive: this.byId.size, bodies: this.bodies.trooper.length + this.bodies.climber.length + this.bodies.drone.length };
  }

  /** Removes everyone, for a new arena. */
  clear(): void {
    this.spare.push(...this.byId.values());
    this.byId.clear();
    for (const ring of Object.values(this.bodies)) this.spare.push(...ring.splice(0));
  }

  dispose(): void {
    for (const kind of INFANTRY_KINDS) this.crowds[kind].dispose();
    this.group.removeFromParent();
  }

  private take(i: InfantryInput): Trooper {
    const t = this.spare.pop() ?? new Trooper();
    t.id = i.id;
    t.kind = i.kind;
    t.low.reset();
    t.top.reset();
    // Spread by id, so a squad never moves in step.
    t.seed = (i.id * 0.61803) % 1;
    t.clock = t.seed * 10;
    t.stride = t.seed;
    t.gait = -1;
    t.legs = t.flash = t.heed = t.wind = t.tumble = 0;
    t.pitch = i.pitch ?? 0;
    this.byId.set(i.id, t);
    return t;
  }

  /** Where in a one-shot clip we are, 0..1. */
  private share(set: SetId, clip: string, i: InfantryInput): number {
    const c = this.poses.sets[set].clips[clip];
    return i.actionTime / (i.actionLength ?? (c.frames - 1) / c.fps);
  }

  private poseTrooper(t: Trooper, i: InfantryInput, gait: string | null): void {
    const id = KINDS[i.kind].set, set = this.poses.sets[id];
    const own = (clip: string) => { const c = set.clips[clip]; return (t.clock * c.fps) / c.frames; };
    let top: string = gait ?? 'idle', at = gait ? t.stride : own('idle'), fade = FADE;
    let low = top, lowAt = at;
    switch (i.action) {
      case 'aim': top = 'aim'; at = own('aim'); break;
      case 'fire': top = 'fire'; at = this.share(id, 'fire', i); fade = 0.05; break;
      case 'reload': top = 'reload'; at = this.share(id, 'reload', i); break;
      case 'hit': top = 'hit'; at = this.share(id, 'hit', i); fade = 0.04; break;
      case 'kneel': low = top = 'deadFront'; lowAt = at = KNEEL * Math.min(1, i.actionTime * 4); fade = 0.12; break;
      case 'thrown': top = 'thrown'; at = own('thrown') * 1.6; fade = 0.1; break;
    }
    if (i.aloft) { low = 'jog'; lowAt = HANG + SWING * Math.sin(t.clock * 3); }
    else if (top !== (gait ?? 'idle') && top !== 'deadFront') {
      // Standing still, the whole body plays it. On the move only the upper half does.
      if (!gait || top === 'thrown') {
        low = top === 'fire' || top === 'reload' ? 'aim' : top;
        lowAt = low === 'aim' ? own('aim') : at;
      }
    }
    t.top.play(set, top, at, fade);
    t.low.play(set, low, lowAt, low === 'thrown' ? 0.1 : 0.18);
  }

  private poseMachine(t: Trooper, i: InfantryInput, gait: string | null): void {
    const id = KINDS[i.kind].set, set = this.poses.sets[id];
    const own = (clip: string) => { const c = set.clips[clip]; return (t.clock * c.fps) / c.frames; };
    let clip = gait ? 'run' : 'idle', at = gait ? t.stride : own('idle'), fade = 0.12;
    if (i.action === 'hit') { clip = 'hit'; at = this.share(id, 'hit', i); fade = 0.04; }
    else if (i.action === 'thrown') { clip = 'thrown'; at = own('thrown'); }
    else if (id === 'climber') {
      // 'aim' gathers and springs; 'fire' bites for as long as it lasts.
      if (i.action === 'aim') { clip = 'leap'; at = this.share(id, 'leap', i); }
      if (i.action === 'fire') { clip = 'bite'; at = this.share(id, 'bite', i); }
    } else if (i.action === 'aim') { clip = 'aim'; at = own('aim'); }
    else if (i.action === 'fire') { clip = 'fire'; at = this.share(id, 'fire', i); fade = 0.05; }
    t.low.play(set, clip, at, fade);
  }

  private dress(t: Trooper, status: InfantryStatus | 'ice' | null): void {
    let want = 0;
    if (status === 'ice') { t.tint.copy(ICE); t.tintStrength = 1; return; }
    if (status) {
      t.tint.copy(STATUS[status]);
      const beat = this.clock.value + t.seed * 7;
      // Each element moves in its own way as well as having its own colour.
      want = status === 'shocked' ? (Math.sin(beat * 47) > 0.1 ? 0.95 : 0.15)
        : status === 'burning' ? -0.6 - 0.35 * Math.sin(beat * 17)
        : status === 'pulled' ? 0.55 + 0.3 * Math.sin(beat * 6)
        // Any weaker and the cyan cancels against the red cloth into grey.
        : 0.9;
    }
    t.tintStrength = status ? want : t.tintStrength < 0 ? 0 : Math.max(0, t.tintStrength - this.dt * 5);
  }

  private tumbled(t: Trooper, middle: number): void {
    v.set(1, 0, 0).applyQuaternion(t.turn);
    q.setFromAxisAngle(v, -t.tumble).multiply(t.turn);
    // Keep the middle of the body where it would be upright.
    w.set(0, middle, 0).applyQuaternion(q);
    v.copy(t.pos).sub(w);
    v.y += middle;
    t.matrix.compose(v, q, s.setScalar(1));
  }

  /** Falls, slides to a stop, lies there, sinks. False once it is gone. */
  private moveBody(t: Trooper): boolean {
    const dt = this.dt, def = KINDS[t.kind], set = this.poses.sets[def.set], c = set.clips[t.deathClip];
    t.age += dt;
    if (t.age > BODY_SECONDS + SINK_SECONDS) return false;
    const rest = t.floor + (def.group === 'drone' ? 0.02 : 0);
    if (t.pos.y > rest || t.vel.y > 0) t.vel.y -= 18 * dt;
    t.pos.addScaledVector(t.vel, dt);
    if (t.pos.y <= rest) {
      t.pos.y = rest;
      t.cartwheel = t.tumble = 0;
      t.vel.y = t.vel.y < -4 ? -t.vel.y * 0.25 : 0;
      const grip = Math.max(0, 1 - dt * 6);
      t.vel.x *= grip;
      t.vel.z *= grip;
    }
    // Turn to fall along the push during the first moments.
    const turn = t.spin * Math.min(1, dt * 12);
    t.spin -= turn;
    t.turn.premultiply(q.setFromAxisAngle(UP, turn));
    // Climbers shot off a wall come upright before they roll over.
    if (def.group === 'climber') {
      w.copy(UP).applyQuaternion(t.turn);
      q.setFromUnitVectors(w, UP);
      t.turn.premultiply(q.slerp(STILL, Math.max(0, 1 - dt * 10)));
    }
    const at = (t.age * c.fps) / (c.frames - 1);
    t.low.play(set, t.deathClip, at, 0.1);
    t.top.play(set, t.deathClip, at, 0.1);
    t.low.step(dt);
    t.top.step(dt);
    t.wind *= Math.max(0, 1 - dt * 3);
    // Thrown high it is a thing to look at until it lands.
    t.heed = t.cartwheel ? Math.max(0.5, t.heed - dt * 5) : t.age < FRESH ? Math.max(0, t.heed - dt * 5) : Math.max(-1, t.heed - dt / PALING);
    t.pitch *= Math.max(0, 1 - dt * 10);
    t.flash = Math.max(0, t.flash - dt * 9);
    // Burnt bodies stay charred; other colours drain away.
    t.tintStrength = t.tintStrength < 0 ? -0.95 : Math.max(0, t.tintStrength - dt * 0.7);
    v.copy(t.pos);
    v.y -= Math.max(0, t.age - BODY_SECONDS) * 0.45;
    const flat = 1 + (t.squash - 1) * Math.min(1, t.age * 14);
    q.copy(t.turn);
    if (t.cartwheel) {
      // Around its middle, not around its feet.
      t.tumble += t.cartwheel * dt;
      const middle = def.group === 'trooper' ? 0.95 : 0.3;
      q.premultiply(tumbled.setFromAxisAngle(t.axis, t.tumble));
      v.y += middle;
      v.sub(w.set(0, middle, 0).applyQuaternion(q));
    }
    t.matrix.compose(v, q, s.set(1 + (1 - flat) * 0.35, flat, 1 + (1 - flat) * 0.35));
    this.crowds[t.kind].add(t);
    return true;
  }
}
