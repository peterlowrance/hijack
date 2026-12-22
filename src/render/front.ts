import * as THREE from 'three';
import { arms } from '../game/core/use';
import type { SimEvent } from '../game/core/events';
import { Content } from '../game/core/registry';
import { stat } from '../game/core/stats';
import type { Actor, Holder } from '../game/core/types';
import { TITANS } from '../game/core/vocab';
import type { WorldView } from '../game/core/world';
import { PILOT } from '../game/player/tuning';
import { codeOf } from '../game/titan';
import { FirstPerson, GUN_IDS, type CockpitId, type CockpitInput, type GunId, type HandsInput } from './firstperson';
import { ELEMENT_COLORS } from './ink';
import { PartModel } from './models';
import { between, clamp01, inside, playerBody, shotReach, type Body, type Frame } from './part';

const TICKS = 60;
/** Upward speeds, m/s, at which the launch of an eject turns into floating, and floating into falling. */
const FLOATS = 9, FALLS = -7;

/** What the player sees of themselves: gloves and gun on foot, the cockpit in a titan. */
export class FrontView {
  readonly first = new FirstPerson();
  /** Towards the sun, set by the scenery. */
  readonly sun = new THREE.Vector3(0.5, 0.7, 0.4);
  private readonly hook = new THREE.Vector3();
  private readonly hands: HandsInput = { gun: null, move: 'stand', speed: 0, yaw: 0, pitch: 0, reload: null, charge: 0, grapple: null, hook: null, rip: null };
  private readonly cockpit: CockpitInput = { titan: 'minigun', yaw: 0, pitch: 0, hull: 1, heat: 0, dash: 1, power: 1, moveX: 0, moveY: 0, doomed: false, code: '', typed: -1, wrong: false };
  private readonly show = { hands: { hands: this.hands }, cockpit: { cockpit: this.cockpit } };
  private bolted = '';
  private arms: PartModel[] = [];
  /** The boss part in both hands while it is being torn off. */
  private torn: PartModel | null = null;
  private accent: string | null = null;

  event(ev: SimEvent, w: WorldView): void {
    const me = playerBody(w), seated = w.player.pilot.seat !== null, { hands, cockpit } = this.first;
    switch (ev.t) {
      case 'fired':
        if (ev.by !== me.id) break;
        if (seated && ev.weapon !== me.def) { this.arms.find((a) => a.id === ev.weapon)?.fire(shotReach(w, ev.at, ev.aim, ev.by)); cockpit.knock(0.5); }
        else if (seated) cockpit.fire();
        else hands.fire();
        break;
      case 'hit':
        if (ev.target === me.id && seated && !ev.dot) cockpit.knock(Math.min(1.4, 0.2 + ev.amount / 90), ev.amount % 2 > 1 ? 1 : -1);
        break;
      case 'stomp': if (ev.who === me.id) cockpit.drop(2); break;
      case 'mode': if (ev.to === 'latched') hands.land(1); break;
      case 'move': if (ev.who === me.id && ev.what === 'land') { if (seated) cockpit.drop(1.4); else hands.land(clamp01(Math.abs(ev.speed) / 20)); } break;
    }
  }

  /** A foot of the player's own titan has landed. */
  footfall(strength: number): void {
    this.first.cockpit.knock(0.3 * strength);
  }

  sync(f: Frame, look: { yaw: number; pitch: number }): void {
    const { w } = f, seat = inside(w) ? (w.player.pilot.seat as Body) : null;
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
      : player.sliding > 0 ? 'slide' : flying(w) ? (pilot.vel.y > FLOATS ? 'launch' : pilot.vel.y > FALLS ? 'apex' : 'dive')
      : !pilot.grounded && pilot.airTicks > 4 ? 'air' : ahead > 7 ? 'sprint' : 'stand';
    // The gun stays up for a while after a shot, however fast you run.
    if (i.move === 'sprint' && gun && (gun.charge > 0 || gun.readyAt > w.tick - 60 || gun.reloadUntil)) i.move = 'stand';
    i.reload = null;
    if (gun?.reloadUntil > w.tick) {
      const all = Math.max(1, (def.reload ?? 1) * stat(player.holder as unknown as Holder, 'gun.reload') * TICKS);
      i.reload = clamp01(1 - (gun.reloadUntil - now) / all);
    }
    i.charge = gun?.charge ?? 0;
    i.rip = mode.k === 'latched' || mode.k === 'ripPart' ? clamp01(mode.rip / Math.max(1, mode.need)) : null;
    if (mode.k === 'latched' && mode.rip === 0) i.rip = null;
    if (mode.k === 'boarding') i.rip = 1;
    if (mode.k === 'hooked') {
      i.grapple = clamp01((now - mode.since) / PILOT.hookTravel);
      const to = mode.to;
      if ('alive' in to) { between(to as Body, alpha, this.hook); this.hook.y += (to as Body).eye * 0.9; } else this.hook.set(to.x, to.y, to.z);
      i.hook = f.camera.worldToLocal(this.hook);
    } else { i.grapple = null; i.hook = null; }

    const colour = this.gunElement(w);
    if (colour !== this.accent) {
      this.accent = colour;
      this.first.hands.setAccent(colour ? ELEMENT_COLORS[colour as keyof typeof ELEMENT_COLORS] : null);
    }
  }

  /** Tearing a part off a wreck: the hands hold that very part. */
  private tear(w: WorldView, dt: number): void {
    const { mode } = w.player, part = mode.k === 'ripPart' ? mode.part : null;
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

  /** The element of the newest gun upgrade lights up the gun. */
  private gunElement(w: WorldView): string | null {
    const { owned } = w.player.holder;
    for (let i = owned.length - 1; i >= 0; i--) if (owned[i].def.action === 'gun') return owned[i].def.elements[0] ?? null;
    return null;
  }

  private sit(t: Body, w: WorldView, look: { yaw: number; pitch: number }): void {
    const i = this.cockpit, { mode } = w.player, def = Content.titans.has(t.def) ? Content.titans.get(t.def) : null, rig = t.titan;
    i.titan = (TITANS as readonly string[]).includes(t.def) ? (t.def as CockpitId) : 'minigun';
    i.yaw = look.yaw; i.pitch = look.pitch;
    i.hull = clamp01(t.hp / t.maxHp);
    i.heat = rig.weapon.reloadUntil > w.tick ? 1 : clamp01(rig.weapon.heat);
    i.dash = ready(rig.dashReadyAt, w.tick, def?.dashCooldown ?? 2.5);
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
/** 0 just used, 1 ready. */
const ready = (at: number, tick: number, cooldown: number): number => clamp01(1 - (at - tick) / (cooldown * TICKS));
