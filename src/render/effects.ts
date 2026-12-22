import * as THREE from 'three';
import type { SimEvent } from '../game/core/events';
import type { Element, StatusId } from '../game/core/vocab';
import type { WorldView } from '../game/core/world';
import { createSeededRandom } from '../game/random';
import { FX_COLORS, type Fx } from './fx';
import { ELEMENT_COLORS } from './ink';
import { lookOut } from './throws';
import { between, findBody, floorUnder, playerBody, type Barrel, type Body, type Frame, type ViewPart } from './part';

/** Which element's marks a status floats over a body. Acid borrows fire's licks. */
const MARKS: Record<StatusId, Element> = { shocked: 'shock', burning: 'fire', frozen: 'frost', pulled: 'magnet', hasted: 'overdrive', melted: 'fire' };
/** Shots that are a bar of light rather than a bullet. */
const BEAMS = new Set(['railgun', 'railgun.power']);
const FLAMES = new Set(['furnace', 'furnace.power']);
const BLADES = new Set(['duelist', 'duelist.power']);
/** What the areas are made of that belong to no element. Whatever is not here is acid. */
const WORKS: Record<string, Element> = {
  furnace: 'fire', 'furnace.power': 'fire', bomber: 'fire', 'distiller.molten-boots': 'fire', 'furnace.scorched-earth': 'fire',
  'tesla.power': 'shock', 'tesla.storm-crown': 'shock', 'icebreaker.ice-road': 'frost', 'icebreaker.permafrost': 'frost',
  bulwark: 'overdrive', 'icebreaker.skates': 'overdrive', 'distiller.runaway-boiler': 'overdrive',
};

/** The refinery's own lamp colour. */
const ACID = 0xc8ff2e;

interface Tether { a: number; b: number; until: number; element: Element | null }

const p = new THREE.Vector3(), r = new THREE.Vector3(), d = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** Turns what happened into ink: flashes, explosions, dust, lightning. Everything that goes on for longer is read from the world. */
export class EffectsView implements ViewPart {
  private readonly tethers: Tether[] = [];
  private readonly zones = new Map<number, { nextAt: number; seen: number }>();
  /** Where every body was last seen, because an event may name one that is already gone. */
  private readonly sizes = new Map<number, Body['size']>();
  private marksAt = 0;
  private fumeAt = 0;
  /** Boxes of acid in this arena. */
  private pools: { x: number; y: number; z: number; w: number; d: number }[] = [];
  private poolsOf: WorldView['arena'] = null;
  private readonly random = createSeededRandom(11);
  private frame = 0;

  /** `barrel` finds the visible end of a body's gun; `chest` the middle of a titan. */
  constructor(
    readonly fx: Fx,
    private readonly barrel: Barrel,
    private readonly chest: (titan: number, out: THREE.Vector3) => boolean,
  ) {}

  event(ev: SimEvent, w: WorldView): void {
    const { fx } = this, me = playerBody(w), mine = 'by' in ev && ev.by === me.id;
    switch (ev.t) {
      case 'spawned': this.sizes.set(ev.who, findBody(w, ev.who)?.size ?? 'infantry'); break;
      case 'fired': {
        // Your own flash belongs to the hands or the cockpit.
        if (mine || !this.barrel(ev.by, p, ev.weapon)) break;
        const big = this.sizes.get(ev.by);
        d.set(ev.aim.x, ev.aim.y, ev.aim.z).normalize();
        if (!FLAMES.has(ev.weapon) && !BLADES.has(ev.weapon)) fx.muzzleFlash(p, d, big === 'titan' ? 1.3 : big === 'boss' ? 2.4 : 0.32, FX_COLORS.enemyGun);
        break;
      }
      case 'tracer': {
        if (!this.barrel(ev.by, p, ev.source)) p.set(ev.from.x, ev.from.y, ev.from.z);
        const heavy = this.sizes.get(ev.by) === 'titan' || this.sizes.get(ev.by) === 'boss';
        const color = ev.element ? ELEMENT_COLORS[ev.element] : mine ? FX_COLORS.gun : FX_COLORS.enemyGun;
        if (BEAMS.has(ev.source)) fx.beam(p, ev.to, 0.55, color);
        else fx.tracer(p, ev.to, color, heavy ? 0.1 : 0.035);
        d.subVectors(p, r.set(ev.to.x, ev.to.y, ev.to.z)).normalize();
        fx.impact(ev.to, d, heavy ? 0.7 : 0.35, color);
        break;
      }
      case 'burst': this.burst(ev, w); break;
      case 'cone':
        d.set(ev.aim.x, ev.aim.y, ev.aim.z).normalize();
        if (!this.barrel(ev.by, p, ev.source)) p.set(ev.at.x, ev.at.y, ev.at.z);
        if (BLADES.has(ev.source)) this.slash(p, d, ev.range, ev.angle);
        else if (ev.element && ev.element !== 'fire') fx.elementTrail(ev.element, p, r.copy(p).addScaledVector(d, ev.range));
        else fx.flamethrower(p, d, ev.range, mine);
        break;
      case 'arc': fx.lightning(ev.from, ev.to, ev.element ? ELEMENT_COLORS[ev.element] : undefined); break;
      case 'pull': fx.element('magnet', this.ground(ev.at, w), ev.radius); break;
      case 'tether': this.tethers.push({ a: ev.a, b: ev.b, until: w.tick + ev.seconds * 60, element: ev.element }); break;
      case 'shatter': fx.element('frost', ev.at, 2.2, 0.7); break;
      case 'hit': {
        if (ev.dot || ev.target === me.id) break;
        const size = this.sizes.get(ev.target);
        d.set(me.pos.x - ev.at.x, 0.4, me.pos.z - ev.at.z).normalize();
        if (size === 'infantry') fx.sparks(ev.at, d, 3, 0x101014, 4);
        else fx.impact(ev.at, d, ev.weak ? 0.9 : 0.35, ev.weak ? 0xff1fc7 : FX_COLORS.gun);
        break;
      }
      case 'blocked':
        d.set(me.pos.x - ev.at.x, 0.5, me.pos.z - ev.at.z).normalize();
        fx.impact(ev.at, d, ev.deflected ? 0.8 : 0.5, 0xfff2c8);
        break;
      case 'died': this.died(ev, w); break;
      case 'kneel': if (this.chest(ev.titan, p)) { fx.sparks(p, UP, 18, FX_COLORS.gun, 12); fx.smoke(p, 1.6, 4); } break;
      case 'doomed': if (this.chest(ev.titan, p)) fx.explosion(p, 1.6, FX_COLORS.explosion, floorUnder(w, p.x, p.y, p.z)); break;
      case 'propBroken': fx.dust(this.ground(ev.at, w), 1.3, 8); break;
      case 'hatch':
        if (ev.stage === 'thrown') fx.screen.burst(0.7);
        if (ev.stage === 'open' && this.chest(ev.titan, p)) { fx.sparks(p, UP, 24, 0xff1fc7, 14); fx.screen.impact(0xff1fc7, 0.13); }
        break;
      case 'stolen': fx.screen.burst(0.8); break;
      case 'mode': {
        // Both boots on the hull. Coming straight off another titan it rings.
        if (ev.to !== 'latched') break;
        const { pilot, holder, mode } = w.player, caught = holder.chain > 0;
        d.set(pilot.pos.x, 0, pilot.pos.z);
        if ('titan' in mode) d.sub(r.set(mode.titan.pos.x, 0, mode.titan.pos.z));
        d.normalize();
        p.set(pilot.pos.x - d.x * 0.9, pilot.pos.y + 0.6, pilot.pos.z - d.z * 0.9);
        fx.sparks(p, d.setY(0.4).normalize(), caught ? 22 : 10, FX_COLORS.gun, caught ? 9 : 6);
        fx.debris(p, d, caught ? 7 : 3, 0.09, 6, p.y - 4);
        if (caught) fx.screen.burst(1);
        break;
      }
      case 'bossPart':
        if (ev.stage === 'broken') { fx.explosion(ev.at, 2.4, FX_COLORS.explosion, floorUnder(w, ev.at.x, ev.at.y, ev.at.z)); fx.sparks(p.set(ev.at.x, ev.at.y, ev.at.z), UP, 26, 0xff1fc7, 15); }
        break;
      case 'partRipped': fx.screen.impact(0xff1fc7, 0.2); break;
      case 'ult': {
        this.ground(ev.at, w);
        fx.shockwave(p, 22, undefined, 0.8);
        fx.groundCrack(p, 9);
        fx.flash(p, FX_COLORS.explosion, 500, 40, 0.6);
        if (ev.titan === me.id || w.player.mode.k === 'ult') fx.screen.impact(0xffe21f, 0.24);
        break;
      }
      case 'eject':
        // Under your boots, not in your face.
        fx.explosion(p.set(ev.at.x, ev.at.y - 4, ev.at.z), 2.5, FX_COLORS.explosion, floorUnder(w, ev.at.x, ev.at.y, ev.at.z));
        fx.floatingDebris(ev.at, 9, 16, 3);
        fx.screen.burst(1);
        break;
      case 'move': {
        const who = findBody(w, ev.who);
        if (!who) break;
        p.set(who.pos.x, who.pos.y + 0.05, who.pos.z);
        if (ev.what === 'land') fx.dust(p, who.titan ? 2.2 : 0.45, who.titan ? 11 : 5);
        else if (ev.what === 'dash') { fx.dust(p, who.titan ? 2 : 0.7, 8); if (ev.who === me.id) fx.screen.burst(0.85); }
        else if (ev.what === 'double') fx.smoke(p, 0.4, 3, 0.4);
        break;
      }
      case 'stomp':
        this.ground(ev.at, w);
        fx.shockwave(p, ev.radius * 1.15, undefined, 0.4);
        fx.groundCrack(p, ev.radius * 0.65, 7);
        fx.dust(p, 2.4, 12);
        fx.debris(p, UP, 9, 0.3, 9, p.y);
        if (ev.who === me.id) this.quake(me, w);
        break;
    }
  }

  private ground(at: { x: number; y: number; z: number }, w: WorldView): THREE.Vector3 {
    return p.set(at.x, floorUnder(w, at.x, at.y, at.z) + 0.02, at.z);
  }

  private burst(ev: Extract<SimEvent, { t: 'burst' }>, w: WorldView): void {
    const { fx } = this, floor = floorUnder(w, ev.at.x, ev.at.y, ev.at.z), low = ev.at.y - floor < 2.5;
    if (ev.element && ev.element !== 'fire') {
      if (low) fx.element(ev.element, r.set(ev.at.x, floor + 0.02, ev.at.z), ev.radius);
      else fx.explosion(ev.at, ev.radius * 0.6, ELEMENT_COLORS[ev.element], floor);
      return;
    }
    // Your own ult has a titan standing in it: the crash that follows is the big one.
    if (ev.radius >= 13) fx.titanExplosion(r.set(ev.at.x, Math.max(ev.at.y, floor + 1.5), ev.at.z), ev.radius / 13, FX_COLORS.explosion, floor);
    else fx.explosion(r.set(ev.at.x, Math.max(ev.at.y, floor + 0.5), ev.at.z), ev.radius * 0.8, FX_COLORS.explosion, floor);
    if (ev.element === 'fire' && low) fx.element('fire', r.set(ev.at.x, floor + 0.02, ev.at.z), ev.radius);
  }

  /** A blade's path: a fan of streaks across the arc. */
  private slash(at: THREE.Vector3, dir: THREE.Vector3, range: number, angle: number): void {
    const yaw = Math.atan2(dir.x, dir.z), wide = Math.min(angle, 1.3);
    for (let i = 0; i < 6; i++) {
      const a = yaw - wide + (i / 5) * wide * 2, b = a + wide * 0.4;
      r.set(at.x + Math.sin(a) * range * 0.75, at.y - 0.6 + i * 0.25, at.z + Math.cos(a) * range * 0.75);
      d.set(at.x + Math.sin(b) * range, at.y - 0.4 + i * 0.25, at.z + Math.cos(b) * range);
      this.fx.beam(r, d, 0.22, 0xfff2dc, 0.2);
    }
  }

  /** Your own stomp. The feet are far below the window, so the ground has to come up into it: rubble in front, and a wall of dust rolling away. */
  private quake(me: Body, w: WorldView): void {
    const { fx } = this, free = lookOut(w, 24), sx = -Math.sin(me.yaw), sz = -Math.cos(me.yaw), near = Math.max(4, Math.min(8, free - 3));
    r.set(me.pos.x, p.y, me.pos.z);
    fx.dustWall(r, near, Math.max(near + 2, Math.min(24, free)), 2.3, 22, me.yaw, 1.9);
    for (const at of [-1, 1]) {
      r.set(me.pos.x + sx * near + sz * at * 4, p.y + 0.3, me.pos.z + sz * near - sx * at * 4);
      fx.debris(r, d.set(sx * 0.35 + sz * at * 0.12, 1, sz * 0.35 - sx * at * 0.12), 9, 0.42, 17, p.y);
    }
  }

  /** Somebody the player killed: a burst where it was hit and ink along the way it flies. The heavier the weapon, the more. */
  private kill(ev: Extract<SimEvent, { t: 'died' }>, me: Body, w: WorldView): void {
    const { fx } = this, seated = w.player.pilot.seat !== null, high = ev.kind === 'swarm' ? 0.5 : ev.kind === 'drone' ? 0 : 1.2;
    p.set(ev.at.x, ev.at.y + high, ev.at.z);
    d.set(p.x - me.pos.x, 0, p.z - me.pos.z).normalize();
    if (ev.action === 'stomp' && seated) return;
    const blade = ev.source?.startsWith('duelist'), fire = ev.element === 'fire' || ev.source?.startsWith('furnace');
    if (blade) {
      // Two strokes across the body, one for each half.
      for (const s of [-1, 1]) fx.beam(r.set(p.x - d.z * 1.8, p.y + 0.9 * s, p.z + d.x * 1.8), { x: p.x + d.z * 1.8, y: p.y - 0.9 * s, z: p.z - d.x * 1.8 }, 0.16, 0xfff2dc, 0.22);
    } else if (fire) fx.element('fire', this.ground(ev.at, w), 1.3, 0.5);
    else if (BEAMS.has(ev.source)) fx.shockwave(p, 1.9, 0xfff2dc, 0.35, d);
    p.set(ev.at.x, ev.at.y + high, ev.at.z);
    fx.impact(p, r.copy(d).negate(), seated ? 1.5 : 0.95, 0xfff2dc);
    fx.sparks(p, d.setY(0.55).normalize(), seated ? 7 : 10, 0x101014, seated ? 15 : 11);
  }

  private died(ev: Extract<SimEvent, { t: 'died' }>, w: WorldView): void {
    const { fx } = this, floor = floorUnder(w, ev.at.x, ev.at.y, ev.at.z), me = playerBody(w);
    if ((ev.by === me.id || ev.by === w.player.pilot.id) && (ev.kind === 'trooper' || ev.kind === 'swarm' || ev.kind === 'drone')) this.kill(ev, me, w);
    if (ev.kind === 'titan' || ev.kind === 'boss') {
      p.set(ev.at.x, ev.at.y + (ev.kind === 'boss' ? 6 : 3.4), ev.at.z);
      fx.titanExplosion(p, ev.kind === 'boss' ? 1.6 : 1, FX_COLORS.explosion, floor);
      if (Math.hypot(me.pos.x - ev.at.x, me.pos.z - ev.at.z) < 22) fx.screen.impact(0xffb63a, 0.16);
    } else if (ev.kind === 'drone') fx.explosion(ev.at, 0.9, FX_COLORS.explosion, floor);
    else if (ev.kind !== 'pilot') {
      if (ev.frozen) { fx.element('frost', ev.at, 1.4, 0.5); return; }
      d.set(ev.vel.x, 2, ev.vel.z).normalize();
      fx.inkSplat(p.set(ev.at.x, floor + 0.02, ev.at.z), UP, ev.kind === 'swarm' ? 0.5 : 0.9, d);
    }
    this.sizes.delete(ev.target);
  }

  sync(f: Frame): void {
    const { fx } = this, { w, alpha, time } = f;
    this.frame++;
    for (let i = this.tethers.length - 1; i >= 0; i--) {
      const t = this.tethers[i], a = findBody(w, t.a), b = findBody(w, t.b);
      if (!a || !b || w.tick >= t.until) { this.tethers.splice(i, 1); continue; }
      between(a, alpha, p).y += a.eye * 0.8;
      between(b, alpha, r).y += b.eye * 0.6;
      fx.grapple(p, r, 0, t.element ? ELEMENT_COLORS[t.element] : undefined);
    }

    for (const z of w.zones) {
      let n = this.zones.get(z.id);
      if (!n) this.zones.set(z.id, (n = { nextAt: -1, seen: 0 }));
      n.seen = this.frame;
      if (time < n.nextAt) continue;
      const left = Math.max(0.3, (z.until - w.tick) / 60);
      const at = z.follow ? between(z.follow as Body, alpha, r) : r.set(z.at.x, z.at.y, z.at.z);
      at.y = floorUnder(w, at.x, at.y, at.z) + 0.02;
      const element = z.element ?? WORKS[z.look];
      if (z.drift) { fx.smoke(at.setY(at.y + 1), z.radius * 0.45, 3, 0.9, element === 'fire' ? 0xff8a2a : 0xb8c4d8); if (element) fx.element(element, at.setY(at.y - 1), z.radius, 0.3); n.nextAt = time + 0.12; }
      else if (element === 'fire' && !z.follow) { fx.burningGround(at, z.radius, left); n.nextAt = Infinity; }
      else if (element) { fx.element(element, at, z.radius, 0.3); n.nextAt = time + (element === 'frost' ? 1.8 : 0.55); }
      else { fx.smoke(at, Math.min(2.4, z.radius * 0.5), 3, 1, 0x9ac42a); fx.shockwave(at, z.radius, 0x9ac42a, 0.7); n.nextAt = time + 0.6; }
    }
    if (this.zones.size > w.zones.length) for (const [id, n] of this.zones) if (n.seen !== this.frame) this.zones.delete(id);

    if (time >= this.fumeAt) { this.fumeAt = time + 0.12; this.simmer(w); }

    // Marks over anything with a status, a few times a second.
    if (time >= this.marksAt) {
      this.marksAt = time + 0.16;
      const me = playerBody(w), { camera } = f;
      for (const a of w.actors as readonly Body[]) {
        if (!a.alive || a.seat || a === me || !a.status.size) continue;
        if (camera.position.distanceToSquared(p.set(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z)) > 55 * 55) continue;
        for (const id of a.status.keys()) fx.status(MARKS[id], p, a.size === 'infantry' ? 0.35 : 1.2);
      }
      for (const a of w.actors as readonly Body[]) {
        if (!a.alive || a.doomAt === null || a === me || !this.chest(a.id, p)) continue;
        fx.smoke(p, 1.5, 2, 1.1, 0x15151c);
        fx.sparks(p, UP, 5, FX_COLORS.gun, 10);
      }
    }
  }

  /** Fumes and bubbles over the acid. */
  private simmer(w: WorldView): void {
    if (this.poolsOf !== w.arena) {
      this.poolsOf = w.arena;
      this.pools = (w.arena?.looks ?? []).flatMap((look, i) => { const { c, h } = w.arena.solids[i]; return look === 'acid' ? [{ x: c.x, y: c.y + h.y, z: c.z, w: h.x * 2 - 1, d: h.z * 2 - 1 }] : []; });
    }
    if (!this.pools.length) return;
    const a = this.pools[Math.floor(this.random() * this.pools.length)];
    this.fx.fume(p.set(a.x + (this.random() - 0.5) * a.w, a.y + 0.1, a.z + (this.random() - 0.5) * a.d), ACID);
  }

  clear(): void {
    this.tethers.length = 0;
    this.zones.clear();
    this.sizes.clear();
    this.marksAt = this.fumeAt = 0;
    this.fx.clear();
  }

  dispose(): void {
    this.fx.dispose();
  }
}
