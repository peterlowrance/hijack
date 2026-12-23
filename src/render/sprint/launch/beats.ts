// The show: clamps, spray, the deck going up behind the player, the boss coming through it, and the ram. It only
// follows the ride, the chase and the cameo, which the simulation sets off, so it looks the same however fast somebody runs.
import * as THREE from 'three';
import type { SimEvent } from '../../../game/core/events';
import type { RideNow, Sprint } from '../../../game/sprint';
import type { Fx } from '../../fx';
import { clamp01, type Frame } from '../../part';
import { SEA } from '../sea';
import type { Beats, Movable, Quake } from '../set';
import { BLOCKS, CLAMPS, clampAt } from './dock';

const WATER = 0xf2fbff, ICE = 0xd8f7ff, FIRE = 0xffa63a, SOOT = 0x24323c;
/** Seconds between one pair of clamps and the next, and how long an arm takes to fly back. */
const EACH = 0.12, FLING = 0.6;
/** Metres a second from which the bow throws water, and from which the wind shows. */
const WAVE = 5, WIND = 13;
const BOW = 152;
const UP = { x: 0, y: 1, z: 0 }, ASTERN = { x: -1, y: 0, z: 0 };
/** Seconds between two waves over the rail, and between two tongues of fire where the deck ends. */
const BREAKS = 1.9, BURNS = 0.07;
/** Seconds until the last block of ice is under water. */
const FLIGHT = 3.2;
const m = new THREE.Matrix4(), e = new THREE.Euler();
const p = new THREE.Vector3(), d = new THREE.Vector3();

export class LaunchBeats implements Beats {
  private blown = 0;
  private sprayAt = 0;
  private windAt = 0;
  /** Ticks at which the water came over the bow, and at which it ran into the ice. */
  private splashed = Infinity;
  private struck = Infinity;
  private wave = 0;
  private shaken = 0;
  private flip = 1;
  private drip = 1;
  private dripAt = 0;
  private breakAt = 0; private breaking = -1; private breakX = 0; private lee = 1;
  private burnAt = 0;

  constructor(private readonly s: Sprint, private readonly near: Movable, private readonly loose: Movable, private readonly fx: Fx, private readonly quake: Quake) {}

  event(ev: SimEvent): void {
    if (ev.t === 'ride' && ev.stage === 'splash') { this.splashed = this.wave = 0; }
    if (ev.t === 'ride' && ev.stage === 'hits') { this.struck = this.shaken = 0; this.ram(); }
    if (ev.t === 'cameo') this.boss(ev);
    if (ev.t === 'gone' && ev.look === 'floor') this.collapse(ev.at);
    if (ev.t === 'chase' && ev.stage === 'bites') this.bite(ev.at);
    if (ev.t === 'chase' && ev.stage === 'blasts') this.blast(ev.at);
  }

  sync(f: Frame, ride: Readonly<RideNow>, now: number): void {
    const { from } = this.s.ride;
    if (from !== null) this.clamps((now - from) / 60, ride.offset);
    if (this.splashed < Infinity) this.drench((this.splashed += f.gameDt));
    if (this.struck < Infinity) this.settle((this.struck += f.gameDt), f);
    for (const c of this.s.cameos) if (c.from !== null && !c.over && now > c.from && f.time >= this.dripAt) {
      // The sea it stood in runs off it for as long as it is up there, and boils round its feet.
      this.dripAt = f.time + 0.06;
      const { to } = c.def, s = (this.drip = -this.drip), k = (f.time * 5.7) % 1;
      this.fx.spray(p.set(to.x - 1.5, to.y + 5 + k * 4, to.z + s * (1.5 + k * 3)), d.set(-0.3, -0.2, s * 0.5), 0.55, 2, 3, 0.4, WATER);
      this.fx.spray(p.set(to.x - 3, -3, to.z + s * (2 + k * 3)), UP, 1.3, 1, 9, 0.25, WATER);
    }
    const { x, y } = f.camera.position;
    if (ride.speed > WAVE && ride.stage !== 'slides' && f.time >= this.sprayAt) {
      // Off the bow, and up past the rail a little way ahead of the player.
      this.sprayAt = f.time + 0.09;
      const s = (this.flip = -this.flip), hard = clamp01(ride.speed / 24);
      this.fx.spray(p.set(BOW - 6, SEA + 2, s * 11), d.set(-0.5, 0.75, s * 0.6).normalize(), 2.2, 2, 9 + 9 * hard, 0.25, WATER);
      this.fx.spray(p.set(x + 14 + 16 * hard, SEA + 1, s * 13), d.set(-0.6, 0.8, s * 0.15).normalize(), 1 + 0.8 * hard, 1, 14 + 6 * hard, 0.16, WATER);
    }
    if (ride.stage === 'drifts' || ride.stage === 'last') this.breakers(x, f.time);
    this.burn(f, now);
    if (ride.speed > WIND && f.time >= this.windAt) { this.windAt = f.time + 0.07; this.fx.rush(p.set(x + 16, y + 3, 0), ASTERN, 1, 11, 6); }
  }

  /** One pair after another towards the bow: a bang, sparks, and the arm flies back against the wall. */
  private clamps(t: number, offset: number): void {
    const n = Math.min(CLAMPS.count, Math.floor(t / EACH) + 1);
    for (; this.blown < n; this.blown++) for (const s of [-1, 1]) {
      p.set(CLAMPS.from + this.blown * CLAMPS.step - offset, 0.8, s * 12.4);
      // The ones beside the player go off like charges; further on it is flash after flash into the distance.
      if (this.blown < 5) this.fx.explosion(p, 2.4, FIRE, SEA); else this.fx.muzzleFlash(p, UP, 3.6, FIRE);
      this.fx.sparks(p, d.set(0, 0.8, -s * 0.6), 12, FIRE, 15);
      this.fx.smoke(p, 1.6, 2, 0.9);
      if (this.blown < 5) this.quake(p, 0.4, 45);
      this.fx.shed(p.set(p.x + 3, 3, s * 14), 1.2);
    }
    if (t > CLAMPS.count * EACH + FLING + 0.2) return;
    for (let i = 0; i < CLAMPS.count * 2; i++) {
      const k = clamp01((t - Math.floor(i / 2) * EACH) / FLING);
      // Overshoots and falls back a little: it is heavy.
      if (k > 0) this.near.put(i, clampAt(i, 1 - (1 - k) ** 3 + 0.12 * Math.sin(k * Math.PI)));
    }
  }

  /** The bow digs in, and a wall of water runs from there to the stern along both rails. */
  private drench(t: number): void {
    const { fx } = this;
    for (; this.wave < 26 && t > this.wave * 0.05; this.wave++) for (const s of [-1, 1]) {
      const back = this.wave * 11, big = 1 - this.wave / 90;
      p.set(BOW - 4 - back, SEA + 4, s * 14.5);
      fx.spray(p, d.set(-0.3, 1, s * 0.05).normalize(), 4.4 * big, 5, 27 * big, 0.14, WATER);
    }
    if (this.wave >= 26) this.splashed = Infinity;
  }

  /** A wave breaks along one rail, from ahead of the player to behind them, then along the other. */
  private breakers(x: number, time: number): void {
    if (time >= this.breakAt) { this.breakAt = time + BREAKS; this.breaking = 0; this.breakX = x + 30; this.lee = -this.lee; }
    if (this.breaking < 0 || time < this.breakAt - BREAKS + this.breaking * 0.05) return;
    const k = Math.sin((this.breaking / 14) * Math.PI);
    this.fx.spray(p.set(this.breakX - this.breaking * 3.2, -3, this.lee * 13.5), d.set(-0.35, 1, -this.lee * 0.12).normalize(), 2 + 1.6 * k, 3, 13 + 9 * k, 0.18, WATER);
    if (++this.breaking > 14) this.breaking = -1;
  }

  /** Fire stands along the torn edge of the deck. */
  private burn(f: Frame, now: number): void {
    const { chase } = this.s, { fx } = this;
    if (!chase || chase.from === null || now < chase.from || this.s.doneAt !== null) return;
    if (f.time >= this.burnAt) {
      this.burnAt = f.time + BURNS;
      const k = (f.time * 7.9) % 1, z = (k * 2 - 1) * 10;
      fx.spray(p.set(chase.at - 1 - k * 3, -2, z), d.set(0.1, 1, 0).normalize(), 1.7, 1, 11, 0.2, FIRE);
      if (k < 0.4) fx.smoke(p.set(chase.at - 3, 3, z), 3, 1, 2, SOOT);
    }
  }

  /** A charge goes off along the hull. */
  private blast(at: { x: number; y: number; z: number }): void {
    const { fx } = this;
    fx.explosion(at, 2.5, FIRE, SEA);
    fx.debris(p.set(at.x, at.y + 1.5, at.z), d.set(0.4, 0.9, -Math.sign(at.z) * 0.3).normalize(), 5, 0.35, 12, at.y);
    this.quake(at, 0.3, 30);
  }

  /** A stretch of deck goes: it blows from below, and what flies furthest overtakes the player. */
  private collapse(at: { x: number; y: number; z: number }): void {
    const { fx } = this;
    for (const z of [-7, 1, 8]) fx.explosion(p.set(at.x - 1, at.y + 0.5, z), 4, FIRE, SEA);
    fx.debris(p.set(at.x + 3, at.y + 2, at.z), d.set(0.75, 0.65, 0), 9, 0.6, 26, at.y);
    fx.dustWall(p.set(at.x + 4, at.y + 0.2, at.z), 2, 16, 1.7, 8, -Math.PI / 2, 0.7);
    this.quake(p, 0.55, 60);
  }

  /** It has caught up: a blast at the player's heels. */
  private bite(at: { x: number; y: number; z: number }): void {
    this.fx.explosion(p.set(at.x + 3, at.y + 0.8, at.z), 4.5, FIRE, at.y);
    this.fx.debris(p, d.set(0.7, 0.7, 0), 8, 0.4, 18, at.y);
    this.quake(p, 0.8, 40);
  }

  private boss({ at, stage }: Extract<SimEvent, { t: 'cameo' }>): void {
    const { fx } = this;
    if (stage === 'enters' || stage === 'leaves') this.breach(at, stage === 'enters');
    else if (stage === 'slams') {
      fx.shockwave(p.set(at.x, at.y + 0.1, at.z), 9, ICE);
      fx.groundCrack(p, 6, 12);
      fx.splinters(p, 14, 1.5, 15, at.y, ICE);
      fx.debris(p, UP, 12, 0.4, 14, at.y);
      fx.dustWall(p.set(at.x, at.y + 0.2, at.z), 2, 11, 1.4, 10);
      this.quake(p, 0.9, 50);
    } else if (stage === 'swings') {
      // Its claw goes through the air right behind the player.
      const s = Math.sign(at.z);
      fx.splinters(p.set(at.x, 3, at.z - s * 4), 12, 1.2, 18, SEA, ICE);
      fx.spray(p, d.set(0, 0.4, -s), 1.6, 8, 20, 0.4, WATER);
      this.quake(p, 0.7, 40);
    }
  }

  /** The Icebreaker comes up through the hatch, or goes back down. */
  private breach(at: { x: number; y: number; z: number }, up: boolean): void {
    const { fx } = this;
    p.set(at.x, 0, at.z);
    if (!up) { for (const s of [-1, 1]) fx.spray(p.set(at.x, SEA + 3, s * 7), d.set(0, 1, s * 0.35).normalize(), 2.4, 6, 20, 0.2, WATER); return; }
    fx.explosion(p.set(at.x - 3, 1, at.z), 8, FIRE, -9);
    fx.splinters(p.set(at.x, 0, at.z), 26, 2.6, 26, -9, ICE);
    fx.debris(p, UP, 22, 0.55, 22, -9);
    fx.sparks(p, UP, 26, FIRE, 28);
    for (const z of [-7, 0, 7]) fx.spray(p.set(at.x - 7, -1, at.z + z), d.set(-0.15, 1, 0), 3, 5, 25, 0.2, WATER);
    fx.dustWall(p.set(at.x, 0.2, at.z), 9, 24, 2, 12);
    fx.flash(p.set(at.x, 6, at.z), 0x9feaff, 700, 60, 0.6);
  }

  /** Aground. Ice breaks over the bow and everything that lies loose leaves the deck. */
  private ram(): void {
    const { fx } = this;
    for (const z of [-11, -4, 4, 11]) {
      fx.splinters(p.set(BOW - 2, 6, z), 9, 3.4, 24, 0, ICE);
      fx.debris(p, d.set(-0.6, 0.8, 0), 6, 0.9, 20, 0, ICE);
      fx.spray(p, d.set(-0.5, 0.85, 0), 3.2, 4, 20, 0.35, WATER);
    }
    fx.dustWall(p.set(BOW, 0.2, 0), 4, 40, 2.6, 16, Math.PI / 2, 1);
  }

  /** Blocks as big as a car, thrown up over the gate. All of them come down in the water beside the ship. */
  private tumble(t: number): void {
    for (let i = 0; i < BLOCKS; i++) {
      const s = i % 2 ? 1 : -1, k = ((i * 7) % BLOCKS) / BLOCKS, late = t - k * 0.35;
      this.loose.show(i, late > 0 && t < FLIGHT);
      if (late <= 0) continue;
      const up = 15 + 7 * k, y = 7 + up * late - 11 * late * late;
      this.loose.put(i, m.makeRotationFromEuler(e.set(late * (2 + k * 3), i, late * (3 - k * 2))).setPosition(BOW - 1 - (9 + 9 * k) * late, y, s * (3 + 4 * k + (5 + 3 * k) * late)));
    }
  }

  /** The jolt runs back along the deck; after that only snow comes down, and it is quiet. */
  private settle(t: number, f: Frame): void {
    for (; this.shaken < 14 && t > this.shaken * 0.06; this.shaken++) {
      const { x } = f.camera.position, at = x + 34 - this.shaken * 5;
      for (const s of [-1, 1]) {
        this.fx.dust(p.set(at, 0.1, s * (3 + (this.shaken % 3) * 2.6)), 1.1, 3);
        this.fx.debris(p, UP, 2, 0.24, 8, 0, ICE);
        this.fx.shed(p.set(at, 9, s * 9), 1);
      }
    }
    this.tumble(t);
    if (t > FLIGHT) this.struck = Infinity;
  }
}

