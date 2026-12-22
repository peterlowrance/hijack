// Reads the world and says what the HUD should show, as plain numbers and
// words. No DOM, so tests can play a fight and check what the player is told.
import { Content } from '../../game/core/registry';
import type { SimEvent } from '../../game/core/events';
import { stat } from '../../game/core/stats';
import { active, meterOf } from '../../game/core/triggers';
import { TICK_RATE, TUNING } from '../../game/core/tuning';
import type { Actor, PartSlot } from '../../game/core/types';
import { arms } from '../../game/core/use';
import { lerp, vec, type Vec } from '../../game/core/vec';
import type { World, WorldView } from '../../game/core/world';
import { PILOT } from '../../game/player/tuning';
import { codeOf } from '../../game/titan/spawn';
import type { IconName } from '../icons';
import { sideOf, toScreen, type Spot, type ViewMatrix } from './marks';
import { Teacher, type Lesson, type Moment } from './teach';

export interface Marker extends Spot {
  /** Who it belongs to, so a marker keeps its element while others come and go. */
  id: number;
  kind: 'attack' | 'steal' | 'blast';
  icon: IconName;
  /** 0 when the warning starts, 1 when it lands. */
  urgency: number;
}
export interface PartChip { id: string; name: string; slot: PartSlot; /** 1 = untouched. */ left: number; broken: boolean }

export interface HudData {
  place: 'foot' | 'titan' | 'dead';
  health: number; maxHealth: number;
  /** Times you can still get back up. */
  revives: number;
  gun: { id: string; name: string; ammo: number; mag: number; /** 0..1 while reloading, otherwise null. */ reload: number | null; charge: number } | null;
  spare: string | null;
  dashes: number; maxDashes: number;
  /** 'reach': aimed at something it would catch. */
  hook: 'ready' | 'reach' | 'out';
  chain: number;
  /** Extra damage from the chain, as a share. */
  bonus: number;
  titan: {
    hull: number; maxHull: number;
    /** The gun has overheated and has to cool down. */
    jammed: boolean;
    /** 0 = just used, 1 = ready. */
    stomp: number; power: number;
    arms: { name: string; ready: number }[];
    code: string; typed: number; pad: boolean; locked: boolean;
    /** Seconds until it blows, or null, and the share of that time left. */
    doom: number | null; doomLeft: number;
  } | null;
  boss: { name: string; health: number; /** Health shares where it changes how it fights. */ marks: number[]; parts: PartChip[]; goal: string | null } | null;
  /** Upgrades that are filling up, in the order you got them. */
  meters: { name: string; level: number }[];
  markers: Marker[];
  /** Where you are being hit from: angle clockwise from ahead, and how fresh, 1 to 0. */
  hurts: { angle: number; fresh: number }[];
  lesson: Lesson | null;
  /** Counters that go up when something happens, so a widget can react once. */
  beat: { hit: number; weak: number; kill: number; hurt: number; heal: number; steal: number; lost: number };
  /** The chain that just ended. */
  lostChain: number;
}

export interface Look {
  /** Radians, live from the mouse. */
  yaw: number; pitch: number;
  /** projection * inverse camera, and the window's width / height. */
  view: ViewMatrix; aspect: number;
  /** How far between the last two ticks this frame is, 0..1. */
  alpha: number;
  /** What the door in reach pays, or null. The session knows. */
  door: string | null;
  /** The fight is over and the doors stand open. */
  doorsOpen: boolean;
}

/** Turns "ready on tick N" into 0..1 without knowing how long the wait was meant to be. */
class Wait {
  private until = 0; private from = 0;
  left(readyAt: number, tick: number): number {
    if (readyAt !== this.until) { this.until = readyAt; this.from = tick; }
    return readyAt <= tick ? 0 : (readyAt - tick) / Math.max(1, readyAt - this.from);
  }
  ready(readyAt: number, tick: number): number { return 1 - this.left(readyAt, tick); }
}

/** Attacks worth a marker. Riflemen are not: there are forty of them. */
const LOUD: Record<string, IconName> = { rocket: 'rocket', sniper: 'sniper', drone: 'drone' };
const HURT_TICKS = 48, MARKERS = 12, METERS = 4, LOOK_EVERY = 6;

export class HudReader {
  readonly data: HudData = {
    place: 'foot', health: 0, maxHealth: 1, revives: 0, gun: null, spare: null, dashes: 0, maxDashes: 1, hook: 'ready',
    chain: 0, bonus: 0, titan: null, boss: null, meters: [], markers: [], hurts: [], lesson: null, lostChain: 0,
    beat: { hit: 0, weak: 0, kill: 0, hurt: 0, heal: 0, steal: 0, lost: 0 },
  };
  private readonly gun: HudData['gun'] = { id: '', name: '', ammo: 0, mag: 0, reload: null, charge: 0 };
  private readonly titan: HudData['titan'] = {
    hull: 0, maxHull: 1, jammed: false, stomp: 1, power: 1, arms: [],
    code: '', typed: 0, pad: false, locked: false, doom: null, doomLeft: 0,
  };
  private waits: Record<string, Wait> = {};
  private warnings = new Map<number, { from: number; until: number }>();
  private hits: { at: Vec; tick: number }[] = [];
  private readonly spots: Marker[] = Array.from({ length: MARKERS }, () => ({ id: 0, kind: 'attack', icon: 'warn', urgency: 0, x: 0, y: 0, edge: false, angle: 0 }));
  private readonly moment: Moment = {
    place: 'foot', settled: 0, fighting: false, holding: null, bucked: false, titanAhead: false, stunned: false, soldiersAhead: false, soldiersUnderfoot: false,
    attacked: false, wall: false, healthLow: false, ammoLow: false, twoGuns: false, hullLow: false, doomed: false, typing: false, powerReady: false, arms: null,
    parts: false, partInReach: null, doorInReach: null, doorsOpen: false,
  };
  private looked = -LOOK_EVERY; private seat = 0; private settledAt = 0;
  /** What was in hand and when the power was due last frame, to notice a swap, a reload and a use. */
  private hand = 0; private reloading = false; private powerAt = 0;
  private world: WorldView | null = null;

  constructor(readonly teacher = new Teacher()) {}

  /** Every event of the ticks since the last frame, in order. */
  hear(view: WorldView, events: readonly SimEvent[]): void {
    if (view !== this.world) this.enterRoom(view);
    const { player, tick } = view, { beat } = this.data, me = player.pilot.id, body = player.holder.body.id, t = this.teacher;
    for (const ev of events) {
      if (ev.t === 'hit') {
        if (ev.target === me || ev.target === body) {
          beat.hurt++;
          const by = view.actors.find((a) => a.id === ev.by);
          // Damage over time has no direction, and your own blast needs none.
          if (!ev.dot && by && by.id !== me && by.id !== body) this.hurtFrom(by.pos, tick);
        } else if (ev.by === me || ev.by === body) {
          if (ev.weak) beat.weak++; else if (!ev.dot) beat.hit++;
        }
      } else if (ev.t === 'died') {
        if (ev.target !== me && ev.target !== body && (ev.by === me || ev.by === body)) {
          beat.kill++;
          t.learned('shoot');
          const p = player.pilot.pos;
          if (body === me && Math.hypot(ev.at.x - p.x, ev.at.z - p.z) < TUNING.closeKillRange) t.learned('closekill');
        }
        this.warnings.delete(ev.target);
      } else if (ev.t === 'heal') { if (ev.by === me || ev.by === body) beat.heal++; }
      else if (ev.t === 'warn') { if (this.loud(view, ev.who)) this.warnings.set(ev.who, { from: tick, until: tick + ev.seconds * TICK_RATE }); }
      else if (ev.t === 'stolen') { beat.steal++; t.learned('rip'); }
      else if (ev.t === 'chainLost') { beat.lost++; this.data.lostChain = ev.count; }
      else if (ev.t === 'code') { if (ev.result === 'done') { t.learned('code'); t.learned('type'); } }
      else if (ev.t === 'grapple') { if (ev.target !== null) { t.learned('grapple'); if (this.moment.stunned) t.learned('stunned'); } }
      else if (ev.t === 'stomp') { if (ev.who === body) t.learned('stomp'); }
      else if (ev.t === 'partRipped') t.learned('wreck');
      else if (ev.t === 'fired') { if (ev.by === body && body !== me) t.learned(ev.weapon === view.player.holder.body.def ? 'drive' : 'arms'); }
      else if (ev.t === 'move' && (ev.who === me || ev.who === body)) {
        if (ev.what === 'dash') t.learned('dash');
        else if (ev.what === 'double') t.learned('jump');
        else if (ev.what === 'wallrun') t.learned('wallrun');
        else if (ev.what === 'slide') t.learned('slide');
      } else if (ev.t === 'footstep') { if (ev.who === me && this.moment.settled > 3) t.learned('move'); }
      else if (ev.t === 'mode') {
        if (ev.from === 'climbout' && ev.to === 'foot') t.learned('climbout');
      }
    }
  }

  private loud(w: WorldView, id: number): boolean {
    const a = w.actors.find((x) => x.id === id);
    return !!a && (a.kind === 'titan' || a.kind === 'boss' || a.def in LOUD);
  }
  private hurtFrom(at: Vec, tick: number): void {
    // Several shots from one place are one mark, refreshed.
    const same = this.hits.find((h) => Math.hypot(h.at.x - at.x, h.at.z - at.z) < 6);
    if (same) { same.at = at; same.tick = tick; } else {
      if (this.hits.length >= 6) this.hits.shift();
      this.hits.push({ at: { x: at.x, y: at.y, z: at.z }, tick });
    }
  }

  /** Call once per drawn frame. The same object comes back every time. */
  read(view: WorldView, look: Look): HudData {
    // Nothing here writes to the world; the simulation's own helpers just take the unguarded type.
    const w = view as unknown as World, { player: p } = w, { pilot, holder } = p, d = this.data, { tick } = w;
    if (view !== this.world) this.enterRoom(view);
    const inTitan = holder.body !== pilot, body = holder.body;
    d.place = pilot.alive ? inTitan ? 'titan' : 'foot' : 'dead';
    d.health = Math.max(0, Math.ceil(pilot.hp)); d.maxHealth = pilot.maxHp; d.revives = p.revives;
    d.chain = holder.chain; d.bonus = holder.chain * TUNING.chainBonus;
    d.maxDashes = Math.round(stat(holder, 'dash.charges', 1)); d.dashes = Math.max(0, d.maxDashes - p.dashes);

    const held = p.guns[p.hand];
    if (held) {
      const g = this.gun, def = Content.weapons.get(held.id);
      g.id = held.id; g.name = def.name; g.ammo = held.ammo; g.mag = def.mag ?? 0; g.charge = held.charge;
      g.reload = held.reloadUntil > tick ? this.wait(`reload${held.id}`).ready(held.reloadUntil, tick) : null;
      if (g.reload !== null && !this.reloading && held.ammo > 0) this.teacher.learned('reload');
      this.reloading = g.reload !== null;
      if (this.hand !== p.hand) { this.hand = p.hand; this.teacher.learned('swap'); }
      d.gun = g;
    } else d.gun = null;
    d.spare = p.guns.length > 1 ? Content.weapons.get(p.guns[p.hand ? 0 : 1].id).name : null;
    d.titan = inTitan && body.titan ? this.readTitan(w, body) : null;
    let meters = 0;
    for (const up of active(holder)) {
      if (!up.def.meter || meters >= METERS) continue;
      const m = (d.meters[meters++] ??= { name: '', level: 0 });
      m.name = up.def.name; m.level = meterOf(w, holder, up);
    }
    d.meters.length = meters;

    if (tick - this.looked >= LOOK_EVERY || tick < this.looked) { this.looked = tick; this.lookAround(w, look, d); }
    d.hook = p.hookReadyAt > tick ? 'out' : this.moment.titanAhead ? 'reach' : 'ready';
    this.readBoss(w, d);
    this.place(w, look, d);
    d.lesson = pilot.alive ? this.teacher.pick(this.moment, tick / TICK_RATE) : null;
    return d;
  }

  private enterRoom(view: WorldView): void {
    this.world = view;
    this.waits = {};
    this.warnings.clear();
    this.hits = [];
    this.looked = -LOOK_EVERY; this.seat = 0; this.settledAt = view.tick;
    this.hand = view.player.hand; this.reloading = false; this.powerAt = 0;
    this.data.boss = null;
    this.teacher.enter();
  }
  private wait(name: string): Wait { return (this.waits[name] ??= new Wait()); }

  private readTitan(w: World, body: Actor): HudData['titan'] {
    const { tick, player: { mode } } = w, rig = body.titan, t = this.titan, k = body.id;
    const code = mode.k === 'titan' ? mode.code : null;
    t.code = codeOf(body);
    t.hull = Math.max(0, body.hp); t.maxHull = body.maxHp;
    t.jammed = rig.weapon.reloadUntil > tick;
    t.stomp = this.wait(`stomp${k}`).ready(rig.stompReadyAt, tick);
    if (rig.powerReadyAt > tick && rig.powerReadyAt !== this.powerAt) { this.powerAt = rig.powerReadyAt; if (tick - this.settledAt > 60) this.teacher.learned('power'); }
    t.power = this.wait(`power${k}`).ready(rig.powerReadyAt, tick);
    t.pad = !!code?.open; t.typed = code?.typed ?? 0; t.locked = !!code && code.lockedUntil > tick;
    if (mode.k === 'ult') t.typed = t.code.length;
    t.doom = body.doomAt === null ? null : Math.max(0, body.doomAt - tick) / TICK_RATE;
    t.doomLeft = body.doomAt === null ? 0 : this.wait(`doom${k}`).left(body.doomAt, tick);
    const list = arms(body);
    t.arms.length = list.length;
    for (let i = 0; i < list.length; i++) {
      const s = rig.arms[i], a = (t.arms[i] ??= { name: '', ready: 1 });
      a.name = list[i].def.name;
      a.ready = s ? this.wait(`arm${k}.${i}`).ready(Math.max(s.readyAt, s.reloadUntil), tick) : 1;
    }
    return t;
  }

  private readBoss(w: World, d: HudData): void {
    const boss = w.actors.find((a) => a.boss && a.alive);
    if (!boss) { d.boss = null; return; }
    const def = Content.bosses.get(boss.def), rig = boss.boss;
    const b = (d.boss ??= { name: def.name, health: 1, marks: def.phases.map((p) => p.below).filter((x) => x < 1), parts: [], goal: null });
    b.health = Math.max(0, boss.hp / boss.maxHp);
    b.parts.length = rig.parts.length;
    rig.parts.forEach((part, i) => {
      const chip = (b.parts[i] ??= { id: '', name: '', slot: part.slot, left: 1, broken: false }), weak = rig.weak.find((x) => x.part === part.id);
      chip.id = part.id; chip.name = part.up.def.name; chip.slot = part.slot;
      chip.left = weak ? Math.max(0, weak.hp / weak.maxHp) : 1;
      chip.broken = !!weak && weak.brokenUntil > w.tick;
    });
    const still = (kind: 'leg' | 'battery'): number => rig.weak.filter((x) => x.kind === kind && x.brokenUntil <= w.tick).length;
    const legs = still('leg'), batteries = still('battery'), stage = rig.fortress?.stage;
    b.goal = !rig.fortress ? null
      : stage === 'heart' ? 'Its heart is open. Destroy it!'
      : stage === 'down' ? `It is down! Climb on and break the glowing batteries: ${batteries} left`
      : stage === 'march' && legs ? `Break its glowing legs to bring it down: ${legs} left` : null;
  }

  /** The slower questions, ten times a second: what is ahead, underfoot, dangerous. */
  private lookAround(w: World, look: Look, d: HudData): void {
    const { player: p, tick } = w, { pilot, mode, holder } = p, m = this.moment, body = holder.body;
    if (this.seat !== body.id) { this.seat = body.id; this.settledAt = tick; }
    const flat = Math.cos(look.pitch), fx = -Math.sin(look.yaw) * flat, fy = Math.sin(look.pitch), fz = -Math.cos(look.yaw) * flat;
    const reach = PILOT.hookRange * stat(holder, 'grapple.range'), ex = pilot.pos.x, ey = pilot.pos.y + pilot.eye, ez = pilot.pos.z;
    m.fighting = m.titanAhead = m.stunned = m.soldiersAhead = m.soldiersUnderfoot = false;
    for (const a of w.actors) {
      if (!a.alive || a.seat || a.team === 'player') continue;
      m.fighting = true;
      if (a.size === 'infantry') {
        const dx = a.pos.x - body.pos.x, dy = a.pos.y - body.pos.y, dz = a.pos.z - body.pos.z, l = Math.hypot(dx, dy, dz) || 1;
        if (l < 7) m.soldiersUnderfoot = true;
        if (l < 40 && (dx * fx + dy * fy + dz * fz) / l > 0.96) m.soldiersAhead = true;
      } else if (a.kind === 'titan') {
        // Aiming anywhere at the body counts: the middle, give or take its size.
        const dx = a.pos.x - ex, dy = a.pos.y + a.height * 0.6 - ey, dz = a.pos.z - ez, l = Math.hypot(dx, dy, dz) || 1;
        const off = Math.acos(Math.min(1, Math.max(-1, (dx * fx + dy * fy + dz * fz) / l)));
        if (body === pilot && l - a.radius <= reach && off < Math.atan((a.height * 0.45) / l) + PILOT.hookCone) {
          m.titanAhead = true;
          m.stunned = a.kneelUntil > tick;
        }
      }
    }
    m.place = !pilot.alive || mode.k === 'boarding' || mode.k === 'ult' || mode.k === 'hooked' ? 'busy'
      : mode.k === 'latched' ? 'latched' : mode.k === 'ripPart' ? 'wreck' : body !== pilot ? 'titan' : pilot.grounded ? 'foot' : 'air';
    if (m.place !== 'foot' && m.place !== 'air' && m.place !== 'wreck') m.titanAhead = false;
    m.settled = (tick - this.settledAt) / TICK_RATE;
    m.holding = mode.k === 'latched' || mode.k === 'ripPart' ? mode.rip / Math.max(1, mode.need)
      : mode.k === 'climbout' ? Math.min(1, (tick - mode.since) / (PILOT.climbOut * TICK_RATE)) : null;
    m.bucked = mode.k === 'latched' && p.buckUntil > tick;
    m.attacked = false;
    for (const x of this.warnings.values()) if (x.until > tick) m.attacked = true;
    m.wall = !!pilot.wall && !pilot.grounded;
    m.healthLow = d.health < d.maxHealth * 0.45;
    m.ammoLow = !!d.gun && d.gun.mag > 0 && d.gun.ammo <= d.gun.mag * 0.25 && d.gun.reload === null;
    m.twoGuns = p.guns.length > 1;
    const t = d.titan;
    m.hullLow = !!t && t.hull < t.maxHull * 0.35;
    m.doomed = !!t && t.doom !== null; m.typing = !!t?.pad; m.powerReady = !!t && t.power >= 1;
    m.arms = t?.arms.length ? t.arms[0].name : null;
    const wreck = w.actors.find((a) => a.boss?.wreck?.length)?.boss.wreck;
    m.parts = !!wreck; m.partInReach = null;
    if (wreck && mode.k !== 'titan') for (const x of wreck) {
      if (Math.hypot(x.at.x - ex, x.at.y - ey, x.at.z - ez) <= PILOT.partReach + 1) { m.partInReach = Content.upgrades.get(x.part).name; break; }
    }
    m.doorInReach = look.door; m.doorsOpen = look.doorsOpen;
  }

  /** Markers and hurt marks move with the camera, so these are worked out every frame. */
  private place(w: World, look: Look, d: HudData): void {
    const { tick } = w, { body } = w.player.holder, from = body.pos;
    let n = 0;
    const add = (a: Actor, kind: Marker['kind'], icon: IconName, urgency: number): void => {
      if (n >= MARKERS || a === body) return;
      const s = this.spots[n++], at = lerp(a.prev, a.pos, look.alpha);
      at.y += a.size === 'infantry' ? a.height + 0.5 : a.height * 0.75;
      s.id = a.id; s.kind = kind; s.icon = icon; s.urgency = urgency;
      toScreen(look.view, at, look.aspect, s);
    };
    for (const a of w.actors) {
      if (!a.alive || a.team === 'player') continue;
      const warn = this.warnings.get(a.id);
      if (warn && warn.until > tick) add(a, 'attack', LOUD[a.def] ?? 'warn', 1 - (warn.until - tick) / Math.max(1, warn.until - warn.from));
      else if (warn) this.warnings.delete(a.id);
      if (a.kind === 'titan' && a.doomAt !== null) add(a, 'blast', 'blast', 1);
      else if (a.kind === 'titan' && a.kneelUntil > tick) add(a, 'steal', 'hatch', 0);
    }
    d.markers = n === d.markers.length ? d.markers : this.spots.slice(0, n);

    let kept = 0;
    for (const h of this.hits) if (tick - h.tick < HURT_TICKS) this.hits[kept++] = h;
    this.hits.length = kept;
    d.hurts.length = kept;
    for (let i = 0; i < kept; i++) {
      const u = (d.hurts[i] ??= { angle: 0, fresh: 0 });
      u.angle = sideOf(from, look.yaw, this.hits[i].at);
      u.fresh = 1 - (tick - this.hits[i].tick) / HURT_TICKS;
    }
  }
}

/** The things to tear off a dead boss, for the labels floating over them. */
export function wreckLabels(view: WorldView): { id: string; at: Vec }[] {
  const wreck = view.actors.find((a) => a.boss?.wreck?.length)?.boss.wreck;
  return wreck ? wreck.map((x) => ({ id: x.part, at: vec(x.at.x, x.at.y, x.at.z) })) : [];
}
