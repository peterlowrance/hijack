import * as THREE from 'three';
import type { SimEvent } from '../game/core/events';
import type { Action, Element, StatusId } from '../game/core/vocab';
import type { WorldView } from '../game/core/world';
import { createSeededRandom } from '../game/random';
import { FX_COLORS, type Fx } from './fx';
import { ELEMENT_COLORS } from './ink';
import { inTurn, wornOn } from './firstperson/worn';
import { ROAR, sincePower } from './front';
import { lookOut } from './throws';
import { GOLD_LIGHT, WEAR } from './titan';
import { between, findBody, floorUnder, inside, playerBody, type Barrel, type Body, type Frame, type ViewPart } from './part';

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

/** Metres a second at which the air outside the window shows. Walking never does. */
const RUSH = 17;
/** Ticks the bomber's jets burn at full. */
const THRUST = 30;
/** Height of the tesla's pylon in metres: the simulation's lightning starts there. */
const PYLON = 3;
/** Ticks between two of those marks. */
const MARKED = 8;
const STEAM = 0xe8eef4;
/** Reserved: boss parts and finishers. */
const RIP = 0xff1fc7, SOOT = 0x15151c, HOT = 0xffd23a;

/** The refinery's own lamp colour. */
const ACID = 0xc8ff2e;

interface Tether { a: number; b: number; until: number; element: Element | null }

const p = new THREE.Vector3(), r = new THREE.Vector3(), d = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** Half the thickness of a harpooner's cable in metres, in flight and once it holds. */
const LOOSE = 0.03, TAUT = 0.065;

/** The green of repairs, as of health. */
const MEND = 0x2bff88;

/** Turns what happened into ink: flashes, explosions, dust, lightning. Everything that goes on for longer is read from the world. */
export class EffectsView implements ViewPart {
  private readonly tethers: Tether[] = [];
  private readonly zones = new Map<number, { nextAt: number; seen: number }>();
  /** Where every body was last seen, because an event may name one that is already gone. */
  private readonly sizes = new Map<number, Body['size']>();
  private marksAt = 0;
  /** Tick of the next mark an element of yours may leave where it hits. */
  private nextMark = 0;
  private fumeAt = 0;
  /** When the player's titan next blows off steam, or shows how fast it is. */
  private ventAt = 0;
  private raisedAt = -1;
  /** The titan the player last sent off: when it goes up, their upgrade for ejecting shows. */
  private wreck = -1;
  /** Boxes of acid in this arena. */
  private pools: { solid: number; x: number; y: number; z: number; w: number; d: number }[] = [];
  private poolsOf: WorldView['arena'] = null;
  private readonly random = createSeededRandom(11);
  private frame = 0;

  /** `barrel` finds the visible end of a body's gun; `chest` the middle of a titan, `hole` where a battered one smokes from. */
  constructor(
    readonly fx: Fx,
    private readonly barrel: Barrel,
    private readonly chest: (titan: number, out: THREE.Vector3) => boolean,
    private readonly hole: (titan: number, out: THREE.Vector3) => boolean,
  ) {}

  event(ev: SimEvent, w: WorldView): void {
    const { fx } = this, me = playerBody(w), mine = 'by' in ev && ev.by === me.id;
    switch (ev.t) {
      case 'spawned': this.sizes.set(ev.who, findBody(w, ev.who)?.size ?? 'infantry'); break;
      case 'fired': {
        if (mine && me.titan && ev.weapon === `${me.def}.power`) this.power(me, w);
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
        const worn = mine && !ev.element ? this.worn(w) : null;
        if (BEAMS.has(ev.source)) { fx.beam(p, ev.to, 0.55, worn ? ELEMENT_COLORS[worn] : color); if (worn) fx.elementTrail(worn, p, ev.to); }
        else if (worn) fx.charged(worn, p, ev.to, heavy || me.titan !== null);
        else fx.tracer(p, ev.to, color, heavy ? 0.1 : 0.035);
        d.subVectors(p, r.set(ev.to.x, ev.to.y, ev.to.z)).normalize();
        fx.impact(ev.to, d, heavy ? 0.7 : 0.35, worn ? ELEMENT_COLORS[worn] : color);
        break;
      }
      case 'burst': this.burst(ev, w); break;
      case 'cone':
        d.set(ev.aim.x, ev.aim.y, ev.aim.z).normalize();
        if (!this.barrel(ev.by, p, ev.source)) p.set(ev.at.x, ev.at.y, ev.at.z);
        {
          const worn = mine && !ev.element ? this.worn(w) : null;
          if (BLADES.has(ev.source)) this.slash(p, d, ev.range, ev.angle, worn);
          else if (ev.element && ev.element !== 'fire') fx.elementTrail(ev.element, p, r.copy(p).addScaledVector(d, ev.range));
          else {
            fx.flamethrower(p, d, ev.range, mine, worn ? ELEMENT_COLORS[worn] : mine ? undefined : FX_COLORS.enemyFire);
            if (worn) for (let i = 0; i < 2; i++) fx.mark(worn, r.copy(p).addScaledVector(d, ev.range * (0.45 + 0.5 * this.random())), 0.8);
          }
        }
        break;
      case 'arc': fx.lightning(ev.from, ev.to, ev.element ? ELEMENT_COLORS[ev.element] : undefined); break;
      case 'pull': fx.element('magnet', this.ground(ev.at, w), ev.radius); break;
      case 'tether': this.tethers.push({ a: ev.a, b: ev.b, until: w.tick + ev.seconds * 60, element: ev.element }); break;
      case 'shatter': fx.element('frost', ev.at, 2.2, 0.7); break;
      case 'hit': {
        if (ev.dot || ev.target === me.id) break;
        const size = this.sizes.get(ev.target);
        d.set(me.pos.x - ev.at.x, 0.4, me.pos.z - ev.at.z).normalize();
        const worn = mine && (ev.action === 'gun' || ev.action === 'titan') ? ev.element ?? this.worn(w) : null;
        if (size === 'infantry') fx.sparks(ev.at, d, 3, 0x101014, 4);
        else fx.impact(ev.at, d, ev.weak ? 0.9 : 0.35, ev.weak ? 0xff1fc7 : worn ? ELEMENT_COLORS[worn] : FX_COLORS.gun);
        // One at a time: a dozen a second would cover whoever you are shooting at.
        if (worn && w.tick >= this.nextMark) { this.nextMark = w.tick + MARKED; fx.mark(worn, ev.at, size === 'infantry' ? 0.3 : me.titan ? 0.8 : 0.45); }
        break;
      }
      case 'guardBroken': {
        p.set(ev.at.x, ev.at.y + (ev.titan ? 3.6 : 1.1), ev.at.z);
        d.set(me.pos.x - ev.at.x, 0.6, me.pos.z - ev.at.z).normalize();
        fx.impact(p, d, ev.titan ? 2.6 : 1.2, 0xfff2c8);
        fx.sparks(p, d, ev.titan ? 34 : 18, FX_COLORS.gun, ev.titan ? 15 : 10);
        break;
      }
      case 'blocked':
        d.set(me.pos.x - ev.at.x, 0.5, me.pos.z - ev.at.z).normalize();
        fx.impact(ev.at, d, ev.deflected ? 0.8 : 0.5, 0xfff2c8);
        break;
      case 'died': this.died(ev, w); break;
      case 'kneel': if (this.chest(ev.titan, p)) { fx.sparks(p, UP, 18, FX_COLORS.gun, 12); fx.smoke(p, 1.6, 4); } break;
      case 'shrugged': if (this.chest(ev.titan, p)) { fx.sparks(p, UP, 26, FX_COLORS.gun, 14); fx.smoke(p, 1.8, 5); } break;
      case 'password':
        if (ev.stage === 'open') { fx.screen.impact(GOLD_LIGHT, 0.16); if (this.chest(ev.titan, p)) fx.sparks(p, UP, 24, GOLD_LIGHT, 13); }
        else if (ev.stage === 'key' && this.chest(ev.titan, p)) fx.sparks(p, UP, 6, GOLD_LIGHT, 8);
        break;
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
        if (ev.stage === 'broken') { fx.explosion(ev.at, 2.4, FX_COLORS.explosion, floorUnder(w, ev.at.x, ev.at.y, ev.at.z)); fx.sparks(p.set(ev.at.x, ev.at.y, ev.at.z), UP, 26, RIP, 15); }
        break;
      case 'tear': this.tear(ev, w); break;
      case 'partRipped': fx.screen.impact(0xff1fc7, 0.2); break;
      case 'ult': {
        // Bosses have ults too, and theirs do not wear your colours.
        if (!w.actors.find((a) => a.id === ev.titan)?.boss) this.wreck = ev.titan;
        this.ground(ev.at, w);
        fx.shockwave(p, 22, undefined, 0.8);
        fx.groundCrack(p, 9);
        fx.flash(p, FX_COLORS.explosion, 500, 40, 0.6);
        if (ev.titan === me.id || w.player.mode.k === 'ult') fx.screen.impact(0xffe21f, 0.24);
        break;
      }
      case 'eject': {
        // Under your boots, not in your face.
        const worn = this.worn(w, 'eject');
        fx.explosion(p.set(ev.at.x, ev.at.y - 4, ev.at.z), 2.5, worn ? ELEMENT_COLORS[worn] : FX_COLORS.explosion, floorUnder(w, ev.at.x, ev.at.y, ev.at.z));
        fx.floatingDebris(ev.at, 9, 16, 3);
        fx.screen.burst(1);
        break;
      }
      case 'move': {
        const who = findBody(w, ev.who);
        if (!who) break;
        p.set(who.pos.x, who.pos.y + 0.05, who.pos.z);
        if (ev.what === 'land') { const hard = !who.titan && ev.speed > 24; fx.dust(p, who.titan ? 2.2 : hard ? 1.8 : 0.45, who.titan || hard ? 11 : 5); }
        else if (ev.what === 'dash') { fx.dust(p, who.titan ? 2 : 0.7, 8); if (ev.who === me.id && who.titan) this.thrust(me); else if (ev.who === me.id) fx.screen.burst(0.85); }
        else if (ev.what === 'double') fx.smoke(p, 0.4, 3, 0.4);
        break;
      }
      case 'stomp':
        this.ground(ev.at, w);
        if (ev.who === me.id) { this.quake(me, w); break; }
        fx.shockwave(p, ev.radius * 1.15, undefined, 0.4);
        fx.groundCrack(p, ev.radius * 0.65, 7);
        fx.dust(p, 2.4, 12);
        fx.debris(p, UP, 9, 0.3, 9, p.y);
        break;
    }
  }

  /** Hands on a loose part of a living boss. Out of the mount, where it gives, and away from the eye: nothing may hide the part itself. */
  private tear(ev: Extract<SimEvent, { t: 'tear' }>, w: WorldView): void {
    const { fx } = this, { at, typed } = ev, me = w.player.pilot.pos, boss = findBody(w, ev.boss);
    if (ev.slot === 'legs' || !this.barrel(ev.boss, p, ev.part)) p.set(at.x, at.y, at.z);
    d.set(me.x - p.x, 0, me.z - p.z).normalize().setY(0.9).normalize();
    if (ev.stage === 'grab') { fx.sparks(p, d, 14, RIP, 9); fx.debris(p, d, 4, 0.12, 6, p.y - 6); }
    else if (ev.stage === 'wrong') fx.sparks(p, d, 6, SOOT, 7);
    else if (ev.stage === 'key') {
      fx.sparks(p, d, 10 + typed * 5, RIP, 11 + typed * 2);
      // Past both sides of it as well: whoever hangs on it has the mount behind the part.
      const l = Math.hypot(d.x, d.z) || 1, x = d.z / l, z = -d.x / l;
      for (const s of [-1, 1]) {
        r.set(at.x + x * s * 0.9, at.y + 0.2, at.z + z * s * 0.9);
        fx.sparks(r, d.set(x * s, 0.6, z * s).normalize(), 6 + typed * 4, HOT, 12 + typed * 2);
        fx.sparks(r, d, 4 + typed * 3, RIP, 14 + typed * 2);
      }
      fx.debris(p, d, 2 + typed * 2, 0.16, 8, p.y - 6);
      fx.flash(p, RIP, 60 + typed * 40, 9, 0.2);
    } else if (ev.stage === 'torn') {
      const floor = floorUnder(w, at.x, at.y, at.z);
      fx.explosion(p, 3.4, FX_COLORS.explosion, floor);
      fx.shockwave(p, 9, RIP, 0.45, d.set(p.x - boss.pos.x, 0, p.z - boss.pos.z).normalize());
      fx.sparks(p, UP, 44, RIP, 22);
      fx.debris(p, UP, 12, 0.4, 13, floor);
      fx.screen.impact(RIP, 0.1);       // shorter than the picture stands still, so that you see it come off
    }
  }

  /** What became of the parts of a boss: a loose one spits pink for as long as it can be grabbed, a hole smokes, and shorts out now and then. */
  private wounds(w: WorldView, time: number): void {
    if (time < this.woundAt) return;
    this.woundAt = time + 0.11;
    const { fx } = this, beat = this.beat++, me = w.player.pilot.pos;
    for (const a of w.actors) {
      if (!a.boss || !a.alive || a.boss.fortress) continue;
      a.boss.weak.forEach(({ brokenUntil, part }, i) => {
        if (brokenUntil <= w.tick || !this.barrel(a.id, p, part)) return;
        const turn = beat + i * 5;
        if (brokenUntil < Infinity) {
          fx.sparks(p, UP, turn % 5 ? 3 : 14, RIP, turn % 5 ? 9 : 20);
          // To be found from afar. Close up it would only be in the way.
          if (turn % 9 === 0 && Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z) > 11) fx.ping(p, 3, RIP);
        } else {
          if (turn % 3 === 0) fx.smoke(p, 1.3, 1, 1.4, SOOT);
          if (turn % 19 === 0) fx.sparks(p, UP, 12, FX_COLORS.gun, 9);
        }
      });
    }
  }
  private woundAt = 0;
  private beat = 0;

  /** The element on what the player is holding, on foot or in a titan, or on something else they do. Two take turns. */
  private worn(w: WorldView, action: Action = w.player.pilot.seat ? 'titan' : 'gun'): Element | null {
    return inTurn(wornOn(w.player.holder.owned, action), w.tick);
  }

  private ground(at: { x: number; y: number; z: number }, w: WorldView): THREE.Vector3 {
    return p.set(at.x, floorUnder(w, at.x, at.y, at.z) + 0.02, at.z);
  }

  private burst(ev: Extract<SimEvent, { t: 'burst' }>, w: WorldView): void {
    const { fx } = this, floor = floorUnder(w, ev.at.x, ev.at.y, ev.at.z), low = ev.at.y - floor < 2.5;
    // pods.ts shows its landing.
    if (ev.source === 'pod') return;
    if (ev.element && ev.element !== 'fire') {
      if (low) fx.element(ev.element, r.set(ev.at.x, floor + 0.02, ev.at.z), ev.radius);
      else fx.explosion(ev.at, ev.radius * 0.6, ELEMENT_COLORS[ev.element], floor);
      return;
    }
    // What it hits wears your upgrade as well: a grenade, a shell, or the wreck you ejected from. An ult has none.
    const me = playerBody(w), wreck = ev.source === 'crash';
    const worn = ev.by !== me.id || ev.element || ev.radius >= 13 ? null : wreck ? this.worn(w, 'eject') : ev.source === me.def || ev.source === w.player.guns[w.player.hand]?.id ? this.worn(w) : null;
    if (wreck && worn && low) fx.element(worn, r.set(ev.at.x, floor + 0.02, ev.at.z), ev.radius * 1.75);
    // Your own ult has a titan standing in it: the crash that follows is the big one.
    if (ev.radius >= 13) fx.titanExplosion(r.set(ev.at.x, Math.max(ev.at.y, floor + 1.5), ev.at.z), ev.radius / 13, FX_COLORS.explosion, floor);
    else fx.explosion(r.set(ev.at.x, Math.max(ev.at.y, floor + 0.5), ev.at.z), ev.radius * 0.8, worn ? ELEMENT_COLORS[worn] : FX_COLORS.explosion, floor);
    if (ev.element === 'fire' && low) fx.element('fire', r.set(ev.at.x, floor + 0.02, ev.at.z), ev.radius);
  }

  /** A blade's path: a fan of streaks across the arc. */
  private slash(at: THREE.Vector3, dir: THREE.Vector3, range: number, angle: number, worn: Element | null): void {
    const yaw = Math.atan2(dir.x, dir.z), wide = Math.min(angle, 1.3);
    for (let i = 0; i < 6; i++) {
      const a = yaw - wide + (i / 5) * wide * 2, b = a + wide * 0.4;
      r.set(at.x + Math.sin(a) * range * 0.75, at.y - 0.6 + i * 0.25, at.z + Math.cos(a) * range * 0.75);
      d.set(at.x + Math.sin(b) * range, at.y - 0.4 + i * 0.25, at.z + Math.cos(b) * range);
      this.fx.beam(r, d, 0.22, worn ? ELEMENT_COLORS[worn] : 0xfff2dc, 0.2);
      // Not in the middle, where whoever you are cutting stands.
      if (worn && (i < 2 || i > 3)) this.fx.mark(worn, d, 0.7);
    }
  }

  /**
   * Your own stomp. The feet are far below the window, so the ground has to answer out in front of it: a ring races
   * away over it, cracks run after the ring, and slabs jump up in rows.
   */
  private quake(me: Body, w: WorldView): void {
    const { fx } = this, free = lookOut(w, 26), near = Math.max(5, Math.min(10, free - 4)), far = Math.max(near + 1, Math.min(20, free - 1));
    const worn = this.worn(w, 'stomp');
    fx.shockwave(p, 30, worn ? ELEMENT_COLORS[worn] : undefined, 0.6);
    fx.groundCrack(p, 26, 6, 17);
    if (worn) fx.wave(worn, p, me.yaw, near, far, 1.2);
    fx.heave(p, me.yaw, near, far, worn ? 1 : 1.5);
    fx.dustWall(p, near + 2, far + 3, 1.2, 7, me.yaw, 0.9);
    const sx = -Math.sin(me.yaw), sz = -Math.cos(me.yaw);
    for (const at of [-1, 1]) {
      r.set(p.x + sx * near + sz * at * 4, p.y + 0.3, p.z + sz * near - sx * at * 4);
      fx.debris(r, d.set(sx * 0.35 + sz * at * 0.12, 1, sz * 0.35 - sx * at * 0.12), 8, 0.42, 17, p.y, undefined, true);
    }
  }

  /** A place as seen from the player's seat: metres to the right, up and ahead of the eye. */
  private outside(me: Body, right: number, up: number, away: number, out: THREE.Vector3): THREE.Vector3 {
    const s = Math.sin(me.intent.yaw), c = Math.cos(me.intent.yaw);
    return out.set(me.pos.x + right * c - away * s, me.pos.y + me.eye + up, me.pos.z - right * s - away * c);
  }

  /** The player's titan used its power. What it does may take a moment; that it does something shows now, outside the glass. */
  private power(me: Body, w: WorldView): void {
    const { fx } = this;
    this.barrel(me.id, r);
    d.set(-Math.sin(me.yaw), 0, -Math.cos(me.yaw));
    switch (me.def) {
      // Everything hot goes out at once.
      case 'minigun':
        for (const x of [0.2, 1, 2]) fx.vent(r, p.set(-d.z * x, 1.4, d.x * x).normalize(), 0.55, 3, 16, STEAM);
        break;
      // It digs its feet in.
      case 'railgun':
        for (const x of [-1, 1]) fx.vent(this.outside(me, x * 3.2, -2.2, 5.5, p), UP, 0.8, 4, 5);
        fx.sparks(r, d, 14, 0xfff07a, 9);
        break;
      case 'tesla':
        for (let i = -1; i < 2; i++) fx.lightning(r, this.outside(me, i * 3.5, 1.2 - Math.abs(i), 9, p), undefined, 0.07);
        break;
      case 'duelist': case 'bulwark':
        fx.rush(this.outside(me, 0, 0, 12, p), d, 14, 8, 11);
        break;
      // Full thrust, straight down past the window.
      case 'bomber':
        fx.dustWall(this.ground(me.pos, w), 6, 16, 1.6, 12, me.yaw, 1.2);
        break;
    }
  }

  /** The player's titan dashes: its thrusters kick up smoke on the side it leaves, and the air streaks past. */
  private thrust(me: Body): void {
    const { fx } = this, { dashDir: to } = me.titan, right = to.x * Math.cos(me.intent.yaw) - to.z * Math.sin(me.intent.yaw);
    r.set(-to.x, 0.5, -to.z).normalize();
    for (const x of Math.abs(right) > 0.4 ? [-Math.sign(right)] : [-1, 1]) fx.vent(this.outside(me, x * 4.2, -2, 5.5, p), r, 0.75, 4, 9);
    fx.rush(this.outside(me, 0, 0, 12, p), to, 10, 8, 10);
  }

  /** The player's own titan, for as long as something about it goes on. */
  private machine(me: Body, w: WorldView, time: number): void {
    const { fx } = this, { act, titan: rig } = me, since = sincePower(me, w.tick);
    if (act.id === 'stomp' && act.at !== this.raisedAt) {
      // The leg comes up with a hiss.
      this.raisedAt = act.at;
      for (const x of [-1, 1]) fx.vent(this.outside(me, x * 4, -2.3, 5.5, p), UP, 0.4, 2, 7, STEAM);
    }
    if (me.def === 'furnace' && since < ROAR && this.barrel(me.id, p)) {
      this.outside(me, 0, -me.eye, 13, r);
      const worn = this.worn(w);
      fx.flamethrower(p, d.subVectors(r, p).normalize(), 12, true, worn ? ELEMENT_COLORS[worn] : undefined);
    }
    if (me.def === 'bomber' && since < THRUST) for (const x of [-1, 1]) fx.exhaust(this.outside(me, x * 4.1, 1.9, 6, p), this.outside(me, x * 4.5, -4.5, 6, r), 0.55);
    if (time < this.ventAt) return;
    this.ventAt = time + 0.05;
    const fast = Math.hypot(me.vel.x, me.vel.y, me.vel.z);
    if (fast > RUSH) fx.rush(this.outside(me, 0, 0, 12, p), d.set(me.vel.x, me.vel.y, me.vel.z).divideScalar(fast), 5, 8, Math.min(12, fast * 0.4));
    if (rig.noHeat > 0 && this.barrel(me.id, p)) fx.vent(p, d.set(-Math.cos(me.intent.yaw) * -0.5, 1, Math.sin(me.intent.yaw) * -0.5).normalize(), 0.22, 1, 7, STEAM);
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
    if (ev.source === 'glory') {
      const move = w.player.glory?.move;
      if (move === 'jack') { fx.element('shock', p, 1.6, 0.8); fx.sparks(p, UP, 16, ELEMENT_COLORS.shock, 11); }
      else if (move === 'slam') fx.shockwave(this.ground(ev.at, w), 2.4, 0xfff2dc, 0.35);
    }
    p.set(ev.at.x, ev.at.y + high, ev.at.z);
    fx.impact(p, r.copy(d).negate(), seated ? 1.5 : 0.95, 0xfff2dc);
    fx.sparks(p, d.setY(0.55).normalize(), seated ? 7 : 10, 0x101014, seated ? 15 : 11);
  }

  private died(ev: Extract<SimEvent, { t: 'died' }>, w: WorldView): void {
    const { fx } = this, floor = floorUnder(w, ev.at.x, ev.at.y, ev.at.z), me = playerBody(w);
    if ((ev.by === me.id || ev.by === w.player.pilot.id) && (ev.kind === 'trooper' || ev.kind === 'swarm' || ev.kind === 'drone')) this.kill(ev, me, w);
    if (ev.kind === 'titan' || ev.kind === 'boss') {
      p.set(ev.at.x, ev.at.y + (ev.kind === 'boss' ? 6 : 3.4), ev.at.z);
      const worn = ev.target === this.wreck ? this.worn(w, 'eject') : null;
      fx.titanExplosion(p, ev.kind === 'boss' ? 1.6 : 1, worn ? ELEMENT_COLORS[worn] : FX_COLORS.explosion, floor);
      if (Math.hypot(me.pos.x - ev.at.x, me.pos.z - ev.at.z) < 22) fx.screen.impact(0xffb63a, 0.16);
    } else if (ev.kind === 'drone') fx.explosion(ev.at, 0.9, FX_COLORS.explosion, floor);
    else if (ev.kind !== 'pilot') {
      if (ev.frozen) { fx.element('frost', ev.at, 1.4, 0.5); return; }
      d.set(ev.vel.x, 2, ev.vel.z).normalize();
      fx.inkSplat(p.set(ev.at.x, floor + 0.02, ev.at.z), UP, ev.kind === 'swarm' ? 0.5 : 0.9, d);
    }
    this.sizes.delete(ev.target);
  }

  /** An engineer at work: a green beam from the lance to the titan, sparks where it lands. */
  private mending(w: WorldView, alpha: number, time: number): void {
    const { fx } = this;
    for (const a of w.actors) {
      if (!a.alive || a.def !== 'engineer' || (a.troop?.state !== 'mend' && a.troop?.state !== 'hook')) continue;
      let to: Body | null = null, near = 20;
      for (const t of w.actors) if (t.kind === 'titan' && t.alive && t.team === a.team && t.doomAt === null) { const l = Math.hypot(t.pos.x - a.pos.x, t.pos.z - a.pos.z); if (l < near && (t.hp < t.maxHp || t.kneelUntil > w.tick)) { near = l; to = t as Body; } }
      if (!to) continue;
      between(a as Body, alpha, p); between(to, alpha, r);
      p.y += a.eye * 0.85; r.y += to.height * 0.55;
      const l = Math.hypot(r.x - p.x, r.z - p.z) || 1, full = a.troop.state === 'mend' ? 1 : 0.5;
      p.x += ((r.x - p.x) / l) * 0.7; p.z += ((r.z - p.z) / l) * 0.7;
      // To its skin, not its middle.
      r.x -= ((r.x - p.x) / l) * to.radius * 0.8; r.z -= ((r.z - p.z) / l) * to.radius * 0.8;
      // Three strands winding round each other: thin ones on their own get lost across an arena. One while it is still catching.
      for (let i = 0; i < (full === 1 ? 3 : 1); i++) fx.grapple(p, r, full === 1 ? Math.sin(time * 11 + i * 2.1) * 0.9 : 0, MEND);
      if (full === 1 && time >= this.mendAt) { fx.sparks(r, UP, 9, MEND, 6); this.sparked = true; }
    }
    if (this.sparked) { this.mendAt = time + 0.12; this.sparked = false; }
  }
  /** A harpoon in the air trails its cable. One that holds is thick, bright and taut, from the titan straight to the man who fired it. */
  private cables(w: WorldView, alpha: number, time: number, me: Body, seated: boolean): void {
    const { fx } = this;
    for (const s of w.shots) if (s.look === 'harpooner' && this.barrel(s.owner.body.id, p)) fx.grapple(p, between(s, alpha, r), 0.3, FX_COLORS.harpoon, LOOSE);
    let held = false;
    for (const a of w.actors) {
      const t = a.alive && a.troop?.state === 'haul' ? findBody(w, a.troop.hooked) : null;
      if (!t || !this.barrel(a.id, p)) continue;
      between(t, alpha, r);
      d.set(p.x - r.x, 0, p.z - r.z).normalize();
      // From the seat it is stuck in the hull at the left corner of the window, clear of the gun and the prompt. From outside, in the chest.
      if (seated && t === me) this.outside(me, -4, -1.3, 4.2, r);
      else { r.x += d.x * t.radius * 0.85; r.z += d.z * t.radius * 0.85; r.y += t.height * 0.55; }
      fx.grapple(p, r, 0, FX_COLORS.harpoon, TAUT);
      if (t === me) held = true;
      if (time >= this.strainAt) { fx.sparks(r, d.setY(0.5), 4, FX_COLORS.harpoon, 6); fx.sparks(p, UP, 3, FX_COLORS.harpoon, 4); this.strained = true; }
      this.end.copy(r);
    }
    if (this.strained) { this.strainAt = time + 0.18; this.strained = false; }
    // It bites, and later it lets go: both can be seen.
    if (held !== this.roped) { this.roped = held; fx.sparks(this.end, UP, held ? 24 : 16, FX_COLORS.harpoon, held ? 11 : 8); }
  }
  private strainAt = 0;
  private strained = false;
  private roped = false;
  private readonly end = new THREE.Vector3();
  private mendAt = 0;
  private sparked = false;

  sync(f: Frame): void {
    const { fx } = this, { w, alpha, time } = f;
    this.frame++;
    const me = playerBody(w), seated = inside(w);
    fx.screen.seated = seated;
    if (seated && me.titan) this.machine(me, w, time);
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
      const element = z.element ?? WORKS[z.look], flame = z.owner.isPlayer ? undefined : FX_COLORS.enemyFire;
      if (z.drift) { fx.smoke(at.setY(at.y + 1), z.radius * 0.45, 3, 0.9, element === 'fire' ? 0xff8a2a : 0xb8c4d8); if (element) fx.element(element, at.setY(at.y - 1), z.radius, 0.3); n.nextAt = time + 0.12; }
      else if (z.look === 'furnace.power') { fx.burningGround(at, z.radius, left, 2.8, flame); n.nextAt = Infinity; }
      else if (z.look === 'tesla.power') this.pylon(at, z.radius, left, n, time);
      else if (element === 'fire' && !z.follow) { fx.burningGround(at, z.radius, left, 1, flame); n.nextAt = Infinity; }
      else if (element) { fx.element(element, at, z.radius, 0.3); n.nextAt = time + (element === 'frost' ? 1.8 : 0.55); }
      else { fx.smoke(at, Math.min(2.4, z.radius * 0.5), 3, 1, 0x9ac42a); fx.shockwave(at, z.radius, 0x9ac42a, 0.7); n.nextAt = time + 0.6; }
    }
    if (this.zones.size > w.zones.length) for (const [id, n] of this.zones) if (n.seen !== this.frame) this.zones.delete(id);

    this.mending(w, alpha, time);
    this.cables(w, alpha, time, me, seated);
    this.wounds(w, time);
    if (time >= this.fumeAt) { this.fumeAt = time + 0.12; this.simmer(w); }

    // Marks over anything with a status, a few times a second.
    if (time >= this.marksAt) {
      this.marksAt = time + 0.16;
      const { camera } = f;
      for (const a of w.actors as readonly Body[]) {
        if (!a.alive || a.seat || a === me || !a.status.size) continue;
        if (camera.position.distanceToSquared(p.set(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z)) > 55 * 55) continue;
        for (const id of a.status.keys()) fx.status(MARKS[id], p, a.size === 'infantry' ? 0.35 : 1.2);
      }
      const beat = Math.floor(time / 0.16);
      for (const a of w.actors as readonly Body[]) {
        if (!a.alive || a === me) continue;
        if (a.doomAt !== null) {
          if (!this.hole(a.id, p)) continue;
          fx.smoke(p, 1.5, 2, 1.1, 0x15151c);
          fx.sparks(p, UP, 5, FX_COLORS.gun, 10);
        } else if (a.kind === 'titan' && a.hp < a.maxHp * WEAR.dying && this.hole(a.id, p)) {
          // A thin black trail, and a short circuit every second or so.
          fx.smoke(p, 0.9, 1, 1.5, 0x15151c);
          if ((beat + a.id * 3) % 7 === 0) fx.sparks(p, UP, 8, FX_COLORS.gun, 8);
        }
      }
    }
  }

  /** A mast stands where it landed, and lightning runs from its tip to the edge of what it reaches. */
  private pylon(at: THREE.Vector3, radius: number, left: number, n: { nextAt: number }, time: number): void {
    const { fx } = this;
    if (n.nextAt < 0) fx.mast(at, PYLON, left);
    fx.element('shock', at, radius, 0.3);
    p.set(at.x, at.y + PYLON, at.z);
    const a = this.random() * 6.28;
    fx.lightning(p, r.set(at.x + Math.cos(a) * radius, at.y, at.z + Math.sin(a) * radius));
    fx.status('shock', p, 1.1);
    n.nextAt = time + 0.45;
  }

  /** Fumes and bubbles over the acid. */
  private simmer(w: WorldView): void {
    if (this.poolsOf !== w.arena) {
      this.poolsOf = w.arena;
      this.pools = (w.arena?.looks ?? []).flatMap((look, i) => { const { c, h } = w.arena.solids[i]; return look === 'acid' ? [{ solid: i, x: c.x, y: c.y + h.y, z: c.z, w: h.x * 2 - 1, d: h.z * 2 - 1 }] : []; });
    }
    if (!this.pools.length) return;
    const a = this.pools[Math.floor(this.random() * this.pools.length)];
    // Drained: see Arenas that change.
    if (!w.solids.solids[a.solid].alive) return;
    this.fx.fume(p.set(a.x + (this.random() - 0.5) * a.w, a.y + 0.1, a.z + (this.random() - 0.5) * a.d), ACID);
  }

  clear(): void {
    this.tethers.length = 0;
    this.zones.clear();
    this.sizes.clear();
    this.marksAt = this.fumeAt = this.ventAt = this.strainAt = this.woundAt = 0;
    this.roped = false;
    this.wreck = -1;
    this.nextMark = 0;
    this.fx.clear();
  }

  dispose(): void {
    this.fx.dispose();
  }
}
