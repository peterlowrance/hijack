import * as THREE from 'three';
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
const SOOT = 0x15151c;
const p = new THREE.Vector3();

/** What only bosses have: smoke from what is broken, the parts on a wreck, and the Colossus itself. */
export class BossesView implements ViewPart {
  readonly group = new THREE.Group();
  private readonly wreck = new Map<string, PartModel>();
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
    if (ev.t === 'partRipped') this.fx.flash(w.player.pilot.pos, 0xff1fc7, 200, 14, 0.4);
  }

  sync(f: Frame): void {
    const boss = f.w.actors.find((a) => a.boss) as Body | undefined, fortress = boss?.def === 'colossus' && !f.w.sprint;
    this.id = fortress ? boss.id : 0;
    this.colossus.root.visible = fortress;
    if (fortress) this.colossus.sync(boss, f);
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

  /** Out of the funnels while it lives, and out of everything that has been shot to pieces. */
  private smoke(boss: Body, tick: number, fortress: boolean): void {
    if (fortress && this.colossus.funnel(this.puffs++ % FUNNELS, p)) this.fx.smoke(p, 2.6, 1, 2.6, SOOT);
    if (!boss.alive) return;
    const c = Math.cos(boss.yaw), s = Math.sin(boss.yaw);
    for (const k of boss.boss.weak) {
      if (k.brokenUntil <= tick) continue;
      const { a, b } = k.at[this.puffs % k.at.length], x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
      this.fx.smoke(p.set(boss.pos.x + x * c + z * s, boss.pos.y + (a.y + b.y) / 2, boss.pos.z + z * c - x * s), 1.5, 1, 1.2, SOOT);
    }
  }

  /** The parts waiting on a wreck: turning slowly, so they can be seen from anywhere. The one in the player's hands is not here. */
  private lay(boss: Body | undefined, f: Frame): void {
    const parts = boss?.boss.wreck ?? [], { mode } = f.w.player, held = mode.k === 'ripPart' ? mode.part : null;
    for (const { part, at } of parts) {
      let m = this.wreck.get(part);
      if (!m) {
        m = new PartModel(part, 'loose');
        m.root.scale.setScalar(LOOSE);
        this.wreck.set(part, m);
        this.group.add(m.root);
      }
      m.visible = part !== held;
      m.update(f.gameDt);
      m.root.position.set(at.x, at.y + 0.5 + Math.sin(f.time * 2 + at.x) * 0.12, at.z);
      m.root.rotation.set(-0.35, f.time * 0.7, 0);
    }
    for (const [id, m] of this.wreck) if (!parts.some((x) => x.part === id)) { this.wreck.delete(id); m.dispose(); }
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
    this.smokeAt = 0;
  }

  dispose(): void {
    this.clear();
    this.arrival.dispose();
    this.colossus?.dispose();
    this.group.removeFromParent();
  }
}
