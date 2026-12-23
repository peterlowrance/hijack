import * as THREE from 'three';
import { RUIN } from '../game/boss/ruin';
import type { SimEvent } from '../game/core/events';
import type { WorldView } from '../game/core/world';
import { ArrivalView, type Quake } from './arrivals';
import type { Fx } from './fx';
import { PartModel } from './models';
import { ColossusModel } from './models/bosses/colossus/model';
import { findBody, floorUnder, type Body, type Frame, type ViewPart } from './part';

/** How much bigger a part lies on the wreck than it was drawn. */
const LOOSE = 1.3;
/** Funnels of the Colossus that smoke, and seconds between two puffs. */
const FUNNELS = 3, PUFF = 0.22;
const SOOT = 0x15151c, FIRE = 0xff6a24, SPARK = 0xffc93a, SAND = 0xe0a050, RIP = 0xff1fc7;
const p = new THREE.Vector3(), q = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

/** What bursts out of the Colossus as it goes down: seconds after the blow, how big, and where on its hull, in metres with the bow at +z. */
const BLASTS: readonly (readonly [at: number, size: number, x: number, y: number, z: number])[] = [
  [0.05, 7, 0, 4.5, 13],
  // Along the hull from stern to bow, one side and then the other.
  [1.5, 5, 6.5, 4, -12], [1.62, 5, -6.5, 5, -8], [1.74, 5.5, 6.5, 5, -4], [1.86, 5.5, -6.5, 4, 1], [1.98, 5, 6.5, 5, 6], [2.1, 6, -5.5, 5, 11],
  // The feet of the funnels, and of the towers.
  [2.2, 4.5, -4.2, 11, -13], [2.42, 4, 4.7, 11, -12.6], [2.64, 4.5, -1.7, 13.5, -13.8],
  [2.7, 6.5, -8.5, 3, 0], [2.95, 6.5, 8.5, 3, 0],
  // One post of the keep after another.
  [3.2, 3.2, 2.1, 11, 2.5], [3.45, 3.2, -2.1, 11, 2.5], [3.8, 3.6, 2.1, 12, -2.5], [4.05, 3.6, -2.1, 12, -2.5],
];
/** Seconds after the blow at which each knee gives. */
const KNEES = [0.2, 0.62, 0.42, 0.85];
/** Where the wreck goes on smoking, on its hull. */
const HOLES = [[0, 5, 12.5], [-4.2, 11, -13.4], [-7.4, 5, 0]] as const;

/** What only bosses have: smoke from what is broken, the parts on a wreck, and the Colossus itself. */
export class BossesView implements ViewPart {
  readonly group = new THREE.Group();
  /** Its parts as they will lie on the wreck, made before the fight and unseen until then. */
  private readonly wreck = new Map<string, PartModel>();
  private lies = false;
  /** Seconds since the Colossus was killed, as of the last frame. */
  private ruin = 0;
  /** Shakes the view. The camera is not this module's. */
  quake: Quake = () => {};
  private readonly arrival: ArrivalView;
  private colossus: ColossusModel;
  private id = 0;
  private smokeAt = 0;
  private puffs = 0;

  constructor(private readonly fx: Fx) {
    this.arrival = new ArrivalView(fx);
    this.arrival.quake = (at, amount, reach) => this.quake(at, amount, reach);
    this.group.add(this.arrival.group);
  }

  /** Built at the loading screen, because it is big. */
  prepare(): void {
    this.colossus = new ColossusModel();
    this.colossus.root.visible = false;
    this.group.add(this.colossus.root);
    this.arrival.prepare();
  }

  event(ev: SimEvent, w: WorldView): void {
    if (ev.t === 'hit' && ev.target === this.id && !ev.dot) this.colossus.hit(ev.amount);
    if (ev.t === 'fired' && ev.by === this.id && this.id) this.colossus.fired(ev.weapon);
    if (ev.t === 'footstep' && ev.who === this.id && this.id) this.tread(ev.at, w);
    this.arrival.event(ev, w);
    if (ev.t === 'partRipped') this.fx.flash(w.player.pilot.pos, RIP, 200, 14, 0.4);
  }

  sync(f: Frame): void {
    const boss = f.w.actors.find((a) => a.boss) as Body | undefined, fortress = boss?.def === 'colossus' && !f.w.sprint;
    this.id = fortress ? boss.id : 0;
    this.colossus.root.visible = fortress;
    if (fortress) { this.colossus.sync(boss, f); if (!boss.alive) this.collapse(boss, f); }
    if (boss && f.time >= this.smokeAt) { this.smokeAt = f.time + PUFF; this.smoke(boss, f.w.tick, fortress); }
    this.arrival.sync(boss, f);
    this.lay(boss, f);
  }

  /** A foot as wide as a titan is tall. */
  private tread(at: { x: number; y: number; z: number }, w: WorldView): void {
    p.set(at.x, floorUnder(w, at.x, at.y, at.z), at.z);
    this.fx.dustWall(p, 2.5, 9, 2.6, 12);
    this.fx.groundCrack(p, 4.5, 8);
    // On its way in every step is an event. In the fight they are the beat under everything else.
    if (w.actors.some((x) => x.boss?.arrival)) this.quake(p, 0.75, 95); else this.quake(p, 0.4, 60);
  }

  /** Everything that bursts, breaks and throws up sand while the Colossus comes apart. */
  private collapse(boss: Body, f: Frame): void {
    const { fx, colossus } = this, fort = boss.boss.fortress, was = this.ruin, now = fort.stage === 'ruin' ? (f.w.tick + f.alpha - fort.since) / 60 : 0;
    this.ruin = now;
    const due = (at: number): boolean => was < at && now >= at, { x, y, z } = boss.pos, floor = y + 0.03;
    KNEES.forEach((at, i) => {
      if (!due(at)) return;
      fx.explosion(colossus.knee(i, p), 4.2, FIRE, floor);
      fx.debris(p, up, 6, 0.7, 13, floor);
      fx.dust(p.setY(floor), 3, 7);
      this.quake(p, 0.4, 80);
    });
    for (const [at, size, bx, by, bz] of BLASTS) {
      if (!due(at)) continue;
      fx.explosion(colossus.onHull(bx, by, bz, p), size, FIRE, floor);
      fx.sparks(p, up, 10, SPARK, 22);
      this.quake(p, 0.3, 80);
    }
    if (due(RUIN.crash)) {
      p.set(x, floor, z);
      fx.dustWall(p, 12, 34, 4.2, 26);
      fx.dustWall(p, 9, 20, 3, 14);
      fx.groundCrack(p, 20, 30, 11);
      fx.shockwave(p, 38, undefined, 0.8);
      // A pillar of it, for whoever stands at the far end
      for (const [bz, high] of [[-9, 6], [0, 14], [8, 9]]) fx.smoke(colossus.onHull(0, high, bz, p), 9, 3, 2.6, bz ? SAND : SOOT);
      this.quake(p, 1, 140);
    }
    // The funnels come down behind the stern, one by one
    for (let i = 0; i < FUNNELS; i++) if (due(RUIN.funnels + 0.7 + i * 0.22)) {
      colossus.onHull(i * 4.5 - 4.5, 0, -20, p).setY(floor);
      fx.dustWall(p, 2, 10, 2.6, 9);
      fx.debris(p.setY(floor + 1), up, 8, 0.7, 11, floor);
      this.quake(p, 0.45, 90);
    }
    // Each tower drops into a cloud of its own
    for (const side of [-1, 1]) if (due(RUIN.towers + 0.35 + (side + 1) * 0.12) || due(RUIN.towers + 0.8 + (side + 1) * 0.12)) {
      colossus.onHull(side * 8.5, 0, 0, p).setY(floor);
      fx.dustWall(p, 3, 13, 3, 11);
      fx.debris(p.setY(floor + 2), up, 8, 0.6, 12, floor);
      this.quake(p, 0.5, 90);
    }
    if (due(RUIN.keep)) {
      colossus.onKeep(9, p);
      fx.titanExplosion(p, 1.5, FIRE, floor);
      fx.smoke(q.copy(p).setY(p.y + 7), 10, 5, 3.2, SOOT);
      fx.debris(p, up, 16, 1.1, 17, floor);
      colossus.onHull(0, 0, 13, p).setY(floor);
      fx.dustWall(p, 5, 30, 4, 24);
      fx.shockwave(p, 32, undefined, 0.7);
      this.quake(p, 1, 140);
    }
    if (due(RUIN.dark)) fx.sparks(colossus.onKeep(4, p), up, 20, SPARK, 14);
  }

  /** Out of the funnels while it lives, and out of everything that has been shot to pieces. */
  private smoke(boss: Body, tick: number, fortress: boolean): void {
    if (fortress && this.colossus.funnel(this.puffs++ % FUNNELS, p)) this.fx.smoke(p, 2.6, 1, 2.6, SOOT);
    if (!boss.alive) {
      if (fortress && this.ruin > RUIN.crash) { const [x, y, z] = HOLES[this.puffs % HOLES.length]; this.fx.smoke(this.colossus.onHull(x, y, z, p), 2.4, 1, 2.8, SOOT); }
      return;
    }
    const c = Math.cos(boss.yaw), s = Math.sin(boss.yaw);
    for (const k of boss.boss.weak) {
      if (k.brokenUntil <= tick) continue;
      const { a, b } = k.at[this.puffs % k.at.length], x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
      this.fx.smoke(p.set(boss.pos.x + x * c + z * s, boss.pos.y + (a.y + b.y) / 2, boss.pos.z + z * c - x * s), 1.5, 1, 1.2, SOOT);
    }
  }

  /** The parts waiting on a wreck: turning slowly, so they can be seen from anywhere. The one in the player's hands is not here. */
  private lay(boss: Body | undefined, f: Frame): void {
    if (!boss) return;
    const { parts, wreck } = boss.boss, { mode } = f.w.player, held = mode.k === 'ripPart' ? mode.part : null;
    if (!this.wreck.size) for (const { id } of parts) {
      const m = new PartModel(id, 'loose');
      m.root.scale.setScalar(LOOSE);
      this.wreck.set(id, m);
      this.group.add(m.root);
    }
    // Seen once behind the curtain, so that the graphics card has them.
    for (const m of this.wreck.values()) m.visible = f.dt === 0 && f.w.tick === 0;
    if (!wreck) return;
    for (const { part, at } of wreck) {
      const m = this.wreck.get(part);
      if (!this.lies) this.light(at);
      m.visible = part !== held;
      m.update(f.gameDt);
      m.root.position.set(at.x, at.y + 0.5 + Math.sin(f.time * 2 + at.x) * 0.12, at.z);
      m.root.rotation.set(-0.35, f.time * 0.7, 0);
    }
    this.lies = true;
  }
  /** One of them begins to glow. */
  private light(at: { x: number; y: number; z: number }): void {
    q.set(at.x, at.y + 0.5, at.z);
    this.fx.muzzleFlash(q, up, 3, RIP);
    this.fx.sparks(q, up, 18, RIP, 13);
    this.fx.flash(q, RIP, 160, 12, 0.4);
  }

  /** Where the Colossus fires from. False for any other body. */
  muzzle(id: number, out: THREE.Vector3, w: WorldView, source?: string | null): boolean {
    if (!id || id !== this.id || !findBody(w, id)) return false;
    const part = source && this.colossus.parts.get(source);
    if (part) part.muzzle(out);
    else this.colossus.muzzle(out);
    return true;
  }

  clear(): void {
    for (const m of this.wreck.values()) m.dispose();
    this.wreck.clear();
    this.arrival.clear();
    this.colossus?.clear();
    this.smokeAt = this.ruin = 0;
    this.lies = false;
  }

  dispose(): void {
    this.clear();
    this.arrival.dispose();
    this.colossus?.dispose();
    this.group.removeFromParent();
  }
}
