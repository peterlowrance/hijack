// Reads the world and says what the HUD should show, as plain numbers and
// words. No DOM, so tests can play a fight and check what the player is told.
import { Content } from '../../game/core/registry';
import type { SimEvent } from '../../game/core/events';
import { stat } from '../../game/core/stats';
import { active, meterOf } from '../../game/core/triggers';
import { CAPS, TICK_RATE, TUNING } from '../../game/core/tuning';
import type { TitanId } from '../../game/core/vocab';
import type { Actor, PartSlot } from '../../game/core/types';
import { arms } from '../../game/core/use';
import { dist, lerp, vec, type Vec } from '../../game/core/vec';
import { eyeOf, type World, type WorldView } from '../../game/core/world';
import { findHook, isBody } from '../../game/player/hook';
import { dazed, findMelee } from '../../game/player/melee';
import { canSteal, inReach } from '../../game/player/steal';
import { PILOT } from '../../game/player/tuning';
import { codeOf, isElite } from '../../game/titan/spawn';
import type { IconName } from '../icons';
import { POWER } from '../look';
import { GoalReader, type RoomGoal } from './goal';
import { GLASS, halfWidth, Labels, OPEN, overhead, sideOf, toScreen, UNDER_BOSS, UNDER_ORDER, type Spot, type ViewMatrix } from './marks';
import { readEntrance, type Entrance } from './entrance';
import { Teacher, type Lesson, type Moment, type ThreatId } from './teach';

export interface Marker extends Spot {
  /** Who it belongs to, so a marker keeps its element while others come and go. */
  id: number;
  kind: 'attack' | 'steal' | 'blast' | 'find';
  icon: IconName;
  /** 0 when the warning starts, 1 when it lands. */
  urgency: number;
  /** Who is attacking, for a titan or a boss you cannot see. Empty when there is no room for it. */
  name: string;
}
/** What floats over an enemy titan. */
export interface TitanTag {
  id: number; x: number; y: number;
  name: string;
  /** The one you are looking at: it gets the bars, the others only their name. */
  faced: boolean;
  /** Its plate hangs over the windscreen instead of over its head. */
  roof: boolean;
  hull: number;
  /** How close it is to kneeling. */
  stun: number;
  /** On its knee: share of that time left. */
  kneel: number | null;
  /** Seconds until it explodes, or null. */
  doom: number | null;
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
  /** Somebody staggering is close enough to finish. */
  glory: boolean;
  /** A stunned titan is close enough to climb with one press. */
  steal: boolean;
  chain: number;
  /** Extra damage from the chain, as a share. */
  bonus: number;
  titan: {
    hull: number; maxHull: number;
    /** The gun has overheated and has to cool down. */
    jammed: boolean;
    /** 0 = just used, 1 = ready. */
    stomp: number; power: number;
    /** What its power does, in two or three words. */
    does: string;
    arms: { name: string; ready: number }[];
    code: string; typed: number; pad: boolean; locked: boolean;
    /** Seconds until it blows, or null, and the share of that time left. */
    doom: number | null; doomLeft: number;
  } | null;
  boss: { name: string; health: number; /** Health shares where it changes how it fights. */ marks: number[]; parts: PartChip[]; goal: string | null } | null;
  /** A boss coming in. While it does, `boss` is null. */
  entrance: Entrance | null;
  /** The window's width / height. */
  aspect: number;
  /** Upgrades that are filling up, in the order you got them. */
  meters: { name: string; level: number }[];
  markers: Marker[];
  titans: TitanTag[];
  /** Nobody has shown this player how to steal a titan yet: say what the game is about. */
  goal: boolean;
  /** What ends this room, while that is a fight. */
  room: RoomGoal | null;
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
  /** The only way out is a biome gate, and a titan fits through it. */
  gate: boolean;
}

/** Turns "ready on tick N" into 0..1 without knowing how long the wait was meant to be. */
class Wait {
  private until = 0; private from = 0;
  left(readyAt: number, tick: number): number {
    if (readyAt === Infinity) return 1;
    if (readyAt !== this.until) { this.until = readyAt; this.from = tick; }
    return readyAt <= tick ? 0 : (readyAt - tick) / Math.max(1, readyAt - this.from);
  }
  ready(readyAt: number, tick: number): number { return 1 - this.left(readyAt, tick); }
}

/** Attacks worth a marker. Riflemen are not: there are forty of them. */
const LOUD: Record<string, IconName> = { rocket: 'rocket', sniper: 'sniper', drone: 'drone', engineer: 'wrench' };
const HURT_TICKS = 48, MARKERS = 12, METERS = 4, LOOK_EVERY = 6;
/** Metres at which a titan still gets its name, and ticks its bars stay up after you look away. */
const NAMED = 90, STICKY = 75;
/** Ticks for which something that hit you, stopped your shots or ended your chain is worth a word. */
const FRESH = 75, LANDED = 150;
/** Ticks a face on the cockpit's screen has to stay for the player to look down at it, and metres at which climbers are as good as there. */
const SEEN = 150, SWARM = 13;

const the = (name: string): string => (name.startsWith('The ') ? name : `The ${name}`);
const nameOf = (a: Pick<Actor, 'def'> & { titan?: unknown; boss?: unknown }): string => (a.boss ? Content.bosses.get(a.def).name : a.titan ? Content.titans.get(a.def).name : '');
/** What it is called when one of these hits you: on foot, and in a titan. */
const HURTS: Record<string, [foot: ThreatId, titan: ThreatId | null]> = { grunt: ['guns', null], shield: ['shield', null], climber: ['bite', 'clung'], rocket: ['guns', 'rockets'], sniper: ['sniper', null] };

export class HudReader {
  readonly data: HudData = {
    place: 'foot', health: 0, maxHealth: 1, revives: 0, gun: null, spare: null, dashes: 0, maxDashes: 1, hook: 'ready', glory: false, steal: false,
    chain: 0, bonus: 0, titan: null, boss: null, entrance: null, aspect: 1, meters: [], markers: [], titans: [], goal: false, room: null, hurts: [], lesson: null, lostChain: 0,
    beat: { hit: 0, weak: 0, kill: 0, hurt: 0, heal: 0, steal: 0, lost: 0 },
  };
  private readonly gun: HudData['gun'] = { id: '', name: '', ammo: 0, mag: 0, reload: null, charge: 0 };
  private readonly titan: HudData['titan'] = {
    hull: 0, maxHull: 1, jammed: false, stomp: 1, power: 1, does: '', arms: [],
    code: '', typed: 0, pad: false, locked: false, doom: null, doomLeft: 0,
  };
  private waits: Record<string, Wait> = {};
  private warnings = new Map<number, { from: number; until: number; radius: number }>();
  private hits: { at: Vec; tick: number }[] = [];
  private readonly spots: Marker[] = Array.from({ length: MARKERS }, () => ({ id: 0, kind: 'attack', icon: 'warn', urgency: 0, name: '', x: 0, y: 0, edge: false, angle: 0 }));
  private readonly tags: TitanTag[] = Array.from({ length: CAPS.titan }, () => ({ id: 0, x: 0, y: 0, name: '', faced: false, roof: false, hull: 1, stun: 0, kneel: null, doom: null }));
  private readonly moment: Moment = {
    place: 'foot', settled: 0, fighting: false, opening: null, holding: null, shrugged: false, stunnedAbout: false, rival: false, dazed: false, steal: false, threats: {}, titan: false, stunned: false, titanAhead: false, titanAbout: false, blocked: false,
    soldiers: false, soldiersAhead: false, soldiersUnderfoot: false, wall: false, healthLow: false, ammoLow: false, twoGuns: false, chain: 0, landed: false,
    hullLow: false, doomed: false, typing: false, powerReady: false, power: '', arms: null, crew: false, boss: false,
    parts: false, partInReach: null, doorInReach: null, doorsOpen: false, gate: false,
  };
  private readonly labels = new Labels();
  private readonly goals = new GoalReader();
  private looked = -LOOK_EVERY; private seat = 0; private settledAt = 0;
  /** What was in hand and when the power was due last frame, to notice a swap, a reload and a use. */
  private hand = 0; private reloading = false; private powerAt = 0;
  /** The last tick each kind of enemy hurt the player, and its name. */
  private hurtBy = new Map<ThreatId, { tick: number; who: number; name: string }>();
  private blockedAt = -FRESH; private landedAt = -LANDED; private shruggedAt = -LANDED;
  /** The titan being looked at, since when it was last in view, and every titan nothing is in the way of. */
  private faced = 0; private facedAt = -STICKY; private inView = new Set<number>();
  /** The crew is talking until this moment, in seconds of real time. */
  private crewUntil = 0;
  private world: WorldView | null = null;

  constructor(readonly teacher = new Teacher()) {}

  /** A face comes on the cockpit's screen for this many seconds, or goes with 0. */
  crew(seconds: number): void { this.crewUntil = this.world ? this.world.tick + seconds * TICK_RATE : 0; }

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
          if (ev.source === 'acid') this.hurtBy.set('acid', { tick, who: 0, name: '' });
          else if (by && !ev.dot) {
            const what = by.titan ? (body === me ? 'heavy' : null) : HURTS[by.def]?.[body === me ? 0 : 1];
            if (what) this.hurtBy.set(what, { tick, who: by.id, name: nameOf(by) });
          }
        } else if (ev.by === me || ev.by === body) {
          if (ev.weak) beat.weak++; else if (!ev.dot) beat.hit++;
          if (ev.weak && body === me && view.actors.some((a) => a.id === ev.target && a.kind === 'titan')) t.learned('weakspot');
        }
      } else if (ev.t === 'died') {
        if (ev.target !== me && ev.target !== body && (ev.by === me || ev.by === body)) {
          beat.kill++;
          t.learned('shoot');
        }
        this.warnings.delete(ev.target);
      } else if (ev.t === 'shrugged') this.shruggedAt = tick;
      else if (ev.t === 'dazed') this.warnings.delete(ev.who);   // whatever they were about to do is off
      else if (ev.t === 'heal') { if (ev.source === 'glory') t.learned('glory'); if (ev.by === me || ev.by === body) beat.heal++; }
      else if (ev.t === 'warn') { if (this.loud(view, ev.who)) this.warnings.set(ev.who, { from: tick, until: tick + ev.seconds * TICK_RATE, radius: ev.radius }); }
      else if (ev.t === 'stolen') { beat.steal++; t.learned('rip'); if (ev.chain > 1) t.learned('stayup'); }
      else if (ev.t === 'chainLost') { beat.lost++; this.data.lostChain = ev.count; this.landedAt = tick; }
      else if (ev.t === 'kneel') { if (body === me) t.learned('soften'); }
      else if (ev.t === 'blocked') { if (!ev.deflected && view.actors.some((a) => a.id === ev.who && a.team !== player.pilot.team)) this.blockedAt = tick; }
      else if (ev.t === 'code') { if (ev.result === 'done') { t.learned('code'); t.learned('type'); } }
      else if (ev.t === 'grapple') { t.learned('hook'); if (this.moment.stunned && ev.target !== null) t.learned('stunned'); }
      else if (ev.t === 'stomp') { if (ev.who === body) t.learned('stomp'); }
      else if (ev.t === 'partRipped') t.learned('wreck');
      else if (ev.t === 'fired') { if (ev.by === body && body !== me) { if (ev.weapon !== view.player.holder.body.def) t.learned('arms'); } }
      else if (ev.t === 'move' && (ev.who === me || ev.who === body)) {
        if (ev.what === 'double') t.learned('jump');
        else if (ev.what === 'wallrun') t.learned('wallrun');
        else if (ev.what === 'slide') t.learned('slide');
      } else if (ev.t === 'footstep') { if (ev.who === me && this.moment.settled > 1.5) t.learned('move'); }
      else if (ev.t === 'mode') {
        if (ev.from === 'climbout' && ev.to === 'foot') t.learned('climbout');
      }
    }
  }

  private loud(w: WorldView, id: number): boolean {
    const a = w.actors.find((x) => x.id === id);
    // An engineer's pistol is nothing; the beam is.
    return !!a && (a.kind === 'titan' || a.kind === 'boss' || (a.def in LOUD && (a.def !== 'engineer' || a.troop?.state === 'hook')));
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
      if (g.reload !== null && !this.reloading) this.teacher.learned('reload');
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
    d.entrance = readEntrance(w, look); d.aspect = look.aspect;
    d.goal = !d.entrance && !this.teacher.done.rip && !d.boss && !look.doorsOpen && (this.moment.fighting || !!w.fight?.opening) && (this.moment.place === 'foot' || this.moment.place === 'air');
    d.room = look.doorsOpen || d.entrance ? null : this.goals.read(w);
    this.place(w, look, d);
    d.lesson = pilot.alive && !d.entrance ? this.teacher.pick(this.moment, tick / TICK_RATE) : null;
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
    this.hurtBy.clear(); this.inView.clear();
    this.blockedAt = -FRESH; this.landedAt = -LANDED; this.shruggedAt = -LANDED; this.faced = 0; this.facedAt = -STICKY; this.crewUntil = 0;
    this.teacher.enter();
  }
  private wait(name: string): Wait { return (this.waits[name] ??= new Wait()); }

  private readTitan(w: World, body: Actor): HudData['titan'] {
    const { tick, player: { mode } } = w, rig = body.titan, t = this.titan, k = body.id;
    const code = mode.k === 'titan' ? mode.code : null;
    t.code = codeOf(body); t.does = POWER[body.def as TitanId];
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
    if (!boss || boss.boss.arrival) { d.boss = null; return; }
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
    const { player: p, tick } = w, { pilot, mode, holder } = p, m = this.moment, body = holder.body, onFoot = body === pilot;
    if (this.seat !== body.id) { this.seat = body.id; this.settledAt = tick; }
    m.place = !pilot.alive || mode.k === 'boarding' || mode.k === 'ult' || mode.k === 'hooked' || p.glory ? 'busy'
      : mode.k === 'latched' ? 'latched' : mode.k === 'ripPart' ? 'wreck' : !onFoot ? 'titan' : pilot.grounded ? 'foot' : 'air';
    const flat = Math.cos(look.pitch), fx = -Math.sin(look.yaw) * flat, fy = Math.sin(look.pitch), fz = -Math.cos(look.yaw) * flat;
    const eye = eyeOf(body), free = onFoot && (m.place === 'foot' || m.place === 'air');
    m.fighting = m.stunned = m.titan = m.titanAbout = m.stunnedAbout = m.rival = m.dazed = m.boss = m.soldiers = m.soldiersAhead = m.soldiersUnderfoot = false;
    this.inView.clear();
    let facing: Actor | null = null, nearest = Infinity;
    for (const a of w.actors) {
      if (!a.alive || a.seat || a.team === 'player') continue;
      m.fighting = true;
      // The Colossus has something else to be shot first, and says so itself.
      if (a.boss) m.boss = a.boss.parts.length > 0 && !a.boss.fortress;
      if (a.size === 'infantry') {
        m.soldiers = true;
        const dx = a.pos.x - body.pos.x, dy = a.pos.y - body.pos.y, dz = a.pos.z - body.pos.z, l = Math.hypot(dx, dy, dz) || 1;
        if (l < 7) m.soldiersUnderfoot = true;
        if (l < 40 && (dx * fx + dy * fy + dz * fz) / l > 0.96) m.soldiersAhead = true;
        if (l < PILOT.hookRange && dazed(w, a) && (dx * fx + dy * fy + dz * fz) / l > 0.8) m.dazed = true;
      } else if (a.kind === 'titan') {
        m.titanAbout = true;
        if (canSteal(w, a)) m.stunnedAbout = true;
        // Looking anywhere at the body counts: the middle, give or take its size.
        const chest = vec(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z), dx = chest.x - eye.x, dy = chest.y - eye.y, dz = chest.z - eye.z, l = Math.hypot(dx, dy, dz) || 1;
        if (l > NAMED || !(w.solids.clear(eye, chest) || w.solids.clear(eye, vec(a.pos.x, a.pos.y + a.height, a.pos.z)))) continue;
        this.inView.add(a.id);
        const off = Math.acos(Math.min(1, Math.max(-1, (dx * fx + dy * fy + dz * fz) / l))) - Math.atan((a.height * 0.5) / l);
        if (off < 0.12 && off < nearest) { nearest = off; facing = a; }
      }
    }
    if (facing) { this.faced = facing.id; this.facedAt = tick; }
    const caught = free ? findHook(w) : null, prey = caught && isBody(caught) && caught.kind === 'titan' ? caught : null;
    m.titanAhead = !!prey && canSteal(w, prey);
    if (mode.k === 'latched') m.stunned = mode.sure || canSteal(w, mode.titan);
    if (free && (prey || facing)) { m.stunned = canSteal(w, prey ?? facing); m.titan = !m.stunned; }
    m.rival = m.place === 'titan' && !!facing && !canSteal(w, facing);
    const fist = free || (mode.k === 'hooked' && !p.glory) ? findMelee(w) : null;
    d.glory = !!fist && dazed(w, fist);
    const hold = free && m.stunnedAbout ? inReach(w) : null;
    d.steal = m.steal = !!hold && 'titan' in hold && canSteal(w, hold.titan);

    m.settled = (tick - this.settledAt) / TICK_RATE;
    m.opening = w.fight?.opening?.step ?? null;
    m.holding = mode.k === 'latched' || mode.k === 'ripPart' ? mode.rip / Math.max(1, mode.need)
      : mode.k === 'climbout' ? Math.min(1, (tick - mode.since) / (PILOT.climbOut * TICK_RATE)) : null;
    m.shrugged = tick - this.shruggedAt < LANDED;
    m.blocked = tick - this.blockedAt < FRESH;
    m.chain = holder.chain; m.landed = tick - this.landedAt < LANDED;
    // A face about to go is not worth pointing at, unless that is what is being read.
    m.crew = this.crewUntil - tick > (d.lesson?.id === 'crew' ? 0 : SEEN);
    m.wall = !!pilot.wall && !pilot.grounded;
    m.healthLow = d.health < d.maxHealth * 0.45;
    m.ammoLow = !!d.gun && d.gun.ammo > 0 && d.gun.ammo <= d.gun.mag * 0.25 && d.gun.reload === null;
    m.twoGuns = p.guns.length > 1;
    const t = d.titan;
    m.hullLow = !!t && t.hull < t.maxHull * 0.35;
    m.doomed = !!t && t.doom !== null; m.typing = !!t?.pad; m.powerReady = !!t && t.power >= 1; m.power = t?.does ?? '';
    m.arms = t?.arms.length ? t.arms[0].name : null;
    this.lookForDanger(w, m.threats = {});
    const wreck = w.actors.find((a) => a.boss?.wreck?.length)?.boss.wreck;
    m.parts = !!wreck; m.partInReach = null;
    if (wreck && mode.k !== 'titan') for (const x of wreck) {
      if (Math.hypot(x.at.x - eye.x, x.at.y - eye.y, x.at.z - eye.z) <= PILOT.partReach + 1) { m.partInReach = Content.upgrades.get(x.part).name; break; }
    }
    m.doorInReach = look.door; m.doorsOpen = look.doorsOpen; m.gate = look.gate;
  }

  /** Everything that is hurting the player now, or is about to. */
  private lookForDanger(w: World, out: Moment['threats']): void {
    const { tick } = w, { body } = w.player.holder, { pos } = body, onFoot = body === w.player.pilot;
    const inside = (at: Vec, radius: number): boolean => Math.hypot(at.x - pos.x, at.z - pos.z) < radius + body.radius && Math.abs(at.y - pos.y) < 6;
    for (const k of w.marks) if (k.owner.team !== 'player' && k.until > tick && inside(k.at, k.radius)) out.circle = '';
    for (const pod of w.fight?.pods ?? []) if (inside(pod.at, pod.titan ? 4 : 2.2)) out.circle = '';
    for (const [id, x] of this.warnings) {
      if (x.until <= tick) continue;
      const a = w.actors.find((b) => b.id === id);
      if (!a?.alive || a.kneelUntil > tick) continue;
      if (a.titan) {
        if (!x.radius) out.aim ??= the(nameOf(a));
        else if (inside(a.pos, x.radius + a.radius + 2)) out.slam ??= the(nameOf(a));
      } else if (a.def === 'engineer') out.engineer = '';
      else if (onFoot) out[a.def as 'rocket' | 'sniper' | 'drone'] = '';
      else if (a.def === 'rocket') out.rockets = '';
    }
    for (const [what, x] of this.hurtBy) {
      if (tick - x.tick >= FRESH) continue;
      // No longer a danger once it is dead, or on its knees.
      const a = x.who ? w.actors.find((b) => b.id === x.who) : null;
      if (!x.who || (a?.alive && a.kneelUntil <= tick)) out[what] ??= x.name && the(x.name);
    }
    for (const a of w.actors) {
      if (!a.alive || a.def !== 'climber' || a.team === 'player') continue;
      if (onFoot ? inside(a.pos, SWARM) : a.troop?.clingTo === body.id) { out[onFoot ? 'swarm' : 'clung'] = ''; break; }
    }
  }

  /** Markers and hurt marks move with the camera, so these are worked out every frame. */
  private place(w: World, look: Look, d: HudData): void {
    const { tick } = w, { body } = w.player.holder, from = body.pos, room = d.place === 'titan' ? GLASS : d.boss ? (d.boss.goal ? UNDER_ORDER : UNDER_BOSS) : OPEN;
    this.labels.clear();
    // The prompt and whatever is at the top keep their places.
    if (d.lesson) this.labels.take(0.5, d.place === 'titan' ? 0.75 : 0.65, 0.28, 0.045);
    if (d.place === 'foot') { if (d.boss) this.labels.take(0.5, 0.1, 0.27, d.boss.goal ? 0.165 : 0.09); else if (d.goal) this.labels.take(0.5, 0.07, 0.2, 0.06); }
    this.tagTitans(w, look, d);
    let n = 0;
    const add = (a: Actor, kind: Marker['kind'], icon: IconName, urgency: number): void => {
      if (n >= MARKERS || a === body) return;
      const s = this.spots[n++], at = lerp(a.prev, a.pos, look.alpha);
      at.y += a.size === 'infantry' ? a.height + 0.5 : a.height * 0.75;
      s.id = a.id; s.kind = kind; s.icon = icon; s.urgency = urgency;
      toScreen(look.view, at, look.aspect, s, room);
      // Under its name, however far away it is.
      if (!s.edge) for (const t of d.titans) if (t.id === a.id && !t.roof) s.y = Math.max(s.y, t.y + 0.05);
      const name = s.edge || kind === 'find' ? (kind === 'blast' ? 'Exploding' : nameOf(a)) : '';
      s.name = name && this.labels.take(s.x, s.y + (s.edge ? 0.07 : 0.045), halfWidth(name), 0.018) ? name : '';
    };
    for (const a of w.actors) {
      if (!a.alive || a.team === 'player') continue;
      const warn = this.warnings.get(a.id);
      if (warn && warn.until > tick) add(a, 'attack', LOUD[a.def] ?? 'warn', 1 - (warn.until - tick) / Math.max(1, warn.until - warn.from));
      else if (warn) this.warnings.delete(a.id);
      // With your hands on it already there is nothing left to point out.
      if (a.kind === 'titan' && canSteal(w, a)) { if (!('titan' in w.player.mode && w.player.mode.titan === a)) add(a, 'steal', 'hatch', 0); }
      else if (a.kind === 'titan' && a.doomAt !== null) add(a, 'blast', 'blast', 1);
    }
    // Until the first steal, and on every flight from one titan to the next, an arrow leads to the nearest titan that is out of view.
    const falling = this.moment.place === 'air' && this.moment.chain > 0;
    if ((d.goal || falling) && !this.moment.titan && !this.spots.some((m, i) => i < n && m.kind === 'steal')) {
      let near: Actor | null = null, best = Infinity;
      for (const a of w.actors) if (a.alive && a.kind === 'titan' && a.team !== 'player' && dist(a.pos, from) < best) { near = a; best = dist(a.pos, from); }
      if (near) { add(near, 'find', 'titan', 0); if (!this.spots[n - 1].edge && this.inView.has(near.id)) n--; }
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

  /** Names over the titans in view, and bars over the one you are looking at: over the windscreen, once you have one, unless that place is taken. */
  private tagTitans(w: World, look: Look, d: HudData): void {
    const { tick } = w, { place } = this.moment, onFoot = d.place === 'foot';
    let n = 0;
    const seen = place !== 'latched' && place !== 'wreck' && d.place !== 'dead', inTitan = d.place === 'titan', free = !d.boss && d.titan?.doom === null;
    // The one being looked at first: its plate has the right of way.
    for (const first of [true, false]) if (seen) for (const a of w.actors) {
      if (!a.alive || a.kind !== 'titan' || a.team === 'player' || n >= this.tags.length) continue;
      const looked = a.id === this.faced && tick - this.facedAt < STICKY;
      if (looked !== first || (!looked && !this.inView.has(a.id))) continue;
      const at = lerp(a.prev, a.pos, look.alpha), tag = this.tags[n], faced = looked && (!inTitan || free), name = isElite(a) ? `Elite ${nameOf(a)}` : nameOf(a);
      at.y += a.height + 0.9;
      tag.roof = faced && inTitan;
      if (!tag.roof && (!overhead(look.view, at, faced ? (d.boss?.goal ? 0.39 : 0.27) : null, tag, inTitan ? GLASS : undefined)
        || !this.labels.take(tag.x, tag.y - (faced ? 0.06 : a.doomAt === null ? 0.013 : 0.03), faced ? 0.12 : halfWidth(name), faced ? 0.06 : a.doomAt === null ? 0.016 : 0.033))) continue;
      n++;
      tag.id = a.id; tag.faced = faced; tag.name = name;
      tag.hull = Math.max(0, a.hp / a.maxHp);
      tag.stun = Math.min(1, a.stagger / (a.maxHp * TUNING.staggerShare));
      tag.kneel = a.kneelUntil > tick && a.act.id !== 'drop' ? this.wait(`kneel${a.id}`).left(a.kneelUntil, tick) : null;
      tag.doom = a.doomAt === null ? null : Math.max(0, a.doomAt - tick) / TICK_RATE;
    }
    d.titans = n === d.titans.length ? d.titans : this.tags.slice(0, n);
  }
}

/** The things to tear off a dead boss, for the labels floating over them. */
export function wreckLabels(view: WorldView): { id: string; at: Vec }[] {
  const wreck = view.actors.find((a) => a.boss?.wreck?.length)?.boss.wreck;
  return wreck ? wreck.map((x) => ({ id: x.part, at: vec(x.at.x, x.at.y, x.at.z) })) : [];
}
