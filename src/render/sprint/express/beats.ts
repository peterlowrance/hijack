// The show: lightning beside the train, a train that comes the other way, glass that goes pane by pane, the bridge and its great gate that go down, a second train that catches up,
// and the first one diving into the clouds. It only follows the way points and the Stormcaller, so it looks the same however fast somebody runs.
import * as THREE from 'three';
import { CARS, OTHERS, TRAIN } from '../../../game/content/sprints/skycity.express';
import type { SimEvent } from '../../../game/core/events';
import type { RideNow } from '../../../game/sprint';
import type { ArenaPlan } from '../../kits/types';
import { clamp01, findBody, smooth, type Frame } from '../../part';
import type { Beats, Props } from '../set';
import { spot, type Item } from '../stage';
import { carriages, pane, PANES, RAILS } from './cars';
import { bridge, brink, CLOCK, clock, gateFeet, gateLegs, gateTop, JOINT, overpass, STRETCH, thunderhead, WALL } from './line';

const BOLT = 0xffe21f, FIRE = 0xffa63a, CLOUD = 0xffffff, SOOT = 0x1b2036;
const UP = { x: 0, y: 1, z: 0 }, DOWN = { x: 0, y: -1, z: 0 }, ASTERN = { x: -1, y: 0, z: 0 };
/** Places in the list of loose things. */
const FIRST = Object.keys(CARS).length, SECOND = OTHERS.length, STORMY = FIRST + SECOND, NEAR = STORMY + 1, BESIDE = 12, OVER = NEAR + BESIDE, STUMP = OVER + BESIDE, SPANS = 3, TOWER = STUMP + 1 + SPANS, PANE = TOWER + 3, ROADS = PANE + PANES.length, FACE = ROADS + 3;
/** Metres of bridge that are drawn behind the player. */
const BEHIND = 120;
/** The train that comes the other way: the way point that brings it, how far off it is then, and how fast it goes by. */
const PASSES = { on: 3, from: 330, speed: 110 } as const;
/** The second one starts this far back and takes so long to draw level. */
const CATCHES = { metres: 236, seconds: 2.7 } as const;
/** Metres from the engine to the end of the bridge once it breaks, and how near that comes while anybody is still on the first train. */
const BREAKS = { from: 58, near: 18 } as const;
/** The great gate of the bridge: metres beyond the end of it, how far off it is first seen, seconds from the Stormcaller's leap to its blow, seconds the gate holds after that, and how long it is there. */
const GATE = { beyond: 18, first: 340, blow: 1.25, holds: 0.3, gone: 5 } as const;
/** Roads across the line, in the metres of the world: all of them gone by before the bridge breaks, so that nothing is in front of that. */
const CROSSES = [90, 330, 570] as const;
/** Out of the haze ahead, and up to full height over so many metres. */
const HAZE = 370, RISE = 60;
/** Seconds between one pane and the next. */
const SHATTERS = 0.11;
/** A carriage over the edge: the last blast throws it up and out past whoever is on the train beside it, so that they see it go; those far behind only drop. How hard it falls and tips, and seconds until it is under. */
const DIVES = { ahead: 48, up: 17, behind: 10, near: 4, drop: 7, tip: 0.3, gone: 4 } as const;
/** Where each carriage ends, of both trains. */
const ENDS = [...Object.values(CARS), ...OTHERS].map(([, to]) => to);
/** A carriage that is blown off behind the player. Some fly past, over the side and into the clouds ahead, where they are seen; the others stay behind: metres a second along, up and out, how hard it falls, turns, and seconds until it is gone. */
const BLOWN = { past: { along: 34, up: 21, out: 15 }, back: { along: -26, up: 11, out: 7 }, drop: 8, roll: 1.5, yaw: 0.5, pitch: 0.5, gone: 4 } as const;
/** Carriages of the first train that fly past; every one of the second does. */
const PAST: ReadonlySet<number> = new Set([0, 2, 4, 5]);
/** Seconds between two bolts into the last carriage there is. */
const BURNS = 0.34;
const [, ENGINE] = CARS.engine;
/** Seconds the clock takes to the floor. */
const LANDS = Math.sqrt((CLOCK.y + 2.2 - CLOCK.r) / 11);
const m = new THREE.Matrix4(), leg = new THREE.Matrix4(), e = new THREE.Euler(), p = new THREE.Vector3(), q = new THREE.Vector3(), d = new THREE.Vector3();

/** Which side the second track is on, and which side the first box stands on. */
export const sideOf = ({ doors }: ArenaPlan): number => Math.sign(doors[0].at.z);
export function loose(rnd: () => number, plan: ArenaPlan): Item[] {
  const s = sideOf(plan), k = Math.sign(plan.solids[plan.looks.indexOf('load')].c.z), at = spot(0, 0, 0), one = (key: string, draw: Item['draw']): Item => ({ key, draw, at });
  return [
    ...carriages(rnd, s, k).map(({ draw }, i) => one(`car${i}`, draw)), one('storm', thunderhead(rnd)),
    ...Array.from({ length: BESIDE * 2 }, () => one('bridge', bridge)), one('brink', brink(rnd)), ...Array.from({ length: SPANS }, () => one('bridge', bridge)),
    one('gate-feet', gateFeet), one('gate-legs', gateLegs), one('gate-top', gateTop(s)), ...PANES.map(() => one('pane', pane)),
    ...CROSSES.map(() => one('overpass', overpass)), one('clock', clock),
  ];
}

export class ExpressBeats implements Beats {
  /** Side of the second track. */
  private readonly s: number;
  /** The middle of each carriage along x, and seconds since it went over the edge. */
  private readonly at = [...Object.values(CARS), ...OTHERS].map(([a, b]) => (a + b) / 2);
  private readonly over = Object.values(CARS).map(() => -1);
  /** Seconds since each carriage of either train was blown off. */
  private readonly blown = ENDS.map(() => -1);
  private readonly top: number; private readonly land: number;
  /** Seconds since the other train came into view, since the second one did, and since the bridge broke. */
  private passes = -1; private catches = -1; private broke = -1;
  /** Where the first bridge ends. */
  private edge = Infinity;
  private level = false; private leapt = false;
  /** Where the player is along x. */
  private eye = 0;
  private windAt = 0; private sparkAt = 0; private burnAt = 0; private flickAt = 0; private burnsAt = 0;
  private n = 0;
  /** Metres the gate still is from where it will be struck. Infinity until it is in sight. */
  private far = Infinity; private burning = 0;
  /** Seconds since the panes began to go, and since the train ran into the wall. */
  private shatters = -1; private arrived = -1;
  private readonly boss = new THREE.Vector3(0, -99, 0);

  constructor(private readonly on: Props) {
    const { s, loose: stage, gate } = on, across = s.ways.findIndex((w) => w.hook);
    this.s = Math.sign(s.ways[across].at.z);
    this.land = across; this.top = s.cameos[1].def.on;
    for (let i = 0; i < FIRST; i++) { stage.put(i, m.makeTranslation(this.at[i], 0, 0)); stage.show(i, true); }
    for (let i = 0; i < BESIDE; i++) stage.show(OVER + i, true);
    for (let i = 0; i < PANES.length; i++) { stage.put(PANE + i, m.makeTranslation(PANES[i], 0, 0)); stage.show(PANE + i, true); }
    gate(false);
  }

  event(ev: SimEvent): void {
    if (ev.t === 'strike') { if (ev.stage === 'marks') this.aim(ev.at); else this.hit(ev.at); }
    else if (ev.t === 'cameo') {
      // Its first blow is for the bridge, all others are for somebody who stands about.
      if (ev.stage === 'enters') this.rise(); else if (ev.stage === 'aims') this.aim(ev.at); else if (ev.stage === 'slams') { if (this.broke < 0) this.shatter(ev.at); else this.hit(ev.at); } else if (ev.stage === 'leaves') this.flash();
    } else if (ev.t === 'ride' && ev.stage === 'hits') this.arrive();
    else if (ev.t === 'chase' && ev.stage === 'blasts') this.graze(ev.at); else if (ev.t === 'chase' && ev.stage === 'bites') this.bite(ev.at);
  }

  sync(f: Frame, ride: Readonly<RideNow>, now: number): void {
    const { s } = this.on, { x } = f.camera.position, dt = f.gameDt;
    this.eye = x;
    if (this.passes < 0 && s.reached >= PASSES.on) this.passes = 0;
    const next = s.cameos[1];
    if (!this.leapt && next.from !== null && now >= next.from) { this.leapt = true; this.leap(next.def.to); }
    if (this.catches < 0 && s.reached >= this.top) this.catches = 0;
    if (this.catches >= 0) this.catchUp((this.catches += dt), f); else if (this.passes >= 0) this.goBy((this.passes += dt), x);
    if (this.broke >= 0) this.crumble((this.broke += dt), dt, ride.speed, f);
    this.lines(x, ride.gone);
    this.roads(x, ride.gone);
    this.tower(dt, ride.speed);
    this.panes(x, dt);
    this.clocks(dt, ride.offset);
    this.dive(dt);
    this.comesApart(f, now);
    this.ridden(f, now);
    if (ride.speed > 12 && f.time >= this.windAt) {
      // Streaks of air past the eyes, never across the middle of the view.
      this.windAt = f.time + 0.045;
      const k = this.n++ % 2 ? 1 : -1;
      this.on.fx.rush(p.set(x + 16, 3.2, f.camera.position.z + k * 8), ASTERN, 1, 5, 9);
    }
  }

  // ---------- what the trains run on ----------

  /** Stretch after stretch of both bridges, always the same ones: what falls behind is sent round to the front. */
  private lines(x: number, gone: number): void {
    const { loose: stage } = this.on, { s } = this, start = Math.floor((x - BEHIND + gone) / STRETCH) * STRETCH - gone;
    for (let i = 0; i < BESIDE; i++) {
      const at = start + i * STRETCH, stands = at + STRETCH / 2 <= this.edge;
      stage.show(NEAR + i, stands);
      if (stands) stage.put(NEAR + i, this.straight(at, 0, s < 0));
      stage.put(OVER + i, this.straight(at, s * TRAIN.track, s > 0));
    }
  }
  /** The mast is on its +z side unless it is turned round. */
  private readonly straight = (x: number, z: number, right: boolean): THREE.Matrix4 => m.makeRotationY(right ? 0 : Math.PI).setPosition(x, 0, z);

  /** The end of the first bridge: it comes nearer, but reaches the engine only once nobody is left on it. */
  private crumble(t: number, dt: number, speed: number, f: Frame): void {
    const { s, loose: stage, fx } = this.on, was = this.edge, { from, near } = BREAKS;
    if (s.reached >= this.land) this.edge -= speed * dt;
    else this.edge = ENGINE + near + (from - near) * Math.exp((-t * speed) / (from - near));
    const here = this.edge > f.camera.position.x - BEHIND;
    stage.show(STUMP, here);
    if (here) stage.put(STUMP, m.makeTranslation(this.edge, 0, 0));
    for (let i = 0; i < SPANS; i++) {
      const late = t - i * 0.28, falls = Math.max(0, late);
      stage.show(STUMP + 1 + i, falls < 3.4);
      if (falls < 3.4) stage.put(STUMP + 1 + i, m.makeRotationFromEuler(e.set(0.12 * falls * falls * (i % 2 ? 1 : -1), 0, -0.2 * falls * falls)).setPosition(this.edge + STRETCH * (i + 0.5) + 2, -9 * falls * falls, 0));
    }
    for (let i = 0; i < FIRST; i++) if (this.over[i] < 0 && this.edge < this.at[i] + 4 && was < Infinity) this.tips(i);
    if (here && f.time >= this.burnAt) {
      this.burnAt = f.time + 0.08;
      const k = ((this.n++ * 5) % 7) - 3;
      fx.spray(p.set(this.edge - 1, RAILS, k), d.set(-0.4, 1, 0).normalize(), 1.8, 1, 10, 0.2, FIRE);
      if (this.n % 3 === 0) fx.smoke(p.set(this.edge - 2, RAILS + 5, k), 4, 1, 1.6, SOOT);
    }
  }
  private tips(i: number): void {
    const { fx, quake } = this.on, x = this.at[i];
    this.over[i] = 0;
    fx.explosion(p.set(x - 9, FOOT, 0), 4.5, FIRE, -60);
    fx.sparks(p, UP, 16, BOLT, 18);
    fx.debris(p, UP, 7, 0.6, 14, -60);
    quake(p, 0.5, 60);
  }

  /** One carriage after another goes over the edge nose first, a little faster than the train beside it, into the clouds. */
  private dive(dt: number): void {
    const { loose: stage, fx } = this.on;
    for (let i = 0; i < FIRST; i++) {
      if (this.over[i] < 0 || this.over[i] > DIVES.gone) continue;
      const was = this.over[i], t = (this.over[i] += dt), thrown = i >= FIRST - DIVES.near, x = this.at[i] + (thrown ? DIVES.ahead : DIVES.behind) * t, y = (thrown ? DIVES.up * t : 0) - DIVES.drop * t * t;
      if (t > DIVES.gone) { stage.show(i, false); continue; }
      stage.put(i, m.makeRotationFromEuler(e.set(0.12 * t * t * (i % 2 ? 1 : -1), 0.05 * t * t * this.s, (thrown ? 0.2 * Math.sin(Math.min(Math.PI, t * 4)) : 0) - DIVES.tip * t * Math.min(1.2, t))).setPosition(x, y, 0));
      // Through the tops of the clouds
      if (was < 2.5 && t >= 2.5) { fx.spray(p.set(x + 6, -34, 0), UP, 7, 6, 17, 0.5, CLOUD); fx.flash(p.setY(-24), FIRE, 300, 40, 0.4); }
      // Not for long, or it would hang in front of the Stormcaller, who comes back through it
      if (thrown && Math.floor(was * 14) !== Math.floor(t * 14)) fx.smoke(p.set(x - 8, y - 1, 0), 3, 1, 0.8, SOOT);
    }
  }

  // ---------- what comes from behind ----------

  /** Whatever the chase has passed goes, one carriage at a time. Once you have left it, the rest of the first train goes over the edge instead. */
  private comesApart(f: Frame, now: number): void {
    const { s: { chase, reached }, loose: stage, fx, quake } = this.on, { blown } = this;
    for (let i = 0; i < ENDS.length; i++) {
      const first = i < FIRST;
      if (blown[i] < 0) {
        if (chase.at < ENDS[i] || (first && (reached >= this.land || this.over[i] >= 0))) continue;
        blown[i] = 0; if (first) this.over[i] = Infinity;
        this.blow(i);
      }
      if (blown[i] > BLOWN.gone) continue;
      const t = (blown[i] += f.gameDt), { along, up, out } = BLOWN[!first || PAST.has(i) ? 'past' : 'back'], side = this.s * (along < 0 && i % 4 === 1 ? -1 : 1);
      if (t > BLOWN.gone) { stage.show(i, false); continue; }
      const x = this.at[i] + along * t, y = up * t - BLOWN.drop * t * t, z = this.lane(i) + side * out * t;
      stage.put(i, m.makeRotationFromEuler(e.set(side * BLOWN.roll * t, -side * BLOWN.yaw * t, BLOWN.pitch * Math.sin(t * 2))).setPosition(x, y, z));
      if (along > 0 && Math.floor((t - f.gameDt) * 11) !== Math.floor(t * 11)) { fx.smoke(p.set(x - 9, y - 2, z), 2.6, 1, 0.9, SOOT); fx.sparks(p, ASTERN, 3, FIRE, 10); }
    }
    // The last one there is burns, and more bolts go into it: that is what somebody sees who looks round.
    if (chase.from === null || now < chase.from || f.time < this.burnsAt || this.eye - chase.at > 60) return;
    this.burnsAt = f.time + BURNS;
    const k = this.n++, i = ENDS.findIndex((_, n) => blown[n] < 0 && this.over[n] !== Infinity && !(n < FIRST && reached >= this.land)), z = this.lane(i), rear = (i < FIRST ? Object.values(CARS)[i] : OTHERS[i - FIRST])[0], x = Math.max(rear, Math.min(chase.at, this.eye - 5)), top = i > 2 && i < 6 ? TRAIN.low : 0;
    p.set(x, top, z + ((k * 3) % 7) - 3);
    fx.lightning(q.set(x - 6, 44, z - this.s * 12), p, BOLT, 0.4, 0.3);
    fx.sparks(p, UP, 7, BOLT, 12);
    fx.spray(p.set(rear + 0.5, top - 1, z + (k % 5) * 1.6 - 3.2), UP, 2.2, 1, 9, 0.25, FIRE);
    quake(p, 0.12, 30);
  }
  /** Which track a carriage is on. */
  private lane(i: number): number { return i < FIRST ? 0 : this.s * TRAIN.track; }

  /** Out of its hand, over your head and into the carriage behind you. */
  private blow(i: number): void {
    const { fx, quake } = this.on, x = this.at[i], z = this.lane(i);
    fx.lightning(q.set(x - 8, 60, z - this.s * 16), p.set(x, 0, z), BOLT, 1.2, 0.45);
    fx.lightning(this.hand(), p, BOLT, 0.5, 0.45);
    fx.beam(q.set(x, 60, z), p, 1.6, BOLT, 0.3);
    fx.titanExplosion(p.setY(-1), 1.15, FIRE, -60);
    fx.explosion(p.set(ENDS[i] - 1, -1, z), 6, FIRE, -60);
    // Some of it rains down past you
    fx.debris(p, d.set(0.8, 0.62, 0).normalize(), 16, 0.7, 30, -60);
    fx.sparks(p, d, 26, BOLT, 30);
    quake(p, 0.75, 70);
  }
  /** A bolt that only just misses the train, a little ahead of you: down along its side. */
  private graze({ x, y, z }: SimAt): void {
    const { fx, quake } = this.on, side = Math.sign(z), at = (this.on.s.reached >= this.land ? this.s * TRAIN.track : 0) + z * 1.05;
    fx.lightning(q.set(x + 5, 52, at + side * 9), p.set(x, y - 2.5, at), BOLT, 0.55, 0.32);
    fx.sparks(p, d.set(-0.7, 0.6, side * 0.4).normalize(), 14, BOLT, 17);
    fx.explosion(p, 2.2, FIRE, -60);
    quake(p, 0.22, 30);
  }
  /** It has caught up with whoever stands there: right behind them, into the roof. */
  private bite({ y, z }: SimAt): void {
    const { fx, quake } = this.on;
    fx.lightning(q.set(this.eye - 6, y + 50, z), p.set(this.eye - 1.6, y, z), BOLT, 1.1, 0.4);
    for (let i = 0; i < 6; i++) fx.lightning(p, q.set(this.eye + Math.cos(i) * 4.5, y + 0.4, z + Math.sin(i * 2.1) * 4), BOLT, 0.12, 0.35);
    fx.explosion(p, 3, FIRE, y); fx.sparks(p, UP, 22, BOLT, 16);
    quake(p, 0.8, 30);
  }

  // ---------- what it goes past ----------

  private roads(x: number, gone: number): void {
    const { loose: stage } = this.on;
    for (let i = 0; i < CROSSES.length; i++) {
      const at = CROSSES[i] - gone, up = clamp01((x + HAZE - at) / RISE), there = up > 0 && at > x - BEHIND;
      stage.show(ROADS + i, there);
      if (there) stage.put(ROADS + i, m.makeScale(1, smooth(up), 1).setPosition(at, 0, 0));
    }
  }

  /** The gate comes up over the roofs while you climb, takes the bolt, holds for a breath, and goes over sideways behind the Stormcaller, breaking in two. */
  private tower(dt: number, speed: number): void {
    const { s, loose: stage, fx, quake } = this.on;
    if (this.far === Infinity) { if (s.reached < this.top - 2) return; this.far = GATE.first; }
    const t = this.broke, x = (t < 0 ? ENGINE + BREAKS.from : this.edge) + GATE.beyond + this.far, there = t < GATE.gone && x > this.eye - BEHIND;
    for (let i = 0; i < 3; i++) stage.show(TOWER + i, there);
    if (!there) return;
    if (t < 0) this.far += ((this.catches < 0 ? speed * (GATE.blow + 0.5) : speed * Math.max(0, GATE.blow - this.catches)) - this.far) * (1 - Math.exp(-dt * 1.7));
    else this.far = 0;
    const up = t < 0 ? smooth(clamp01((GATE.first - this.far) / RISE)) : 1, falls = Math.max(0, t - GATE.holds), snaps = Math.max(0, falls - 0.7), sinks = Math.max(0, falls - 1.7);
    const over = Math.min(1.7, (t >= 0 ? 0.02 * Math.sin(Math.min(t, GATE.holds) * 50) : 0) + 0.21 * falls * falls), y = RAILS - 8 * sinks * sinks;
    stage.put(TOWER, m.makeScale(1, up, 1).setPosition(x, RAILS, 0));
    leg.makeRotationFromEuler(e.set(-this.s * over, 0, 0.3 * over)).scale(p.set(1, up, 1)).setPosition(x, y, 0);
    stage.put(TOWER + 1, leg);
    stage.put(TOWER + 2, m.makeRotationFromEuler(e.set(-this.s * 0.3 * snaps * snaps, 0, 0.1 * snaps)).setPosition(0, JOINT, 0).premultiply(leg));
    if (t < 0) return;
    const was = this.burning; this.burning = t;
    if (was < GATE.holds && t >= GATE.holds) for (const k of [1, -1]) { fx.explosion(p.set(0, 3, k * 8.4).applyMatrix4(leg), 7, FIRE, -60); fx.debris(p, UP, 7, 1.2, 20, -60); }
    if (was < GATE.holds + 0.7 && snaps > 0) { for (const k of [1, -1]) { fx.explosion(p.set(0, JOINT, k * 8.4).applyMatrix4(leg), 8, FIRE, -60); fx.sparks(p, DOWN, 18, BOLT, 22); } fx.debris(p, DOWN, 10, 1.6, 18, -60); quake(p, 0.7, 260); }
    if (Math.floor(was * 9) !== Math.floor(t * 9) && falls > 0) { fx.smoke(p.set(0, JOINT + 2, ((this.n++ % 3) - 1) * 8).applyMatrix4(leg), 6, 1, 1.7, SOOT); fx.sparks(p, UP, 4, FIRE, 12); }
    // Down through the tops of the clouds
    if (was < 3.1 && t >= 3.1) { for (let i = 0; i < 4; i++) fx.spray(p.set(x - 6 + i * 5, -30, -this.s * (18 + i * 13)), UP, 8, 5, 24, 0.5, CLOUD); fx.flash(p.setY(-16), FIRE, 700, 80, 0.5); quake(p, 0.8, 300); }
  }

  /** One bolt into the glass carriage as you come up to it, and pane after pane goes, away from you. */
  private panes(x: number, dt: number): void {
    const { loose: stage, fx, quake } = this.on;
    if (this.shatters < 0) {
      if (x < CARS.glass[0] - 5) return;
      this.shatters = 0;
      p.set(CARS.glass[0] + 1, TRAIN.low + 4.9, -this.s * 3);
      fx.lightning(q.set(p.x + 6, 50, p.z - this.s * 14), p, BOLT, 0.7, 0.4); fx.sparks(p, UP, 20, BOLT, 14); quake(p, 0.5, 40);
    }
    const was = this.shatters, t = (this.shatters += dt);
    if (was > SHATTERS * PANES.length) return;
    for (let i = 0; i < PANES.length; i++) {
      const at = PANES[i];
      if (was > i * SHATTERS || t <= i * SHATTERS) continue;
      stage.show(PANE + i, false);
      for (const k of [1, -1]) {
        fx.debris(p.set(at, TRAIN.low + 2.8, k * (TRAIN.half - 0.3)), d.set(-0.5, 0.35, -k * 0.7).normalize(), 5, 0.26, 7, TRAIN.low, CLOUD);
        fx.lightning(q.set(at - 1.7, TRAIN.low + 4.4, p.z), p.setX(at + 1.7).setY(TRAIN.low + 4.4), BOLT, 0.12, 0.3);
        fx.sparks(p.setY(TRAIN.low + 2.6), d, 4, CLOUD, 9);
      }
    }
  }

  /** The clock on the wall of the terminus. The crash shakes it loose. */
  private clocks(dt: number, offset: number): void {
    const { s, loose: stage, fx, quake } = this.on, x = WALL - offset - 0.3, floor = -2.2 + CLOCK.r;
    if (s.reached < this.land) return;
    const was = this.arrived, t = was < 0 ? 0 : (this.arrived += dt), hangs = Math.min(0.5, t), falls = Math.max(0, t - 0.7), rolls = Math.max(0, falls - LANDS), turns = (2.4 * rolls) / (1 + 0.5 * rolls);
    stage.show(FACE, true);
    stage.put(FACE, m.makeRotationFromEuler(e.set(0, -Math.PI / 2, this.s * (0.5 * hangs * hangs + turns), 'YXZ')).setPosition(x - 1.5 * clamp01(falls * 2), Math.max(floor, CLOCK.y - 11 * falls * falls), this.s * CLOCK.r * turns));
    if (was - 0.7 < LANDS && falls >= LANDS) { fx.dustWall(p.set(x - 2, -2.2, 0), 3, 14, 2.4, 9); fx.debris(p, UP, 12, 0.8, 14, -2.2); quake(p, 0.7, 160); }
  }

  // ---------- the other trains ----------

  /** The other way, on the other track: a wall of windows, and gone. */
  private goBy(t: number, x: number): void {
    const { loose: stage } = this.on, head = this.at[STORMY - 1], shift = PASSES.from - PASSES.speed * t;
    if (t === 0) return;
    for (let i = FIRST; i < STORMY; i++) {
      const at = shift + (head - this.at[i]) - 40, there = at > x - BEHIND;
      stage.show(i, there);
      if (there) stage.put(i, m.makeRotationY(Math.PI).setPosition(at, 0, this.s * TRAIN.track));
    }
  }
  /** Up from behind, faster than you are, until it is level. */
  private catchUp(t: number, f: Frame): void {
    const { loose: stage, fx, quake } = this.on, back = CATCHES.metres * (1 - clamp01(t / CATCHES.seconds)) ** 2;
    if (this.level) return;
    for (let i = FIRST; i < STORMY; i++) { stage.show(i, true); stage.put(i, m.makeTranslation(this.at[i] - back, 0, this.s * TRAIN.track)); }
    if (f.time >= this.sparkAt) {
      this.sparkAt = f.time + 0.05;
      for (let i = 0; i < SECOND; i++) fx.sparks(p.set(OTHERS[i][this.n++ % 2] - back, RAILS + 0.4, this.s * (TRAIN.track - 3)), d.set(-0.9, 0.5, -this.s * 0.4), 3, BOLT, 14);
      if (back > 3) quake(p.set(f.camera.position.x, 0, this.s * TRAIN.track), 0.07, 40);
    }
    if (t < CATCHES.seconds) return;
    this.level = true;
    this.on.gate(true);
  }

  // ---------- the Stormcaller ----------

  /** It rides a thundercloud, and never stops crackling. */
  private ridden(f: Frame, now: number): void {
    const { s, loose: stage, fx } = this.on, a = findBody(f.w, s.cameos[0].who), on = !!a && s.cameos.some((c) => c.from !== null && !c.over && now >= c.from);
    stage.show(STORMY, on);
    if (!on) return;
    const { x, y, z } = a.pos;
    this.boss.set(x, y, z);
    stage.put(STORMY, m.makeRotationY(0.12 * Math.sin(f.time * 1.3)).setPosition(x, y + 0.4 * Math.sin(f.time * 2.1), z));
    if (f.time < this.flickAt) return;
    this.flickAt = f.time + 0.11;
    const k = this.n++, r = (n: number): number => { const v = Math.sin(k * 12.9898 + n * 78.233) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
    if (k % 3 === 0) fx.lightning(p.set(x + r(1) * 7, y - 2, z + r(2) * 3), q.set(x + r(3) * 13, y - 30, z + r(4) * 9), BOLT, 0.34, 0.2);
    else if (k % 3 === 1) fx.lightning(p.set(x + r(1) * 7, y + 0.6, z + r(2) * 3), q.set(x + r(3) * 8, y + 4 + r(5) * 3, z + r(4) * 3), BOLT, 0.16, 0.18);
  }

  /** It points at the spot: a thin line of sparks, and the circle begins to crackle. */
  private aim(at: SimAt): void {
    const { fx } = this.on;
    fx.lightning(this.hand(), at, BOLT, 0.07, 0.3);
    fx.sparks(p.set(at.x, at.y + 0.1, at.z), UP, 9, BOLT, 7);
  }
  /** Down from the sky, and out of its hand. */
  private hit(at: SimAt): void {
    const { fx, quake } = this.on;
    q.set(at.x + 4, at.y + 46, at.z - this.s * 7);
    // Not right in front of the eyes, where it would be all there is to see.
    if (Math.abs(at.x - this.eye) > 5) fx.beam(q, at, 0.7, BOLT, 0.22);
    fx.lightning(q, at, BOLT, Math.abs(at.x - this.eye) > 5 ? 0.6 : 0.2, 0.34);
    fx.lightning(this.hand(), at, BOLT, 0.16, 0.26);
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + this.n; fx.lightning(p.set(at.x, at.y + 0.2, at.z), q.set(at.x + Math.cos(a) * 3, at.y + 0.3, at.z + Math.sin(a) * 3), BOLT, 0.09, 0.3); }
    fx.scorch(p, 1.8, 2.5);
    fx.sparks(p, UP, 14, BOLT, 12);
    fx.shockwave(p, 4, BOLT, 0.35);
    fx.debris(p, UP, 6, 0.24, 10, at.y);
    fx.flash(p.set(at.x, at.y + 3, at.z), BOLT, 40, 9, 0.16);
    quake(p, 0.4, 30);
  }
  private hand(): THREE.Vector3 { return q.copy(this.boss).setY(this.boss.y + 8.5); }

  /** Out of the clouds beside the train, in the middle of its own lightning. */
  private rise(): void {
    const { fx } = this.on, z = -this.s * 19;
    p.set(this.boss.x, -14, z);
    fx.flash(p, BOLT, 500, 60, 0.6);
  }
  private flash(): void {
    const { fx } = this.on, { x, y, z } = this.boss;
    for (let i = 0; i < 3; i++) fx.lightning(p.set(x + (i - 1) * 6, y + 44, z), q.set(x + (i - 1) * 2, y + 6, z), BOLT, 0.5, 0.35);
    fx.flash(q, BOLT, 500, 60, 0.4);
  }
  /** Gone from beside you, and there in front of the engine. */
  private leap(at: SimAt): void {
    const { fx, quake } = this.on;
    this.flash();
    fx.beam(p.copy(this.boss).setY(this.boss.y + 5), q.set(at.x, at.y + 6, at.z), 2, BOLT, 0.4);
    fx.beam(p.set(at.x, at.y + 60, at.z), q.set(at.x, at.y - 3, at.z), 2.4, BOLT, 0.5);
    fx.element('shock', q, 9);
    fx.flash(q, BOLT, 900, 80, 0.6);
    quake(at, 0.5, 120);
  }

  /** The blow: the bridge ahead goes up in fire, and stretch after stretch of it drops. */
  private shatter(at: SimAt): void {
    const { fx, quake } = this.on;
    this.broke = 0; this.edge = ENGINE + BREAKS.from;
    const x = this.edge + GATE.beyond;
    // Down both legs of the gate, and into the bridge at its foot
    for (const k of [-1, 1]) { fx.lightning(p.set(x + k * 6, 110, k * 14), q.set(x, 54, k * 8.4), BOLT, 1.6, 0.6); fx.lightning(q, p.set(x - 2, RAILS, k * 8.4), BOLT, 1.1, 0.6); }
    fx.beam(p.set(x, 120, 0), q.set(x, 50, 0), 4, BOLT, 0.6);
    q.set(at.x, RAILS, 0);
    fx.titanExplosion(q, 3.4, FIRE, -60);
    for (const k of [0, 1, 2]) fx.explosion(p.set(at.x + 10 + k * 24, RAILS + 2, (k - 1) * 4), 13 - k * 2, FIRE, -60);
    for (let k = 0; k < 5; k++) fx.smoke(p.set(at.x + 6 + k * 3, k * 6, (k % 3) * 3 - 3), 9, 2, 3, SOOT);
    fx.debris(q, UP, 30, 2.6, 34, -60);
    for (const k of [-1, 1]) fx.spray(p.set(at.x, RAILS, k * 4), d.set(-0.2, 1, k * 0.3).normalize(), 5, 5, 26, 0.25, SOOT);
    fx.flash(q.setY(6), FIRE, 1400, 140, 0.9);
    quake(q, 1, 260);
  }

  /** Through the buffers and into the wall of the terminus. Glass comes down out of the vault. */
  private arrive(): void {
    this.arrived = 0;
    const { fx, quake } = this.on, z = this.s * TRAIN.track, x = OTHERS[SECOND - 1][1] + 5;
    fx.explosion(p.set(x, RAILS + 2, z), 7, FIRE, RAILS);
    for (const k of [-1, 1]) { fx.sparks(p.set(x - 2, RAILS + 1, z + k * 4), d.set(-0.7, 0.8, k * 0.4).normalize(), 26, BOLT, 26); fx.debris(p, d, 9, 0.8, 20, RAILS); fx.dustWall(p.set(x - 4, -3, z + k * 6), 2, 16, 2, 8); }
    // Up on the roof, on both sides of the gate and all along the edges, where it is seen
    for (const k of [-1, 1]) { fx.explosion(p.set(x - 6, 1.5, z + k * 7.5), 4.5, FIRE, -6); fx.debris(p, d.set(-0.8, 0.7, 0).normalize(), 8, 0.7, 20, 0); for (let i = 0; i < 4; i++) fx.sparks(p.set(this.eye + 4 + i * 6, -0.4, z + k * 4.8), d.set(-0.5, 0.9, k * 0.3).normalize(), 9, BOLT, 15); }
    for (let i = 0; i < 8; i++) fx.splinters(p.set(this.eye + 6 + i * 4, 16, z + ((i * 5) % 8 - 3.5) * 2.4), 6, 1.3, 7, 0, CLOUD);
    fx.vent(p.set(x - 6, 1, z), DOWN, 3, 6, 9, CLOUD);
    quake(p, 1, 90);
  }
}
type SimAt = { x: number; y: number; z: number };
const FOOT = TRAIN.foot;
