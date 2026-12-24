import * as THREE from 'three';
import type { SimEvent } from '../game/core/events';
import type { Finisher } from '../game/core/vocab';
import type { WorldView } from '../game/core/world';
import type { Climb, PlayerMode } from '../game/player/state';
import { timeLeft } from '../game/player/lock';
import { PILOT } from '../game/player/tuning';
import { Spring } from './firstperson/rig';
import { between, clamp01, ease, inside, LedgeEase, playerBody, smooth, wrap, type Body, type Frame } from './part';

/** Where the mouse points right now. Newer than the last tick, so turning never waits for one. */
export interface LiveLook { yaw: number; pitch: number }

/** Seconds the eye takes to glide to its new place when the player starts doing something else. */
const GLIDE: Partial<Record<WorldView['player']['mode']['k'] | 'climb', number>> = { climb: 0.05, latched: 0.16, titan: 0.18, ripPart: 0.25, climbout: 0.2 };
/** Ticks into the climb at which the eye goes in after the pilot, and how far round and down it still looks once it is behind the window. */
const LEAN_IN = 14, SWING = 0.7, NOD = 0.1;
/** Radians the view jumps for one unit of kick. */
const KICK = 0.3;
/** Guns that shove back: how far up and how far out the view jumps. The rest only tremble. */
const SHOVE: Record<string, readonly [up: number, out: number]> = {
  shotgun: [1.3, 26], handcannon: [1.5, 20], grenade: [0.8, 12], bow: [0.6, 14], rpg: [1.6, 28],
  railgun: [2, 90], bulwark: [1.2, 50], artillery: [0.7, 24], bomber: [0.7, 24],
};
/** The view snaps in by this much on a kill, and by no more than so much however many fall at once. */
const SNAP = 16, MOST_SNAP = 90;
/** Further than this is a teleport, and gliding through walls would look broken. */
const TELEPORT = 14;

/** Metres under the middle of the hatch at which the eye looks while a password is typed. */
const LOW = 0.3;
/** Metres you hang further from a loose part of a boss than your body does, to see what you hold; how far under it you look, as a share of how far away it is; how far the mouse still turns the head there, in radians; and the most the eye goes along as the part is thrown about, in metres. */
const ROOMY = 0.45, UNDER = 0.22, GLANCE = { yaw: 0.45, pitch: 0.3 }, ALONG = 2.4;
/** The eye stays this far from a wall. Seconds after the grab before the mouse counts, while you are hauled round to face the part, and how fast the head turns back to it, per second. */
const SKIN = 0.3, HAULED = 0.35, BACK = 1.5;
/** Nothing nearer to the eye than this is drawn, in metres. Between you and a loose part the boss's own arms and plates would be in the way: there it goes up to this far short of the part, and on the last metres of the flight to it up to `PASSING`. */
const NEAR = 0.08, SHORT = 0.5, PASSING = { from: 10, near: 1.2 };

const feet = new THREE.Vector3();
type Tear = Extract<PlayerMode, { k: 'ripPart' }>;
/** Of a legs part, `spot` says which knee. */
export type PartAt = (boss: number, part: string, spot: number, out: THREE.Vector3) => boolean;

/**
 * The only code that moves the camera. The place comes from the simulation, the
 * angle from the live mouse, and everything else is laid on top: none of it can
 * change where a shot goes.
 */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(74, 16 / 9, NEAR, 420);
  /** Settings. `fov` is horizontal degrees on a 16:9 screen; `shake` 0 to 1 also covers sway and tilt. */
  fov = 106;
  shake = 1;
  /** Sideways and forwards jolt for the cockpit to join in with, 0 when calm. */
  trauma = 0;
  /** 0..1, shaking that goes on for as long as whoever set it leaves it there: a ship under your feet. */
  rumble = 0;

  /** Where to stand to rob a titan and what to look at, both from its feet. The view fills it in; false if there is nothing to see. */
  stand: (titan: number, deep: number, from: THREE.Vector3, to: THREE.Vector3) => boolean = () => false;

  /** The middle of a boss part as it is drawn right now, in the world. The view fills it in; false if it is not drawn. */
  partAt: PartAt = () => false;

  private readonly target = new THREE.Vector3();
  private readonly sight = new THREE.Vector3();
  /** 1 while the hands are at work on a hatch: the eye stays on it, whatever the mouse does. */
  /** 0..1 turned towards the victim of a glory kill, and where they are. */
  private finishing = 0;
  private readonly prey = new THREE.Vector3();
  private readonly scrap = new THREE.Vector3();
  private fixed = 0;
  /** From the hatch to the eye while a titan fights to shake you off: it trails behind the titan, and the less shaking you asked for the further. */
  private readonly hang = new THREE.Vector3();
  private hanging = false;
  private lower = 0;
  /** How far a loose part has been thrown from where the simulation has it, as far as the eye goes along. */
  private readonly along = new THREE.Vector3();
  private readonly way = new THREE.Vector3();
  /** Seconds since you got hold of it, where the mouse pointed in the last frame, and how far that has turned the head away from it. */
  private clung = 0;
  /** Nothing is drawn nearer than this. */
  private clear = NEAR;
  private readonly was = { yaw: 0, pitch: 0 };
  private readonly glance = { yaw: 0, pitch: 0 };
  /** Hauling at it: metres the eye goes back from it. */
  private readonly haul = new Spring(13, 0.45);
  /** Where the head points while you hang on a loose part, null otherwise: the mouse only turns it a little there. */
  held: LiveLook | null = null;
  /** How far that titan leans to the side, set by the view. */
  tilt = 0;
  /** Where the mouse pointed before the climb in: by then it points out of the window already. */
  private readonly before = { yaw: 0, pitch: 0 };
  private readonly last = new THREE.Vector3();
  private readonly glide = new THREE.Vector3();
  private glideLeft = 0;
  private glideFor = 1;
  private mode = '';
  private fresh = true;
  private eye = 1.65;
  private clock = 0;
  private stride = 0;
  private swing = 1;
  private fall = 0;
  private readonly ledge = new LedgeEase();
  private readonly dip = new Spring(15, 0.42);
  private readonly pitchKick = new Spring(17, 0.55);
  private readonly yawKick = new Spring(15, 0.5);
  private readonly roll = new Spring(9, 0.8);
  private readonly wide = new Spring(8, 0.85);

  constructor() {
    this.camera.rotation.order = 'YXZ';
  }

  /** Jumps to the next position instead of gliding there. */
  cut(): void {
    this.fresh = true;
    this.trauma = this.fall = this.glideLeft = this.fixed = 0;
    this.ledge.cut();
    for (const s of [this.dip, this.pitchKick, this.yawKick, this.roll, this.wide, this.haul]) s.x = s.v = 0;
  }

  /** 0..1. A heavy hit is about 0.5; it falls away within a second. */
  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** Same, but weaker the further away it happened. */
  shakeFrom(at: { x: number; y: number; z: number }, amount: number, reach: number): void {
    const d = Math.hypot(at.x - this.last.x, at.y - this.last.y, at.z - this.last.z);
    if (d < reach) this.addTrauma(amount * (1 - d / reach) ** 1.5);
  }

  /** A foot of the player's own titan has come down. */
  footfall(strength: number): void {
    this.dip.v -= 1.1 * strength;
    this.roll.v += (this.stride = -this.stride || 1) * 0.12 * strength;
  }

  event(ev: SimEvent, w: WorldView): void {
    const me = playerBody(w).id, { pilot } = w.player;
    switch (ev.t) {
      case 'fired':
        if (ev.by !== me) break;
        if (ev.weapon in SHOVE) {
          const [up, out] = SHOVE[ev.weapon];
          this.pitchKick.v += up; this.wide.v += out;
          if (pilot.seat) this.addTrauma(0.05 + up * 0.1);
        } else if (ev.weapon === 'duelist') {
          // The whole machine leans into the cut, one way and then the other.
          this.swing = -this.swing;
          this.yawKick.v += this.swing * 1.1; this.roll.v += this.swing * 0.5;
        } else this.pitchKick.v += pilot.seat ? 0.02 : 0.05;
        break;
      case 'tracer':
        // The braced shot leaves well after the trigger.
        if (ev.by === me && ev.source === 'railgun.power') { this.pitchKick.v = 2.8; this.wide.v = 130; this.addTrauma(0.4); }
        break;
      case 'hit':
        if (ev.target === me && !ev.dot) {
          this.addTrauma(Math.min(0.5, 0.12 + ev.amount * (pilot.seat ? 0.002 : 0.012)));
          this.roll.v += (ev.amount % 2 > 1 ? 1 : -1) * 0.25;
        }
        break;
      case 'burst': this.shakeFrom(ev.at, 0.35 + ev.radius * 0.02, ev.radius * 3.5); break;
      case 'stomp':
        // All of its weight on one foot: down hard, a dead stop, and back up.
        if (ev.who === me) { this.dip.v -= 42; this.roll.v += (this.stride = -this.stride || 1) * 0.5; this.wide.v += 60; this.addTrauma(0.8); }
        else this.shakeFrom(ev.at, 0.5, 30);
        break;
      case 'ult': this.shakeFrom(ev.at, 0.9, 90); break;
      case 'died':
        if (ev.kind === 'titan' || ev.kind === 'boss') this.shakeFrom(ev.at, 0.9, 70);
        else if (ev.by === me || ev.by === pilot.id) {
          this.wide.v = Math.max(this.wide.v - SNAP, Math.min(this.wide.v, -MOST_SNAP));
          if (pilot.seat) this.addTrauma(0.05);
          if (ev.source === 'glory') this.finish(w.player.glory?.move);
        }
        break;
      case 'mode':
        // Boots hit the hull. From one titan straight onto the next, harder.
        if (ev.to === 'latched') {
          const caught = w.player.holder.chain > 0;
          this.dip.v -= caught ? 11 : 6; this.roll.v += caught ? 1.3 : 0.6; this.addTrauma(caught ? 0.5 : 0.3);
        }
        break;
      case 'propBroken': this.shakeFrom(ev.at, 0.18, 14); break;
      // The ship breaks loose, digs its bow in, and runs aground: a jerk, a dip, and everything thrown forward.
      case 'ride':
        if (ev.stage === 'slides') { this.pitchKick.v += 1.6; this.roll.v += 0.7; this.addTrauma(0.75); }
        else if (ev.stage === 'splash') { this.dip.v -= 9; this.pitchKick.v -= 1.2; this.addTrauma(0.7); }
        else { this.dip.v -= 12; this.pitchKick.v -= 2.6; this.roll.v += 1.6; this.wide.v += 150; this.addTrauma(1); }
        break;
      case 'cameo': this.shakeFrom(ev.at, ev.stage === 'enters' ? 1 : 0.6, 110); break;
      case 'fell': this.dip.v -= 5; this.addTrauma(0.35); break;
      case 'hatch':
        if (ev.stage === 'open') { this.pitchKick.v += 2.4; this.addTrauma(0.6); }
        if (ev.stage === 'thrown') { this.pitchKick.v -= 1.6; this.yawKick.v += 1.6; }
        break;
      case 'melee':
        this.wide.v += ev.glory ? 120 : 30;
        if (!ev.glory) this.yawKick.v -= 0.5;
        if (ev.glory === 'combo') this.yawKick.v -= 1.6;
        break;
      case 'climb':
        if (ev.stage === 'knee') { this.dip.v -= 4.5; this.roll.v += 0.8; this.addTrauma(0.22); } else { this.dip.v += 2.5; this.roll.v -= 0.6; this.addTrauma(0.28); }
        break;
      // Off its back and head over heels: a jolt, a long roll and the ground coming up.
      case 'shrugged': this.roll.v += 6.5; this.pitchKick.v += 4.5; this.yawKick.v -= 2.5; this.wide.v += 160; this.dip.v += 4; this.addTrauma(0.9); break;
      // Every right key makes it jerk; the last one throws the padlock in your face.
      case 'password':
        if (ev.stage === 'key') { this.pitchKick.v += 0.9; this.addTrauma(0.2); }
        else if (ev.stage === 'open') { this.pitchKick.v += 2; this.wide.v += 90; this.addTrauma(0.5); }
        else if (ev.stage === 'late') { this.yawKick.v += 4; this.wide.v += 120; }
        break;
      // Both hands on a part of a living boss: every right key hauls it out a bit further, a wrong one slips.
      case 'tear':
        if (ev.stage === 'grab') { this.haul.x = this.haul.v = 0; this.dip.v -= 8; this.roll.v += 0.7; this.addTrauma(0.4); }
        else if (ev.stage === 'key') { this.haul.v += 5 + ev.typed; this.pitchKick.v += 1.5 + ev.typed * 0.4; this.roll.v += (ev.typed % 2 ? 1 : -1) * 0.5; this.addTrauma(0.3 + ev.typed * 0.05); }
        else if (ev.stage === 'wrong') { this.haul.v -= 2.5; this.dip.v -= 5; this.yawKick.v += 1.4; }
        else if (ev.stage === 'late') { this.pitchKick.v += 3.5; this.yawKick.v -= 2; this.roll.v += 2.5; this.wide.v += 150; this.addTrauma(0.8); }
        // It gives, and you fly. The horizon has to be level at once.
        else { this.roll.x = this.roll.v = 0; this.pitchKick.v += 2.6; this.wide.v += 230; this.addTrauma(1); }
        break;
      case 'partRipped': this.pitchKick.v += 2.8; this.addTrauma(0.7); break;
      case 'eject':
        this.pitchKick.v -= 3.4;
        this.wide.v += 230;
        this.roll.v += 1.2;
        this.addTrauma(1);
        break;
      case 'move':
        if (ev.who !== me) break;
        if (ev.what === 'land') this.dip.v -= Math.min(6, 0.6 + Math.abs(ev.speed) * (pilot.seat ? 0.45 : 0.26));
        if (ev.what === 'land' && !pilot.seat && ev.speed > 24) this.addTrauma(0.55);
        if (ev.what === 'jump' || ev.what === 'double') this.dip.v += 0.9;
        if (ev.what === 'dash') this.wide.v += 90;
        if (ev.what === 'slide') this.wide.v += 45;
        break;
    }
  }

  /**
   * The eye on its way up a kneeling titan, from its feet: a leap to the knee, then one to the hatch, which is at
   * `scrap`. Planned here and not in the simulation, because a kneeling titan leans out over its own feet.
   */
  private scale({ from, knee }: Climb, age: number, radius: number): void {
    const end = this.scrap, l = Math.hypot(knee.x, knee.z) || 1, out = Math.max(Math.hypot(end.x, end.z), radius + 0.9) + 0.4, low = from.y + PILOT.eyeTall;
    const midX = (knee.x / l) * out, midY = low + (end.y - low) * 0.45, midZ = (knee.z / l) * out, first = age < PILOT.kneeAt;
    const u = clamp01(first ? age / PILOT.kneeAt : (age - PILOT.kneeAt) / (PILOT.climbTicks - PILOT.kneeAt)), k = 1 - (1 - u) ** 2, hop = Math.sin(Math.PI * u) * (first ? 0.3 : 0.2);
    if (first) this.target.set(from.x + (midX - from.x) * k, low + (midY - low) * k + hop, from.z + (midZ - from.z) * k);
    else this.target.set(midX + (end.x - midX) * k, midY + (end.y - midY) * k + hop, midZ + (end.z - midZ) * k);
  }

  /** Always in front of the hatch, wherever that swings, but turning with it only as much as the setting allows. */
  private trail(dt: number): void {
    const { hang, target, sight } = this, far = this.scrap.subVectors(target, sight).length();
    if (!this.hanging) { this.hanging = true; this.lower = 0; hang.copy(this.scrap); }
    // A little down, so that the padlock is in the picture over the arrows and not behind them.
    sight.y -= LOW * Math.min(1, this.lower += dt / 0.25);
    hang.lerp(this.scrap, 1 - Math.exp(-(0.8 + 5.2 * this.shake) * dt)).setLength(far);
    target.copy(sight).add(hang);
  }

  /** Level with a loose part and an arm's length away, wherever the boss throws it. Never in a wall. */
  private cling(m: Tear, w: WorldView, alpha: number, dt: number): void {
    const { along, sight, target, scrap } = this, boss = m.boss as Body;
    between(boss, alpha, sight);
    sight.x += m.at.x - boss.pos.x; sight.y += m.at.y - boss.pos.y; sight.z += m.at.z - boss.pos.z;
    if (this.partAt(boss.id, m.part, m.spot, scrap)) scrap.sub(sight).clampLength(0, ALONG); else scrap.set(0, 0, 0);
    along.lerp(scrap, 1 - Math.exp(-(2 + 12 * this.shake) * dt));
    const back = this.haul.step(0, dt) * this.shake, out = scrap.subVectors(target, sight), far = out.length() || 1;
    out.multiplyScalar((ROOMY + back) / far).add(along);
    sight.add(along);
    // Up to a wall, and then along it.
    for (let turns = 0; turns < 2 && out.lengthSq() > 1e-4; turns++) {
      const go = out.length(), wall = w.solids.ray(target, this.way.copy(out).divideScalar(go), go + SKIN);
      const free = wall ? Math.max(0, wall.dist - SKIN) : go;
      target.addScaledVector(this.way, free);
      if (!wall) break;
      out.addScaledVector(this.way, -free).addScaledVector(wall.normal as THREE.Vector3, -(out.x * wall.normal.x + out.y * wall.normal.y + out.z * wall.normal.z));
    }
    this.clear = Math.max(NEAR, target.distanceTo(sight) - m.point.at[m.spot].r - SHORT);
    // The part stands above the arrows, not behind them.
    sight.y -= UNDER * far;
  }

  /** The view goes with the blow. */
  private finish(move: Finisher | undefined): void {
    this.addTrauma(0.45);
    if (move === 'uppercut') { this.pitchKick.v += 4; this.dip.v += 3; }
    else if (move === 'throw') { this.yawKick.v += 4; this.roll.v += 1.4; }
    else if (move === 'stomp') { this.dip.v -= 11; this.pitchKick.v -= 1.5; this.addTrauma(0.3); }
    else if (move === 'tear') this.pitchKick.v += 1.4;
    else if (move === 'snap') { this.roll.v += 2.4; this.yawKick.v -= 2; }
    else if (move === 'slam') { this.pitchKick.v -= 4.2; this.dip.v -= 6; this.addTrauma(0.25); }
    else if (move === 'wall') { this.pitchKick.v -= 0.8; this.addTrauma(0.35); }
    else if (move === 'combo') { this.yawKick.v += 3; this.roll.v += 0.8; }
    else if (move === 'backhand') { this.yawKick.v += 5; this.roll.v += 1.8; }
    else if (move === 'jack') this.addTrauma(0.4);
    else { this.pitchKick.v -= 1.2; this.yawKick.v -= 1.6; }
  }

  sync(f: Frame, look: Readonly<LiveLook>): void {
    const { w, alpha, dt } = f, { player } = w, { pilot, mode } = player, seat = pilot.seat as Body | null;
    this.clock += dt;
    // Hanging on to a machine: blend the machine and put the pilot back on it, or the picture jitters.
    const held = seat ?? ('titan' in mode ? (mode.titan as Body) : 'boss' in mode ? (mode.boss as Body) : null);
    const within = inside(w), age = mode.k === 'boarding' ? w.tick + alpha - mode.since : 0;
    // Going up it from the ground, the eye is still the pilot's own, looking up at the hatch.
    const climbs = mode.k === 'latched' && mode.climb ? mode.climb : null;
    const robbed = !within && !climbs && (mode.k === 'latched' || mode.k === 'boarding') ? (mode.titan as Body) : null;
    // In front of the hatch as it is drawn, on its knees or not, and then in through it.
    const watching = robbed !== null && this.stand(robbed.id, 0.35 * smooth(clamp01((age - LEAN_IN) / (PILOT.seatAt - LEAN_IN))), this.target, this.sight);
    const torn = mode.k === 'ripPart' && mode.point ? (mode as Tear) : null;
    const fought = watching && mode.k === 'latched' && !!mode.lock;
    if (fought) this.trail(dt); else this.hanging = false;
    if (watching) {
      between(robbed, alpha, feet);
      this.target.add(feet); this.sight.add(feet);
    } else if (seat) {
      between(seat, alpha, this.target);
      this.target.y = this.ledge.at(this.target.y, seat, dt) + seat.eye;
    } else {
      const wantEye = mode.k === 'dead' ? 0.3 : pilot.eye;
      this.eye = this.fresh ? wantEye : ease(this.eye, wantEye, mode.k === 'dead' ? 5 : 16, dt);
      if (held) {
        between(held, alpha, this.target);
        this.target.x += pilot.pos.x - held.pos.x; this.target.y += pilot.pos.y - held.pos.y; this.target.z += pilot.pos.z - held.pos.z;
      } else {
        between(pilot, alpha, this.target);
        this.target.y = this.ledge.at(this.target.y, pilot as Body, dt);
      }
      this.target.y += this.eye;
      if (torn) this.cling(torn, w, alpha, dt); else this.along.set(0, 0, 0);
      if (climbs && this.stand(held.id, 0, this.scrap, this.sight)) {
        between(held, alpha, feet);
        this.sight.add(feet);
        this.scale(climbs, w.tick + alpha - climbs.since, held.radius);
        this.target.add(feet);
      }
    }

    if (!torn) this.clear = mode.k === 'hooked' && mode.loose && this.target.distanceTo(mode.to as THREE.Vector3) < PASSING.from ? PASSING.near : NEAR;

    // The simulation changes over at once; the eye takes a moment to follow.
    const doing = climbs ? 'climb' : mode.k === 'boarding' && within ? 'titan' : mode.k;
    if (this.mode !== doing) {
      this.mode = doing;
      this.ledge.cut();
      if (!this.fresh && this.last.distanceTo(this.target) < TELEPORT) {
        this.glide.subVectors(this.last, this.target);
        this.glideFor = this.glideLeft = GLIDE[doing] ?? 0.14;
      }
    }
    this.fresh = false;
    const pos = this.camera.position.copy(this.target);
    if (this.glideLeft > 0) {
      this.glideLeft = Math.max(0, this.glideLeft - dt);
      const left = smooth(this.glideLeft / this.glideFor);
      pos.addScaledVector(this.glide, left);
    }
    this.last.copy(pos);
    this.fixed = within ? 0 : ease(this.fixed, climbs || torn || watching && (mode.k !== 'latched' || mode.rip > 0 || !!mode.lock || player.buckUntil > 0) ? 1 : 0, 18, dt);
    if (mode.k !== 'boarding' || within) { this.before.yaw = look.yaw; this.before.pitch = look.pitch; }
    let { yaw, pitch } = this.before;
    if (this.fixed > 0.001 && torn) {
      // The mouse only turns the head a little: the hands are busy.
      const { x, y, z } = this.sight.sub(pos), { glance, was } = this, { clamp } = THREE.MathUtils, back = Math.exp(-BACK * dt), counts = (this.clung += dt) > HAULED ? 1 : 0;
      glance.yaw = clamp(glance.yaw * back + wrap(look.yaw - was.yaw) * counts, -GLANCE.yaw, GLANCE.yaw);
      glance.pitch = clamp(glance.pitch * back + (look.pitch - was.pitch) * counts, -GLANCE.pitch, GLANCE.pitch);
      yaw += wrap(Math.atan2(-x, -z) + glance.yaw - yaw) * this.fixed;
      pitch += (Math.atan2(y, Math.hypot(x, z)) + glance.pitch - pitch) * this.fixed;
    } else if (this.fixed > 0.001 && (watching || climbs)) {
      const { x, y, z } = this.sight.sub(pos);
      yaw += wrap(Math.atan2(-x, -z) - yaw) * this.fixed;
      pitch += (Math.atan2(y, Math.hypot(x, z)) - pitch) * this.fixed;
    }
    this.held = torn && { yaw, pitch };
    if (!torn) this.clung = this.glance.yaw = this.glance.pitch = 0;
    this.was.yaw = look.yaw; this.was.pitch = look.pitch;
    // A glory kill turns you to face whoever it is, and gives your aim back afterwards.
    const { glory } = player;
    if (glory) between(glory.target as Body, alpha, this.prey);
    this.finishing = ease(this.finishing, glory && w.tick - glory.since < PILOT.gloryHit + 6 ? 1 : 0, 20, dt);
    if (this.finishing > 0.01) {
      const x = this.prey.x - pos.x, y = this.prey.y + 1.25 - pos.y, z = this.prey.z - pos.z;
      yaw += wrap(Math.atan2(-x, -z) - yaw) * this.finishing;
      pitch += (Math.max(glory?.move === 'stomp' ? -1.15 : -0.6, Math.atan2(y, Math.hypot(x, z))) - pitch) * this.finishing;
    }
    // Landing in the seat: the last of the turn, and up from the floor to the window.
    const round = mode.k === 'boarding' && within ? 1 - smooth(clamp01((age - PILOT.seatAt) / (PILOT.boardTicks - PILOT.seatAt))) : 0;
    yaw += round * SWING * this.shake;
    pitch -= round * NOD * this.shake;

    // Hands straining at a hatch, or an ult building up, shake for as long as they last.
    const pull = mode.k === 'latched' || mode.k === 'ripPart' ? clamp01(mode.rip / Math.max(1, mode.need)) : 0;
    const typing = mode.k === 'latched' || mode.k === 'ripPart' ? mode.lock : null, lock = typing && typing.openAt === null ? 0.12 + 0.3 * (1 - timeLeft(typing, w.tick, alpha)) ** 2 : 0;
    const strain = Math.max(pull * 0.45, lock, mode.k === 'ult' ? clamp01((w.tick - mode.since) / 40) * 0.7 : 0, w.tick < player.buckUntil ? 0.35 + 0.6 * clamp01(1 - (player.buckUntil - w.tick) / PILOT.buckTicks) : 0);
    const shaking = Math.max(this.trauma, strain, this.rumble) ** 2 * this.shake;
    this.trauma = Math.max(0, this.trauma - dt * 1.5);
    const t = this.clock, wave = (a: number, b: number) => Math.sin(t * a) * 0.6 + Math.sin(t * b + 1.7) * 0.4;

    const body = (seat ?? pilot) as Body, speed = Math.hypot(body.vel.x, body.vel.z);
    const side = body.vel.x * Math.cos(look.yaw) - body.vel.z * Math.sin(look.yaw);
    const sliding = player.sliding > 0, wall = player.wall?.normal;
    const wallSide = wall ? -Math.sign(wall.x * Math.cos(look.yaw) - wall.z * Math.sin(look.yaw)) : 0;
    this.fall = ease(this.fall, mode.k === 'dead' ? 1 : 0, 4, dt);
    const lean = seat ? -side * 0.0035 : wallSide * 0.17 + (sliding ? 0.05 : 0) - side * 0.0022;
    const roll = this.roll.step(lean, dt) * this.shake + this.fall * 0.7;
    const dip = this.dip.step(0, dt), up = this.pitchKick.step(0, dt) * KICK * this.shake, turn = this.yawKick.step(0, dt) * KICK * this.shake;

    if (seat && body.grounded) {
      // A slow roll from foot to foot, driven by metres walked.
      const phase = (seat.titan.stride / 6.4) * Math.PI * 2, much = Math.min(1, speed / 7) * this.shake;
      pos.y += Math.abs(Math.sin(phase)) * 0.09 * much;
      pos.x += Math.cos(look.yaw) * Math.sin(phase) * 0.07 * much;
      pos.z -= Math.sin(look.yaw) * Math.sin(phase) * 0.07 * much;
    } else if (body.grounded && !sliding) {
      pos.y += Math.sin(t * (6 + speed * 0.9)) * 0.022 * Math.min(1, speed / 9) * this.shake;
    }
    pos.y += dip * (seat ? 0.5 : 0.32) * (0.35 + 0.65 * this.shake) + wave(61, 43) * 0.09 * shaking;
    pos.x += wave(53, 37) * 0.09 * shaking;
    this.camera.rotation.set(
      THREE.MathUtils.clamp(pitch + up + pull * 0.1 + wave(47, 71) * 0.035 * shaking, -1.55, 1.55),
      yaw + turn + wave(41, 67) * 0.035 * shaking,
      roll + (fought ? this.tilt * 0.8 * this.shake : 0) + wave(33, 59) * 0.05 * shaking,
    );

    // The faster, the wider. Slow motion narrows it, so aiming in the air feels like taking a breath.
    const fast = seat ? 0 : Math.max(0, Math.min(1, (Math.hypot(speed, body.vel.y * 0.6) - 10) / 22));
    const extra = this.wide.step(fast * 12 - (w.timeScale < 0.7 ? 9 : 0) - (mode.k === 'ult' ? 8 : 0), dt) * (0.4 + 0.6 * this.shake);
    const wide = THREE.MathUtils.clamp(this.fov + extra, 60, 140);
    const fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(wide / 2)) / (16 / 9)));
    if (Math.abs(fov - this.camera.fov) > 0.01 || this.clear !== this.camera.near) {
      this.camera.fov = fov; this.camera.near = this.clear;
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();
  }

  /** Where a sound or a blow came from, relative to the view: 0 is ahead, positive is right. */
  bearing(at: { x: number; z: number }): number {
    const dx = at.x - this.last.x, dz = at.z - this.last.z;
    return wrap(Math.atan2(dx, -dz) + this.camera.rotation.y);
  }
}
