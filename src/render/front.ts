import * as THREE from 'three';
import { arms } from '../game/core/use';
import type { SimEvent } from '../game/core/events';
import { Content } from '../game/core/registry';
import { stat } from '../game/core/stats';
import type { Actor, Holder } from '../game/core/types';
import { TITANS, type Element } from '../game/core/vocab';
import type { WorldView } from '../game/core/world';
import { harpoonedBy } from '../game/enemies/cable';
import type { PlayerMode } from '../game/player/state';
import { PILOT } from '../game/player/tuning';
import { codeOf } from '../game/titan';
import { BLAZE, FirstPerson, GUN_IDS, inTurn, wornOn, type CockpitId, type CockpitInput, type GunId, type HandsInput } from './firstperson';
import { ELEMENT_COLORS } from './ink';
import type { PartAt } from './camera';
import { PartModel } from './models';
import type { Theft } from './theft';
import { between, clamp01, inside, playerBody, shotReach, type Body, type Frame } from './part';

const TICKS = 60;
type Tear = Extract<PlayerMode, { k: 'ripPart' }>;
/** Upward speeds, m/s, at which the launch of an eject turns into floating, and floating into falling. */
const FLOATS = 9, FALLS = -7;

/** How hard a titan's own weapon goes off in the cab. The rest are 1. */
const LOUD: Partial<Record<string, number>> = { artillery: 1.5, bomber: 1.4, bulwark: 1.3, railgun: 1.6 };
/** Ticks the furnace's nozzles roar when it lays its wall, the railgun takes to brace, and the shield stays up. */
export const ROAR = 16;
const BRACE = 42, GUARD = 0.75;
/** Tearing at a loose part: how far an arm reaches in metres, ticks one haul takes and how far it goes, ticks a hand is off it after a wrong key, and ticks both arms fly up once it is off. */
const REACHES = 0.95, HAUL = 10, HAULS = 0.14, SLIP = 14, FLUNG = 22;
/** The colour of a flash at the muzzle. Lightning has its own. */
const SPARK: number = 0xff8a3a;

/** What the player sees of themselves: gloves and gun on foot, the cockpit in a titan. */
export class FrontView {
  readonly first = new FirstPerson();
  /** Towards the sun, set by the scenery. */
  readonly sun = new THREE.Vector3(0.5, 0.7, 0.4);
  /** The steal going on, for the hands to follow. */
  theft: Theft | null = null;
  private readonly hook = new THREE.Vector3();
  private readonly grips = { R: new THREE.Vector3(), L: new THREE.Vector3() };
  private readonly hands: HandsInput = { gun: null, move: 'stand', speed: 0, yaw: 0, pitch: 0, reload: null, charge: 0, grapple: null, hook: null, punch: null, toss: null, rip: null, grips: null };
  private readonly cockpit: CockpitInput = { titan: 'minigun', yaw: 0, pitch: 0, hull: 1, heat: 0, dash: 1, power: 1, moveX: 0, moveY: 0, doomed: false, code: '', typed: -1, wrong: false };
  private readonly show = { hands: { hands: this.hands }, cockpit: { cockpit: this.cockpit } };
  private bolted = '';
  private arms: PartModel[] = [];
  /** The boss part in both hands while it is being torn off a wreck. */
  private torn: PartModel | null = null;
  /** Thrown clear after tearing a part off a boss: in the air as after an eject, but there is no cockpit left behind. */
  private flung = false;
  /** See `CameraRig.partAt`. */
  partAt: PartAt = () => false;
  /** What is on the gun and on the titans' arms now: two elements and the level of the first. And the element that has the flash. */
  private readonly wearing = { gun: { a: null as Element | null, b: null as Element | null, level: 0 }, titan: { a: null as Element | null, b: null as Element | null, level: 0 } };
  private flashes: Element | null = null;
  /** 0..1, how much of every jolt reaches the cab. A setting. */
  private heft = 1;
  /** Tick the last foot was raised for a stomp, and which one, -1 or 1. */
  private raisedAt = -1;
  private foot = 1;

  apply(shake: number, calm: boolean): void {
    this.heft = 0.3 + 0.7 * shake;
    this.first.cockpit.flash.calm = this.first.hands.flash.calm = this.first.dress.calm = calm;
  }

  event(ev: SimEvent, w: WorldView): void {
    const me = playerBody(w), seated = w.player.pilot.seat !== null, { hands, cockpit } = this.first;
    switch (ev.t) {
      case 'fired':
        if (ev.by !== me.id) break;
        if (seated && ev.weapon === `${me.def}.power`) this.power(me.def);
        else if (seated && ev.weapon !== me.def) { this.arms.find((a) => a.id === ev.weapon)?.fire(shotReach(w, ev.at, ev.aim, ev.by)); cockpit.knock(0.5); }
        else if (seated) cockpit.fire(LOUD[me.def] ?? 1);
        else hands.fire();
        break;
      case 'hit':
        if (ev.target === me.id && seated && !ev.dot) cockpit.knock(Math.min(1.4, 0.2 + ev.amount / 90), ev.amount % 2 > 1 ? 1 : -1);
        break;
      case 'stomp': if (ev.who === me.id) { cockpit.drop(5.5 * this.heft); this.tip(-14 * this.foot); } break;
      case 'mode': if (ev.to === 'latched') hands.land(1); if (ev.to !== 'foot') this.flung = false; break;
      case 'tear':
        if (ev.stage === 'grab') hands.land(1);
        this.flung = ev.stage === 'torn';
        break;
      case 'move':
        if (ev.who === me.id && ev.what === 'dash' && seated) this.lean(me);
        if (ev.who === me.id && ev.what === 'land') { if (seated) cockpit.drop(1.4); else hands.land(clamp01(Math.abs(ev.speed) / 20)); } break;
    }
  }

  /** The cab answers the button at once, whatever the power does later on. */
  private power(titan: string): void {
    const { cockpit } = this.first, { heft } = this;
    switch (titan) {
      case 'minigun': cockpit.drop(1.7 * heft); break;
      case 'railgun': cockpit.drop(2.2 * heft); break;
      case 'duelist': cockpit.fire(2); break;
      case 'bulwark': cockpit.prepare('bulwark').arms.L?.raise(GUARD); cockpit.drop(1.2 * heft); break;
      case 'tesla': cockpit.fire(1.1); cockpit.drop(0.8 * heft); break;
      case 'bomber': cockpit.drop(3.2 * heft); break;
    }
  }

  /** One rocket of the artillery's salvo: a flash at the edge of the window, left and right in turn, and a kick. */
  readonly salvo = (): void => {
    const { cockpit } = this.first;
    cockpit.fire(1.25);
    this.tip(cockpit.muzzle(this.hook).x > 0 ? -3.5 : 3.5);
  };

  /** Throws the cab to the right, or with less than nothing to the left. */
  private tip(speed: number): void {
    this.first.cockpit.knock(0.05, speed * 5 * this.heft);
  }

  /** A dash throws the whole cab the way it goes. */
  private lean(me: Body): void {
    const { x, z } = me.titan.dashDir, s = Math.sin(me.yaw), c = Math.cos(me.yaw), right = x * c - z * s, ahead = -x * s - z * c;
    this.tip(13 * right);
    this.first.cockpit.drop((0.8 + Math.abs(ahead)) * this.heft);
  }

  /** What goes on for longer than the press. */
  private work(t: Body, w: WorldView): void {
    const { cockpit } = this.first, { act, titan: rig } = t, since = sincePower(t, w.tick);
    if (act.id === 'stomp' && act.at !== this.raisedAt) {
      // The foot comes up: the cab rises and tips over onto the other one.
      this.raisedAt = act.at;
      this.foot = -this.foot;
      cockpit.drop(1.3 * this.heft);
      this.tip(12 * this.foot);
    }
    const turn = inTurn(this.first.worn, w.tick), spark = turn ? BLAZE[turn] : t.def === 'tesla' ? ELEMENT_COLORS.shock : SPARK;
    if (spark !== this.spark) cockpit.flash.setColor((this.spark = spark));
    if (rig.noHeat > 0) cockpit.prepare('minigun').arms.R?.whirl();
    if (t.def === 'furnace' && since < ROAR && w.tick !== this.roaredAt && since % 3 === 0) { this.roaredAt = w.tick; cockpit.fire(1); }
    cockpit.flash.charge = t.def === 'railgun' ? Math.max(rig.weapon.charge, since < BRACE ? 0.15 + (0.85 * since) / BRACE : 0) : 0;
  }
  private roaredAt = -1;
  private spark = SPARK;

  /** A foot of the player's own titan has landed. */
  footfall(strength: number): void {
    this.first.cockpit.knock(0.3 * strength * this.heft);
  }

  sync(f: Frame, look: { yaw: number; pitch: number }): void {
    const { w } = f, seat = inside(w) ? (w.player.pilot.seat as Body) : null;
    // Dropped into the seat from above.
    if (seat && w.player.mode.k === 'boarding' && !this.first.cockpit.root.visible) this.first.cockpit.drop(2.4);
    this.wear(w, !!seat);
    if (seat) { this.sit(seat, w, look); for (const a of this.arms) a.update(f.dt); }
    else this.stand(f, look);
    this.tear(w, f.dt);
    this.first.update(f.dt, f.camera, this.sun, seat ? this.show.cockpit : this.show.hands);
  }

  private stand(f: Frame, look: { yaw: number; pitch: number }): void {
    const { w, alpha } = f, { player } = w, { pilot, mode } = player, i = this.hands, now = w.tick + alpha;
    const gun = player.guns[player.hand], def = gun && Content.weapons.get(gun.id);
    i.yaw = look.yaw; i.pitch = look.pitch;
    i.speed = Math.hypot(pilot.vel.x, pilot.vel.z);
    i.gun = mode.k !== 'dead' && gun && (GUN_IDS as readonly string[]).includes(gun.id) ? (gun.id as GunId) : null;
    const wall = player.wall?.normal, ahead = -pilot.vel.x * Math.sin(look.yaw) - pilot.vel.z * Math.cos(look.yaw);
    i.move = wall ? (wall.x * Math.cos(look.yaw) - wall.z * Math.sin(look.yaw) > 0 ? 'wallLeft' : 'wallRight')
      : player.sliding > 0 ? 'slide' : flying(w) && !this.flung ? (pilot.vel.y > FLOATS ? 'launch' : pilot.vel.y > FALLS ? 'apex' : 'dive')
      : !pilot.grounded && pilot.airTicks > 4 ? 'air' : ahead > 7 ? 'sprint' : 'stand';
    // The gun stays up for a while after a shot, however fast you run.
    if (i.move === 'sprint' && gun && (gun.charge > 0 || gun.readyAt > w.tick - 60 || gun.reloadUntil)) i.move = 'stand';
    i.reload = null;
    if (gun?.reloadUntil > w.tick) {
      const all = Math.max(1, (def.reload ?? 1) * stat(player.holder as unknown as Holder, 'gun.reload') * TICKS);
      i.reload = clamp01(1 - (gun.reloadUntil - now) / all);
    }
    i.charge = gun?.charge ?? 0;
    const { act } = pilot, swing = act.id === 'punch' || act.id === 'glory' ? (now - act.at) / act.ticks : 1;
    const fling = (act.id === 'tossed' || act.id === 'torn') && mode.k === 'foot' ? (now - act.at) / (act.id === 'torn' ? FLUNG : act.ticks) : 1;
    i.toss = fling < 1 ? clamp01(fling) : null;
    i.punch = swing < 1 ? { at: clamp01(swing), move: act.id === 'glory' ? player.glory?.move ?? 'punch' : 'jab' } : null;
    i.rip = mode.k === 'ripPart' && !mode.point ? clamp01(mode.rip / Math.max(1, mode.need)) : null;
    i.grips = mode.k === 'ripPart' && mode.point ? this.clutch(f, mode as Tear) : null;
    if (this.theft?.active) {
      const { holds, hands, collar } = this.theft;
      i.grips = { R: holds.R ? f.camera.worldToLocal(this.grips.R.copy(hands.R)) : null, L: holds.L ? f.camera.worldToLocal(this.grips.L.copy(hands.L)) : null, collar };
    }
    if (mode.k === 'hooked') {
      i.grapple = clamp01((now - mode.since) / PILOT.hookTravel);
      const to = mode.to;
      if ('alive' in to) { between(to as Body, alpha, this.hook); this.hook.y += (to as Body).eye * 0.9; }
      // A loose part is carried along by its boss, between two ticks as well.
      else if (mode.loose) this.carried(mode.loose.boss as Body, to, alpha);
      else this.hook.set(to.x, to.y, to.z);
      i.hook = f.camera.worldToLocal(this.hook);
    } else { i.grapple = null; i.hook = null; }
  }

  /** Points `hook` at a place that moves with a boss. */
  private carried(boss: Body, at: { x: number; y: number; z: number }, alpha: number): void {
    const { x, y, z } = boss.pos, { hook } = this;
    between(boss, alpha, hook);
    hook.x += at.x - x; hook.y += at.y - y; hook.z += at.z - z;
  }

  /** Both hands on a loose part of a living boss, on the side of it that faces you. They go where it goes. */
  private clutch(f: Frame, m: Tear): HandsInput['grips'] {
    const { w, alpha, camera } = f, { grips, hook } = this, { lock } = m, boss = m.boss as Body, now = w.tick + alpha, { r } = m.point.at[m.spot];
    if (!this.partAt(boss.id, m.part, m.spot, hook)) this.carried(boss, m.at, alpha);
    camera.worldToLocal(hook);
    const far = hook.length() || 1, since = (now - lock.hitAt) / HAUL, haul = since < 1 ? Math.sin(Math.PI * Math.sqrt(clamp01(since))) * HAULS : 0;
    hook.multiplyScalar(Math.max(0.7, Math.min(REACHES, far - r * 0.8) - haul) / far);
    hook.y += 0.08;
    const apart = Math.min(0.38, r * 0.38);
    grips.R.set(hook.x + apart, hook.y, hook.z); grips.L.set(hook.x - apart, hook.y, hook.z);
    return { R: now - lock.missedAt < SLIP ? null : grips.R, L: grips.L, collar: false };
  }

  /** Tearing a part off a wreck: the hands hold that very part. */
  private tear(w: WorldView, dt: number): void {
    const { mode } = w.player, part = mode.k === 'ripPart' && !mode.point ? mode.part : null;
    if (part !== (this.torn?.id ?? null)) {
      this.torn?.dispose();
      this.torn = part && new PartModel(part, 'loose', 'hero').inHands();
      this.first.hands.carry(this.torn?.root ?? null);
    }
    this.torn?.update(dt);
  }

  /** The visible end of the player's gun, or of the boss arm `source`, in the world. */
  muzzle(world: THREE.PerspectiveCamera, out: THREE.Vector3, source?: string | null): void {
    const arm = this.first.cockpit.root.visible && source ? this.arms.find((a) => a.id === source) : null;
    if (arm) this.first.toWorld(world, arm.muzzle(out));
    else this.first.muzzle(world, out);
  }

  /** Puts the elements of your upgrades on whatever you are holding. */
  private wear(w: WorldView, seated: boolean): void {
    const { first, wearing } = this, on = seated ? 'titan' : 'gun', worn = wornOn(w.player.holder.owned, on), turn = inTurn(worn, w.tick);
    first.worn = worn;
    const now = wearing[on], a = worn[0]?.element ?? null, b = worn[1]?.element ?? null, level = worn[0]?.level ?? 0;
    if (a === now.a && b === now.b && level === now.level && (seated || turn === this.flashes)) return;
    now.a = a; now.b = b; now.level = level;
    if (seated) first.cockpit.wear(worn);
    else { this.flashes = turn; first.hands.wear(worn, turn); }
  }

  private sit(t: Body, w: WorldView, look: { yaw: number; pitch: number }): void {
    const i = this.cockpit, { mode } = w.player, def = Content.titans.has(t.def) ? Content.titans.get(t.def) : null, rig = t.titan;
    i.titan = (TITANS as readonly string[]).includes(t.def) ? (t.def as CockpitId) : 'minigun';
    i.yaw = look.yaw; i.pitch = look.pitch;
    i.hull = clamp01(t.hp / t.maxHp);
    i.heat = rig.weapon.reloadUntil > w.tick ? 1 : clamp01(rig.weapon.heat);
    i.dash = harpoonedBy(w, t.id) ? 0 : ready(rig.dashReadyAt, w.tick, def?.dashCooldown ?? 2.5);
    i.power = ready(rig.powerReadyAt, w.tick, def?.power.cooldown ?? 10);
    const s = Math.sin(look.yaw), c = Math.cos(look.yaw), { moveX, moveZ } = t.intent;
    i.moveX = moveX * c - moveZ * s;
    i.moveY = -moveX * s - moveZ * c;
    i.doomed = t.doomAt !== null;
    i.code = def ? codeOf(t as unknown as Actor) : '';
    const code = mode.k === 'titan' ? mode.code : null;
    i.typed = mode.k === 'ult' ? i.code.length : code?.open || code?.typed ? code.typed : -1;
    i.wrong = !!code && code.lockedUntil > w.tick;
    this.bolt(t);
    this.work(t, w);
  }

  /** Torn-off boss arms ride outside the window. */
  private bolt(t: Body): void {
    const mine = arms(t as unknown as Actor), key = mine.map((o) => o.def.id).join();
    if (key === this.bolted) return;
    this.bolted = key;
    for (const a of this.arms) a.dispose();
    this.arms = mine.slice(0, 4).map(({ def }, n) => {
      const arm = new PartModel(def.id, 'bolted', 'hero');
      this.first.cockpit.mounts[arm.atWindow(n)].add(arm.root);
      return arm;
    });
  }

  dispose(): void {
    this.first.dispose();
  }
}

/** Thrown out of a titan and not yet caught by the ground, a wall or a hook. */
const flying = (w: WorldView): boolean => !w.player.pilot.grounded && w.player.mode.k === 'foot' && w.player.gravity < PILOT.gravity;
/** Ticks since a titan last used its power. */
export const sincePower = (t: Body, tick: number): number => (Content.titans.has(t.def) ? Content.titans.get(t.def).power.cooldown * TICKS - (t.titan.powerReadyAt - tick) : Infinity);
/** 0 just used, 1 ready. */
const ready = (at: number, tick: number, cooldown: number): number => clamp01(1 - (at - tick) / (cooldown * TICKS));
