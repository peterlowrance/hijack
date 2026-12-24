// Reads the world and says what the HUD should show, as plain numbers and
// words. No DOM, so tests can play a fight and check what the player is told.
import { Content } from '../../game/core/registry';
import { magOf } from '../../game/core/firing';
import { gunName } from '../../game/player/guns';
import type { SimEvent } from '../../game/core/events';
import { stat } from '../../game/core/stats';
import { active, meterOf } from '../../game/core/triggers';
import { isLoose, looseParts, type LoosePart } from '../../game/boss/loose';
import { BROKEN_SECONDS, isUp } from '../../game/boss/weak';
import { CAPS, TICK_RATE, TUNING } from '../../game/core/tuning';
import type { TitanId } from '../../game/core/vocab';
import type { Actor, PartSlot } from '../../game/core/types';
import { arms } from '../../game/core/use';
import { dist, lerp, set, sub, vec, type Vec } from '../../game/core/vec';
import { eyeOf, type World, type WorldView } from '../../game/core/world';
import { wadingIn } from '../../game/director/liquid';
import { harpoonedBy } from '../../game/enemies/cable';
import { findHook, isBody, isPart } from '../../game/player/hook';
import { dazed, findMelee } from '../../game/player/melee';
import { canSteal, hatchOf, inReach } from '../../game/player/steal';
import { timeLeft } from '../../game/player/lock';
import { PILOT } from '../../game/player/tuning';
import { codeOf, isElite } from '../../game/titan/spawn';
import type { IconName } from '../icons';
import { POWER, SLOT } from '../look';
import { GoalReader, type RoomGoal } from './goal';
import { beside, GLASS, halfWidth, Labels, OPEN, overhead, LOOKS, LOOKS_IN_TITAN, sideOf, pointAt, spanOf, toScreen, UNDER_BOSS, UNDER_ORDER, type Spot, type ViewMatrix } from './marks';
import { readEntrance, type Entrance } from './entrance';
import { aimsAt, leapDue, type LeapData } from './leap';
import type { LockData } from './lock';
import { Teacher, worth, type Lesson, type LessonId, type Moment, type ThreatId } from './teach';

export interface Marker extends Spot {
  /** Who it belongs to, so a marker keeps its element while others come and go. */
  id: number;
  kind: 'attack' | 'steal' | 'rip' | 'blast' | 'find' | 'way';
  icon: IconName;
  /** 0 when the warning starts, 1 when it lands. */
  urgency: number;
  /** Who is attacking, for a titan or a boss you cannot see. Empty when there is no room for it. */
  name: string;
  /** The grapple reaches it from here: its key goes with the word. */
  reach: boolean;
}
/** What floats over an enemy titan. */
export interface TitanTag {
  id: number; x: number; y: number;
  name: string;
  /** It wears a gold star with a lock. `star`: only that, because its words are somewhere else or have no room. */
  elite: boolean; star: boolean;
  /** The one you are looking at: it gets the bars, the others only their name. */
  faced: boolean;
  /** Its plate hangs over the windscreen instead of over its head. */
  roof: boolean;
  /** A soldier stands or flies behind its plate, so that lets him through. */
  clear: boolean;
  hull: number;
  /** How close it is to kneeling. */
  stun: number;
  /** On its knee: share of that time left. */
  kneel: number | null;
  /** Seconds until it explodes, or null. */
  doom: number | null;
}
export interface PartChip {
  id: string; name: string; slot: PartSlot;
  /** 'loose': somebody on foot can rip it off now. 'held': they have hold of it. 'down': out for a while, and nothing to be done about it. 'gone': ripped off for good. */
  state: 'up' | 'loose' | 'held' | 'down' | 'gone';
  /** How much it still takes, 1 = untouched. While it is loose, the share of that time left. */
  left: number;
}

export interface HudData {
  place: 'foot' | 'titan' | 'dead';
  health: number; maxHealth: number;
  /** Times you can still get back up. */
  revives: number;
  gun: { id: string; name: string; ammo: number; mag: number; /** 0..1 while reloading, otherwise null. */ reload: number | null; charge: number } | null;
  spare: string | null;
  /** Which of the two that is, 0 or 1. */
  spareSlot: number;
  dashes: number; maxDashes: number;
  /** 'reach': aimed at something it would catch. 'pull': it is reeling you in. 'rest': it cannot be fired yet. */
  hook: 'ready' | 'reach' | 'pull' | 'rest';
  /** Somebody staggering is close enough to finish. */
  glory: boolean;
  /** A stunned titan is close enough to climb with one press. */
  steal: boolean;
  /** A loose part of a living boss is: one press grabs it. */
  grab: boolean;
  chain: number;
  /** The fight is over: nothing left to gain or lose by staying off the ground. */
  won: boolean;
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
  boss: { name: string; health: number; /** Health shares where it changes how it fights. */ marks: number[]; parts: PartChip[]; /** The glowing ones are what to shoot now. */ shoot: boolean; goal: string | null } | null;
  /** A boss coming in. While it does, `boss` is null. */
  entrance: Entrance | null;
  /** The window's width / height. */
  aspect: number;
  /** Upgrades that are filling up, in the order you got them. */
  meters: { name: string; level: number }[];
  markers: Marker[];
  /** The arena is changing over there, and the player has not faced it yet. */
  look: Spot | null;
  /** The picture has stopped to explain the jump to this titan. */
  leap: LeapData | null;
  titans: TitanTag[];
  /** This player has never taken a titan, and there is one to take, or its pod is on the way: say what the game is about. */
  goal: 'here' | 'coming' | null;
  /** The part of a dead boss that E would take right now, by its id. */
  reach: string | null;
  /** The last boss is coming down. Nothing else is worth a word. */
  fall: boolean;
  /** The arrows being typed on an elite's hatch, or on a loose part of a boss. */
  lock: LockData | null;
  /** What ends this room, while that is a fight. */
  room: RoomGoal | null;
  /** On the run up to a boss instead: what to do, how far along you are, 0..1, and how much of the way is gone behind you. */
  way: { goal: string; done: number; gone: number } | null;
  /** Where you are being hit from: angle clockwise from ahead, and how fresh, 1 to 0. */
  hurts: { angle: number; fresh: number }[];
  lesson: Lesson | null;
  /** Counters that go up when something happens, so a widget can react once. */
  beat: { hit: number; weak: number; kill: number; hurt: number; heal: number; steal: number; lost: number; torn: number };
  /** The chain that just ended. */
  lostChain: number;
  /** The part that was just ripped off a living boss. */
  torn: string;
}

export interface Look {
  /** Radians, live from the mouse. */
  yaw: number; pitch: number;
  /** projection * inverse camera, and the window's width / height. */
  view: ViewMatrix; aspect: number;
  /** How far between the last two ticks this frame is, 0..1. */
  alpha: number;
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
const LOUD: Record<string, IconName> = { rocket: 'rocket', sniper: 'sniper', drone: 'drone', engineer: 'wrench', jetpack: 'jetpack', harpooner: 'harpoon' };
const HURT_TICKS = 48, MARKERS = 12, METERS = 4, LOOK_EVERY = 6;
/** Metres at which a titan still gets its name, and ticks its bars stay up after you look away. */
const NAMED = 90, STICKY = 75;
/** Half the width of the plate with the bars and its height, how far a marker hangs over a soldier's head, all in shares of the screen, and metres at which one who flies is worth a word. */
const PLATE = { w: 0.13, h: 0.12 }, RAISED = 0.045, NEARBY = 45;
/** On foot: what ends the room, health and the gun. The middle of each, and half its width and height. */
const CORNERS = [[0.11, 0.055, 0.11, 0.05], [0.12, 0.89, 0.12, 0.11], [0.89, 0.86, 0.11, 0.16]] as const;
/** How far apart the faces of two markers stay, across and down. */
const FACES = { x: 0.034, y: 0.06 };
/** Half the width of the prompt, its upper edge, and where a marker below it stands on foot. */
const PROMPT = { w: 0.33, top: 0.625, under: 0.745 };
/** Where the news of a part ripped off stands: half its width, its upper edge and its lower one. */
const BANNER = { w: 0.27, top: 0.27, under: 0.47 };
/** Ticks for which something that hit you, stopped your shots or threw you off is worth a word. */
const FRESH = 75, LANDED = 150;
/** On the run up to a boss: ticks without getting a metre closer before the player is shown the way, ticks it then stays, and metres at which a wall, a line or something low is announced. Its name goes first. */
const LOST = 150, SHOWN = 240, SOON = { wallrun: 45, grapple: 45, under: 24 }, NAMED_FIRST = 90;
/** Ticks a face on the cockpit's screen has to stay for the player to look down at it, and metres at which climbers are as good as there. */
const SEEN = 150, SWARM = 13;
/** An arena that changes: ticks for which the place has to be in view, once it is moving, before the arrow to it goes. */
const TAKEN_IN = 40;
/** From a titan: seconds it takes at least to climb out and get to a loose part, and metres you may still have to walk before the grapple reaches it. */
const GET_OUT = 4, WALK = 8;
/** A marker over what you are aiming at keeps this far off the crosshair, across and up. */
const AIM = { x: 0.06, y: 0.11 };
/** Metres at which the arrow keeps clear of a titan: that has to be fought meanwhile. */
const CLOSE = 30;
/** While something big happens, a prompt is only worth it for what hits you if you do nothing this second. */
const SUDDEN: ReadonlySet<LessonId> = new Set<LessonId>(['circle', 'acid', 'slam', 'rocket', 'drone', 'harpooner', 'sniper', 'aim']);
/** Then ticks for which the way to the new part is shown, and metres above or below it that still count as there. */
const NEW = 1800, LEVEL = 3;

/** What is happening to the arena stands across the top right now: from the siren until just after it begins. */
/** Landed, but the doors of its pod are still shut. */
const inPod = (a: Actor, tick: number): boolean => a.act.id === 'drop' && tick - a.act.at < 18;
const shouted = ({ fight, tick }: World): boolean => !!fight?.change && fight.change.movesAt !== null && tick < fight.change.movesAt + 30;

/** One that is still in its pod, high up or already on the ground. */
const titanComing = (w: World): boolean => !!w.fight?.pods.some((p) => p.titan) || w.actors.some((a) => a.alive && a.kind === 'titan' && a.team !== 'player' && inPod(a, w.tick));
/** What is empty for a while, without making it anew every frame. */
const NONE: never[] = [];

const the = (name: string): string => (name.startsWith('The ') ? name : `The ${name}`);
const nameOf = (a: Pick<Actor, 'def'> & { titan?: unknown; boss?: unknown }): string => (a.boss ? Content.bosses.get(a.def).name : a.titan ? Content.titans.get(a.def).name : '');
/** What it is called when one of these hits you: on foot, and in a titan. */
const HURTS: Record<string, [foot: ThreatId, titan: ThreatId | null]> = { grunt: ['guns', null], shield: ['shield', null], climber: ['bite', 'clung'], rocket: ['guns', 'rockets'], sniper: ['sniper', null], jetpack: ['guns', null], harpooner: ['guns', null] };

export class HudReader {
  readonly data: HudData = {
    place: 'foot', health: 0, maxHealth: 1, revives: 0, gun: null, spare: null, spareSlot: 1, dashes: 0, maxDashes: 1, hook: 'ready', glory: false, steal: false, grab: false,
    chain: 0, won: false, titan: null, boss: null, entrance: null, aspect: 1, meters: [], markers: [], look: null, leap: null, titans: [], goal: null, reach: null, fall: false, lock: null, room: null, way: null, hurts: [], lesson: null, lostChain: 0, torn: '',
    beat: { hit: 0, weak: 0, kill: 0, hurt: 0, heal: 0, steal: 0, lost: 0, torn: 0 },
  };
  private readonly gun: HudData['gun'] = { id: '', name: '', ammo: 0, mag: 0, reload: null, charge: 0 };
  private readonly titan: HudData['titan'] = {
    hull: 0, maxHull: 1, jammed: false, stomp: 1, power: 1, does: '', arms: [],
    code: '', typed: 0, pad: false, locked: false, doom: null, doomLeft: 0,
  };
  private readonly lock: LockData = { slot: null, code: '', typed: 0, left: 1, wrong: false, open: false };
  private waits: Record<string, Wait> = {};
  private warnings = new Map<number, { from: number; until: number; radius: number }>();
  private hits: { at: Vec; tick: number }[] = [];
  private readonly spots: Marker[] = Array.from({ length: MARKERS }, () => ({ id: 0, kind: 'attack', icon: 'warn', urgency: 0, name: '', reach: false, x: 0, y: 0, edge: false, angle: 0 }));
  private readonly tags: TitanTag[] = Array.from({ length: CAPS.titan * 2 }, () => ({ id: 0, x: 0, y: 0, name: '', elite: false, star: false, faced: false, roof: false, clear: false, hull: 1, stun: 0, kneel: null, doom: null }));
  /** Where the arena changes, until it has been seen, and since when it has been in view. */
  private lookAt: Vec | null = null; private seenAt: number | null = null;
  /** The player has been to the new part of it. */
  private been = false;
  private readonly lookSpot: Spot = { x: 0, y: 0, edge: false, angle: 0 };
  private readonly moment: Moment = {
    place: 'foot', underfoot: null, newPart: null, settled: 0, fighting: false, opening: null, sprint: false, way: null, soon: null, fell: false, over: false, holding: null, shrugged: false, stunnedAbout: false, dazed: false, steal: false, elite: false, late: false, loose: null, tossed: false, threats: {}, titan: false, stunned: false, titanAhead: false, titanAbout: false, blocked: false,
    soldiers: false, soldiersAhead: false, soldiersUnderfoot: false, wall: false, healthLow: false, ammoLow: false, twoGuns: false, chain: 0,
    hullLow: false, doomed: false, typing: false, powerReady: false, power: '', arms: null, crew: false, boss: false, pink: false,
    parts: false, partInReach: null, doorsOpen: false, gate: false,
  };
  private readonly labels = new Labels();
  private readonly span = { left: 0, right: 0, top: 0, bottom: 0 };
  private readonly behind = { x: 0, y: 0 }; private readonly head = vec();
  private readonly goals = new GoalReader();
  private readonly along = { goal: '', done: 0, gone: 0 };
  /** The last way point reached, how close the player got to the next one and when, until when they are shown it, and whether that is for a fall. */
  private next = { n: 0, dist: Infinity, at: 0, until: 0, fellAt: -1, fell: false };
  private putAcross = false;
  private looked = -LOOK_EVERY; private seat = 0; private settledAt = 0;
  /** What was in hand and when the power was due last frame, to notice a swap, a reload and a use. */
  private hand = 0; private reloading = false; private powerAt = 0;
  /** The last tick each kind of enemy hurt the player, and its name. */
  private hurtBy = new Map<ThreatId, { tick: number; who: number; name: string }>();
  private blockedAt = -FRESH; private tornAt = -LANDED; private shruggedAt = -LANDED; private lateAt = -LANDED; private tossedAt = -LANDED;
  /** The titan being looked at, since when it was last in view, and every titan nothing is in the way of. */
  private faced = 0; private facedAt = -STICKY; private inView = new Set<number>();
  /** The crew is talking until this moment, in seconds of real time. */
  private crewUntil = 0;
  private world: WorldView | null = null;

  constructor(readonly teacher = new Teacher()) {}

  /** The titan the picture has stopped for, see `leap.ts`. */
  leapTo: Actor | null = null;
  private readonly leap: LeapData = { x: 0, y: 0, edge: false, angle: 0, size: 0, aimed: false, worth: '' };
  /** The titan to stop it for on this tick, or null. */
  leapDue(view: WorldView): Actor | null { return leapDue(view as unknown as World, this.launchedAt, this.teacher.done); }
  private launchedAt = -Infinity;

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
      else if (ev.t === 'password') { if (ev.stage === 'late') this.lateAt = tick; else if (ev.stage === 'open') t.learned('lock'); }
      else if (ev.t === 'tear') {
        if (ev.stage === 'grab') this.warnings.delete(ev.boss);   // it has other things to do now
        else if (ev.stage === 'late') this.tossedAt = tick;
        else if (ev.stage === 'torn') { beat.torn++; this.tornAt = tick; this.data.torn = Content.parts.get(ev.part).name; t.learned('loose'); t.learned('getout'); }
      }
      else if (ev.t === 'dazed') this.warnings.delete(ev.who);   // whatever they were about to do is off
      else if (ev.t === 'heal') { if (ev.source === 'glory') t.learned('glory'); if (ev.by === me || ev.by === body) beat.heal++; }
      else if (ev.t === 'pickup') beat.heal++;
      else if (ev.t === 'eject') { this.launchedAt = tick; t.learned('launch'); }
      else if (ev.t === 'fell') this.putAcross = ev.over;
      else if (ev.t === 'way') { const { how } = view.sprint.ways[ev.n]; if (view.sprint.fellAt !== view.tick) t.learned(`way.${how}`); }
      else if (ev.t === 'change') { if (ev.stage === 'warn') this.lookAt = ev.at; else if (ev.stage === 'done') this.lookAt = null; }
      else if (ev.t === 'warn') { if (this.loud(view, ev.who)) this.warnings.set(ev.who, { from: tick, until: tick + ev.seconds * TICK_RATE, radius: ev.radius }); }
      else if (ev.t === 'stolen') { beat.steal++; t.learned('rip'); if (ev.chain > 1) t.learned('stayup'); }
      // Once the fight is won it is no loss, and the game itself has just asked for it.
      else if (ev.t === 'chainLost') { if (view.fight?.stage === 'clear') continue; beat.lost++; this.data.lostChain = ev.count; }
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
    // An engineer's pistol is nothing; the beam is. With both boots on the ground a jetpack is one more rifle.
    return !!a && (a.kind === 'titan' || a.kind === 'boss' || (a.def in LOUD && (a.def !== 'engineer' || a.troop?.state === 'hook') && (a.def !== 'jetpack' || a.troop?.jet.lit)));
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
    d.chain = holder.chain; d.won = w.fight?.stage === 'clear';
    d.maxDashes = Math.round(stat(holder, 'dash.charges', 1)); d.dashes = Math.max(0, d.maxDashes - p.dashes);

    const held = p.guns[p.hand];
    if (held) {
      const g = this.gun, def = Content.weapons.get(held.id);
      g.id = held.id; g.name = gunName(held); g.ammo = held.ammo * (def.rounds ?? 1); g.mag = magOf(holder, def) * (def.rounds ?? 1); g.charge = held.charge;
      g.reload = held.reloadUntil > tick ? this.wait(`reload${held.id}`).ready(held.reloadUntil, tick) : null;
      if (g.reload !== null && !this.reloading) this.teacher.learned('reload');
      this.reloading = g.reload !== null;
      if (this.hand !== p.hand) { this.hand = p.hand; this.teacher.learned('swap'); }
      d.gun = g;
    } else d.gun = null;
    d.spareSlot = p.hand ? 0 : 1;
    d.spare = p.guns.length > 1 ? gunName(p.guns[p.hand ? 0 : 1]) : null;
    d.titan = inTitan && body.titan ? this.readTitan(w, body) : null;
    let meters = 0;
    for (const up of active(holder)) {
      if (!up.def.meter || meters >= METERS) continue;
      const m = (d.meters[meters++] ??= { name: '', level: 0 });
      m.name = up.def.name; m.level = meterOf(w, holder, up);
    }
    d.meters.length = meters;

    if (tick - this.looked >= LOOK_EVERY || tick < this.looked) { this.looked = tick; this.lookAround(w, look, d); }
    d.hook = p.mode.k === 'hooked' ? 'pull' : p.hookReadyAt > tick ? 'rest' : this.moment.titanAhead || this.moment.loose === 'hook' ? 'reach' : 'ready';
    this.readBoss(w, d);
    this.readFall(w, d);
    d.entrance = w.sprint ? null : readEntrance(w, look); d.aspect = look.aspect;
    d.goal = w.sprint || d.entrance || this.teacher.done.rip || d.boss || d.fall || this.lookAt || look.doorsOpen || (this.moment.place !== 'foot' && this.moment.place !== 'air') ? null
      : this.moment.titanAbout ? 'here' : titanComing(w) ? 'coming' : null;
    d.room = look.doorsOpen || d.entrance || d.fall ? null : this.goals.read(w);
    d.way = w.sprint ? this.along : null;
    if (w.sprint) { this.along.goal = w.sprint.goal; this.along.done = w.sprint.progress; this.along.gone = w.sprint.chase?.share ?? 0; }
    d.lock = this.readLock(w, look.alpha);
    this.place(w, look, d);
    d.leap = this.leapTo && this.pointTo(w, look, this.leapTo);
    d.lesson = pilot.alive && !d.entrance && !d.lock && !d.fall ? this.advise(tick / TICK_RATE) : null;
    return d;
  }

  /** The ring round the titan the picture has stopped for, or an arrow to it. */
  private pointTo(w: World, look: Look, t: Actor): LeapData {
    const { leap, span } = this;
    toScreen(look.view, hatchOf(t), look.aspect, leap);
    leap.size = !leap.edge && spanOf(look.view, look.yaw, t, span) ? span.bottom - span.top : 0;
    leap.aimed = aimsAt(w, t, look.yaw, look.pitch);
    leap.worth = worth(w.player.holder);
    return leap;
  }

  /** While the arrow is up, only what is about to hit you. A warning still gets its time to be read. */
  private advise(now: number): Lesson | null {
    const { look, lesson } = this.data, { threats } = this.moment;
    if (!look) {
      const l = this.teacher.pick(this.moment, now);
      // The name on this one has to be what E takes, so it goes with the part.
      return l?.id === 'part' && !this.moment.partInReach ? null : l;
    }
    if (!(lesson && SUDDEN.has(lesson.id)) && !Object.keys(threats).some((id) => SUDDEN.has(id as ThreatId))) return null;
    const best = this.teacher.pick(this.moment, now);
    return best && SUDDEN.has(best.id) ? best : null;
  }

  /** From the moment the Colossus is dead until it lies still, the arrow leads to it. */
  private readFall(w: World, d: HudData): void {
    const it = w.sprint ? null : w.actors.find((a) => a.boss?.fortress && !a.alive && a.boss.wreck === null), was = d.fall;
    d.fall = !!it;
    if (it && !was) { this.lookAt = vec(); this.seenAt = null; } else if (!it && was) this.lookAt = null;
    if (it && this.lookAt) set(this.lookAt, vec(it.pos.x, it.pos.y + it.height * 0.5, it.pos.z));
  }

  private enterRoom(view: WorldView): void {
    this.world = view;
    this.waits = {};
    this.warnings.clear();
    this.hits = [];
    this.looked = -LOOK_EVERY; this.seat = 0; this.settledAt = view.tick;
    this.hand = view.player.hand; this.reloading = false; this.powerAt = 0;
    this.launchedAt = -Infinity; this.leapTo = null;
    this.data.boss = null; this.data.fall = false; this.lookAt = this.seenAt = null; this.been = false;
    this.hurtBy.clear(); this.inView.clear();
    this.blockedAt = -FRESH; this.tornAt = -LANDED; this.shruggedAt = this.lateAt = this.tossedAt = -LANDED; this.faced = 0; this.facedAt = -STICKY; this.crewUntil = 0;
    this.next = { n: 0, dist: Infinity, at: view.tick + NAMED_FIRST, until: 0, fellAt: -1, fell: false };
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

  private readLock(w: World, ahead: number): LockData | null {
    const { mode } = w.player, on = mode.k === 'latched' || mode.k === 'ripPart' ? mode.lock : null, l = this.lock;
    if (!on) return null;
    l.slot = mode.k === 'ripPart' ? mode.point.slot : null;
    l.code = on.code; l.typed = on.typed; l.left = timeLeft(on, w.tick, ahead); l.wrong = w.tick < on.lockedUntil; l.open = on.openAt !== null;
    return l;
  }

  private readBoss(w: World, d: HudData): void {
    // On the run up to it, it only shows itself.
    const boss = w.sprint ? null : w.actors.find((a) => a.boss && a.alive);
    if (!boss || boss.boss.arrival) { d.boss = null; return; }
    const def = Content.bosses.get(boss.def), rig = boss.boss;
    const b = (d.boss ??= { name: def.name, health: 1, marks: def.phases.map((p) => p.below).filter((x) => x < 1), parts: [], shoot: false, goal: null }), { mode } = w.player;
    b.health = Math.max(0, boss.hp / boss.maxHp);
    b.parts.length = rig.parts.length;
    rig.parts.forEach((part, i) => {
      const chip = (b.parts[i] ??= { id: '', name: '', slot: part.slot, state: 'up', left: 1 }), weak = rig.weak.find((x) => x.part === part.id);
      chip.id = part.id; chip.name = part.up.def.name; chip.slot = part.slot;
      const held = mode.k === 'ripPart' && mode.point === weak ? mode.lock : null, broken = !!weak && weak.brokenUntil > w.tick;
      chip.state = !broken ? 'up' : held ? 'held' : isLoose(w, boss, weak) ? 'loose' : weak.brokenUntil === Infinity ? 'gone' : 'down';
      // Its time stands still under your hands: then it is the time for the arrows that runs.
      chip.left = held ? timeLeft(held, w.tick) : chip.state === 'loose' ? Math.min(1, (weak.brokenUntil - w.tick) / (BROKEN_SECONDS * TICK_RATE)) : broken ? 0 : weak ? Math.max(0, weak.hp / weak.maxHp) : 1;
    });
    b.shoot = b.parts.some((p) => p.state === 'up') && !b.parts.some((p) => p.state === 'loose' || p.state === 'held');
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
    m.fighting = m.stunned = m.titan = m.titanAbout = m.stunnedAbout = m.dazed = m.boss = m.pink = m.soldiers = m.soldiersAhead = m.soldiersUnderfoot = false;
    this.inView.clear();
    let facing: Actor | null = null, nearest = Infinity;
    for (const a of w.actors) {
      if (inPod(a, tick)) continue;
      if (!a.alive || a.seat || a.team === 'player') continue;
      m.fighting = true;
      // The Colossus has something else to be shot first, and says so itself.
      if (a.boss) { m.boss = a.boss.parts.length > 0 && !a.boss.fortress; m.pink = m.boss && a.boss.weak.some((p) => p.kind === 'part' && isUp(p)); }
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
        // Right under the crosshair the one in front wins, whatever stands behind it. Otherwise whoever is nearest to the crosshair.
        const aside = Math.abs(-dx * Math.cos(look.yaw) + dz * Math.sin(look.yaw)), covers = off < 0 && aside < a.radius * 1.2, rank = covers ? l - 1000 : off;
        if (off < 0.12 && rank < nearest) { nearest = rank; facing = a; }
      }
    }
    if (facing) { this.faced = facing.id; this.facedAt = tick; }
    const caught = free ? findHook(w) : null, prey = caught && isBody(caught) && caught.kind === 'titan' ? caught : null;
    m.titanAhead = !!prey && canSteal(w, prey);
    m.elite = false;
    if (mode.k === 'latched') { m.stunned = mode.sure || canSteal(w, mode.titan); m.elite = isElite(mode.titan); }
    if (free && (prey || facing)) { m.stunned = canSteal(w, prey ?? facing); m.titan = !m.stunned; m.elite = m.stunned && isElite(prey ?? facing); }
    const fist = free || (mode.k === 'hooked' && !p.glory) ? findMelee(w) : null;
    d.glory = !!fist && dazed(w, fist);
    const loose = looseParts(w), hold = free && (m.stunnedAbout || loose.length) ? inReach(w) : null;
    d.steal = m.steal = !!hold && 'titan' in hold && canSteal(w, hold.titan);
    if (d.steal && 'titan' in hold) m.elite = isElite(hold.titan);
    d.grab = !!hold && 'loose' in hold;
    m.loose = this.howFar(w, loose, eye, onFoot, !!caught && isPart(caught), d.grab);
    if (m.loose) m.pink = false;

    m.settled = (tick - this.settledAt) / TICK_RATE;
    m.opening = w.fight?.opening?.step ?? null;
    m.holding = mode.k === 'latched' || (mode.k === 'ripPart' && !mode.lock) ? mode.rip / Math.max(1, mode.need)
      : mode.k === 'climbout' ? Math.min(1, (tick - mode.since) / (PILOT.climbOut * TICK_RATE)) : null;
    this.findWay(w, m);
    m.shrugged = tick - this.shruggedAt < LANDED;
    m.late = tick - this.lateAt < LANDED;
    m.tossed = tick - this.tossedAt < LANDED;
    m.blocked = tick - this.blockedAt < FRESH;
    m.chain = holder.chain;
    // A face about to go is not worth pointing at, unless that is what is being read.
    m.crew = this.crewUntil - tick > (d.lesson?.id === 'crew' ? 0 : SEEN);
    m.underfoot = onFoot ? this.ground(w) : null;
    m.newPart = m.place === 'foot' || m.place === 'air' ? this.newPart(w)?.name ?? null : null;
    m.wall = !!pilot.wall && !pilot.grounded;
    m.healthLow = d.health < d.maxHealth * 0.45;
    m.ammoLow = !!d.gun && d.gun.ammo > 0 && d.gun.ammo <= d.gun.mag * 0.25 && d.gun.reload === null;
    m.twoGuns = p.guns.length > 1;
    const t = d.titan;
    m.hullLow = !!t && t.hull < t.maxHull * 0.35;
    m.doomed = !!t && t.doom !== null; m.typing = !!t?.pad; m.powerReady = !!t && t.power >= 1; m.power = t?.does ?? '';
    m.arms = t?.arms.length ? t.arms[0].name : null;
    m.threats = {};
    // On the way to a loose part nothing may tell you to dash: that would let go of it.
    if (!(mode.k === 'hooked' && mode.loose)) this.lookForDanger(w, m.threats);
    const wreck = w.actors.find((a) => a.boss?.wreck?.length)?.boss.wreck;
    // The very one that E takes, or is taking.
    const part = wreck && free ? inReach(w) : null;
    d.reach = mode.k === 'ripPart' && !mode.lock ? mode.part : part && 'part' in part ? part.part : null;
    m.parts = !!wreck; m.partInReach = d.reach && Content.upgrades.get(d.reach).name;
    m.doorsOpen = look.doorsOpen; m.gate = look.gate;
  }

  /** What it takes to get hold of the nearest loose part from here. */
  private howFar(w: World, loose: readonly LoosePart[], eye: Vec, onFoot: boolean, caught: boolean, beside: boolean): Moment['loose'] {
    if (!loose.length) return null;
    if (beside) return 'grab';
    if (caught) return 'hook';
    const range = PILOT.hookRange * stat(w.player.holder, 'grapple.range') + (onFoot ? 0 : WALK);
    return loose.some((l) => dist(eye, l.at) < range && (onFoot || l.point.brokenUntil - w.tick > GET_OUT * TICK_RATE)) ? 'near' : 'far';
  }

  /** What an arena that has changed does to whoever stands there. */
  private ground(w: World): Moment['underfoot'] {
    const { pos, grounded } = w.player.pilot, c = w.fight?.change;
    if (!c) return null;
    if (wadingIn(w, pos) === 'water') return 'water';
    if (c.vents.some((v) => v.blowsAt < Infinity && Math.hypot(v.at.x - pos.x, v.at.z - pos.z) < v.radius + 4 && Math.abs(v.at.y - pos.y) < 2)) return 'vent';
    return w.gravity < 1 && grounded ? 'light' : null;
  }

  /** Where the new part of an arena that has changed begins, by the nearest way: until the player gets there, or for a while. */
  private newPart(w: World): { at: Vec; name: string } | null {
    const c = w.fight?.change, { pos } = w.player.pilot;
    if (this.been || !c?.plan.ways.length || c.doneAt === null || w.tick - c.doneAt > NEW || w.fight.stage !== 'fight') return null;
    let best = c.plan.ways[0];
    for (const x of c.plan.ways) if (dist(x.at, pos) < dist(best.at, pos)) best = x;
    this.been = Math.hypot(best.at.x - pos.x, best.at.z - pos.z) < best.near && Math.abs(best.at.y - pos.y) < LEVEL;
    return this.been ? null : best;
  }

  /** On the run up to a boss: whether the player has to be shown how to go on. */
  private findWay(w: World, m: Moment): void {
    const s = w.sprint, { next } = this, to = s?.ways[s.reached + 1];
    m.sprint = !!s; m.way = m.soon = null; m.fell = m.over = false;
    if (!to) return;
    // These are announced one way point early: at the edge it would be too late to read.
    for (const p of [to, s.ways[s.reached + 2]]) if (p && (p.how === 'wallrun' || p.how === 'grapple' || p.how === 'under') && dist(w.player.pilot.pos, p.hook ?? p.at) < SOON[p.how]) { m.soon = p.how; break; }
    const left = dist(w.player.pilot.pos, to.at);
    if (next.n !== s.reached || next.fellAt !== s.fellAt) {
      next.fell = next.fellAt !== s.fellAt;
      next.n = s.reached; next.fellAt = s.fellAt; next.dist = Infinity; next.until = next.fell ? w.tick + SHOWN : 0;
    }
    if (left < next.dist - 1) { next.dist = left; next.at = Math.max(next.at, w.tick); }
    if (w.tick - next.at > LOST) next.until = w.tick + SHOWN;
    if (w.tick >= next.until) { next.fell = false; return; }
    m.way = to.how; m.fell = next.fell; m.over = next.fell && this.putAcross;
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
      else if (a.def === 'harpooner') out.harpooner = '';
      else if (a.def === 'jetpack') continue;   // said for as long as he flies, below
      else if (onFoot) out[a.def as 'rocket' | 'sniper' | 'drone'] = '';
      else if (a.def === 'rocket') out.rockets = '';
    }
    if (harpoonedBy(w, body.id)) out.harpooned = '';
    for (const [what, x] of this.hurtBy) {
      if (tick - x.tick >= FRESH) continue;
      // No longer a danger once it is dead, or on its knees.
      const a = x.who ? w.actors.find((b) => b.id === x.who) : null;
      if (!x.who || (a?.alive && a.kneelUntil <= tick)) out[what] ??= x.name && the(x.name);
    }
    for (const a of w.actors) {
      if (a.alive && a.troop?.jet.lit && dist(a.pos, pos) < NEARBY && w.solids.clear(eyeOf(body), vec(a.pos.x, a.pos.y + 1, a.pos.z))) out.jetpack = '';
      if (!a.alive || a.def !== 'climber' || a.team === 'player') continue;
      if (onFoot ? inside(a.pos, SWARM) : a.troop?.clingTo === body.id) { out[onFoot ? 'swarm' : 'clung'] = ''; break; }
    }
  }

  /** Markers and hurt marks move with the camera, so these are worked out every frame. */
  private place(w: World, look: Look, d: HudData): void {
    const { tick } = w, { body } = w.player.holder, from = body.pos, room = d.place === 'titan' ? GLASS : d.boss ? (d.boss.goal ? UNDER_ORDER : UNDER_BOSS) : OPEN;
    this.labels.clear();
    // The prompt, the corners and whatever is at the top keep their places.
    if (d.place === 'foot') { for (const [x, y, w, h] of CORNERS) this.labels.take(x, y, w, h); if (d.chain) this.labels.take(0.89, 0.17, 0.11, 0.17); }
    if (d.lesson && (d.place !== 'titan' || d.lesson.danger || d.lesson.rip)) this.labels.take(0.5, 0.67, 0.28, 0.045);
    if (d.place === 'foot') { if (d.boss) this.labels.take(0.5, 0.1, 0.27, d.boss.goal ? 0.165 : 0.09); else if (d.goal) this.labels.take(0.5, 0.07, 0.2, 0.06); }
    const banner = !!d.boss && tick - this.tornAt < LANDED && d.place === 'foot';
    if (banner) this.labels.take(0.5, (BANNER.top + BANNER.under) / 2, BANNER.w, (BANNER.under - BANNER.top) / 2 - 0.02);
    this.pointOut(w, look, d);
    if (d.fall) { d.markers = d.titans = NONE; d.hurts.length = 0; return; }
    this.tagTitans(w, look, d);
    let n = 0;
    /** Off everything else that has to be read. `id`: whose name it may stand on, or 0. */
    const clear = (s: Marker, id: number): void => {
      // Clear of the big arrow, if that is on the same side.
      if (d.look && Math.abs(s.x - d.look.x) < 0.11 && Math.abs(s.y - d.look.y) < 0.15) s.y = d.look.y + 0.16;
      if (banner && Math.abs(s.x - 0.5) < BANNER.w && s.y > BANNER.top && s.y < BANNER.under + 0.03) s.y = BANNER.under + 0.03;
      // The bonus stands in that corner.
      if (d.chain && d.place === 'foot' && s.x > 0.76) s.y = Math.max(s.y, 0.41);
      // Room for the word under it, which hangs lower when there is an arrow round the face.
      const word = s.edge ? 0.085 : 0.055, under = !!d.lesson && Math.abs(s.x - 0.5) < PROMPT.w, over = PROMPT.top - word;
      // Not under the prompt: over it, or below it if that is nearer.
      if (under && s.y > over && s.y < PROMPT.under) s.y = d.place === 'titan' || s.y < 0.66 ? over : PROMPT.under;
      // Under its name, however far away it is, and off that of any other. Over it if the prompt leaves no room.
      for (const t of d.titans) {
        const high = t.faced ? 0.12 : t.doom === null ? 0.035 : 0.07;
        if (t.roof || t.star || Math.abs(t.x - s.x) > (t.faced ? 0.15 : 0.075) || s.y - 0.04 > t.y || (s.y + word < t.y - high && (t.id !== id || s.edge))) continue;
        s.y = under && t.y + 0.05 > over ? t.y - high - word : t.y + 0.05;
      }
      // Two in one place stand side by side.
      for (let i = 0; i < n - 1; i++) { const o = this.spots[i]; if (Math.abs(o.x - s.x) < FACES.x && Math.abs(o.y - s.y) < FACES.y) s.x = o.x + (o.x > 0.5 ? -FACES.x : FACES.x); }
    };
    // First, so that a warning on the boss's chest is what steps aside. Of two knees the nearer one, and none once your hands are on it, or about to be.
    const { mode } = w.player, busy = mode.k === 'ripPart' || (mode.k === 'hooked' && !!mode.loose);
    const loose = d.boss && !busy && d.place !== 'dead' ? looseParts(w) : NONE;
    const far = (l: LoosePart): number => dist(l.at, from) + l.spot * 0.01;
    for (const l of loose) {
      if (loose.some((o) => o.point === l.point && far(o) < far(l))) continue;
      const s = this.spots[n++], move = sub(lerp(l.boss.prev, l.boss.pos, look.alpha), l.boss.pos);
      s.id = l.boss.id; s.kind = 'rip'; s.icon = SLOT[l.slot].icon; s.urgency = 1 - Math.min(1, (l.point.brokenUntil - tick) / (BROKEN_SECONDS * TICK_RATE));
      // Over it, not on it: it is what has to be seen and aimed at.
      toScreen(look.view, vec(l.at.x + move.x, l.at.y + move.y + l.point.at[l.spot].r, l.at.z + move.z), look.aspect, s, room);
      if (!s.edge) { s.y = Math.max(room.top, s.y - RAISED); if (Math.abs(s.x - 0.5) < AIM.x && Math.abs(s.y - 0.5) < AIM.y) s.y = 0.5 - AIM.y; }
      clear(s, 0);
      s.name = 'Rip it off'; s.reach = d.place === 'foot' && !s.edge && d.hook !== 'rest' && dist(from, l.at) < PILOT.hookRange * stat(w.player.holder, 'grapple.range');
      this.labels.take(s.x, s.y + (s.edge ? 0.07 : -0.045), halfWidth(s.name) + (s.reach ? 0.012 : 0), 0.018);
    }
    const add = (a: Actor, kind: Marker['kind'], icon: IconName, urgency: number): void => {
      if (n >= MARKERS || a === body) return;
      const s = this.spots[n++], at = lerp(a.prev, a.pos, look.alpha);
      at.y += a.size === 'infantry' ? a.height + 0.5 : a.height * 0.75;
      s.id = a.id; s.kind = kind; s.icon = icon; s.urgency = urgency; s.reach = false;
      toScreen(look.view, at, look.aspect, s, room);
      // Over his head: he is what has to be shot, and far off the marker is bigger than he is.
      if (!s.edge && a.size === 'infantry') s.y = Math.max(room.top, s.y - RAISED);
      clear(s, a.id);
      // Its word is always there, so names keep off it.
      if (kind === 'steal') this.labels.take(s.x, s.y + (s.edge ? 0.07 : 0.045), 0.022, 0.018);
      const name = (s.edge && kind !== 'steal') || kind === 'find' ? (kind === 'blast' ? 'Exploding' : nameOf(a)) : '';
      s.name = name && this.labels.take(s.x, s.y + (s.edge ? 0.07 : 0.045), halfWidth(name), 0.018) ? name : '';
    };
    for (const a of w.actors) {
      if (!a.alive || a.team === 'player') continue;
      const warn = this.warnings.get(a.id);
      if (warn && warn.until > tick) add(a, 'attack', LOUD[a.def] ?? 'warn', 1 - (warn.until - tick) / Math.max(1, warn.until - warn.from));
      else if (warn) this.warnings.delete(a.id);
      else if (a.troop?.state === 'haul' && a.troop.hooked === body.id) add(a, 'attack', 'harpoon', 1);
      // While the prompt is about him, so that it is clear who is meant.
      else if (d.lesson?.id === 'jetpack' && a.troop?.jet.lit) add(a, 'attack', 'jetpack', 0);
      // With your hands on it already there is nothing left to point out.
      if (a.kind === 'titan' && canSteal(w, a)) { if (!('titan' in w.player.mode && w.player.mode.titan === a)) add(a, 'steal', isElite(a) ? 'lock' : 'hatch', 0); }
      else if (a.kind === 'titan' && a.doomAt !== null) add(a, 'blast', 'blast', 1);
    }
    const { sprint } = w, lead = (at: Vec, name: string): void => {
      if (n >= MARKERS || d.place !== 'foot') return;
      const s = this.spots[n++];
      s.id = 0; s.kind = 'way'; s.icon = 'arrow'; s.urgency = 0; s.reach = false;
      toScreen(look.view, vec(at.x, at.y + 1.5, at.z), look.aspect, s, room);
      // Over the place and pointing down at it, so that the crosshair stays free.
      if (!s.edge) s.y -= 0.085;
      s.name = name && this.labels.take(s.x, s.y + (s.edge ? 0.07 : -0.05), halfWidth(name) * 1.3, 0.022) ? name : '';
    };
    if (sprint && this.moment.way) { const to = sprint.ways[sprint.reached + 1] ?? sprint.ways[sprint.reached]; lead(to.hook ?? to.at, ''); }
    const part = this.moment.newPart !== null && this.newPart(w);
    if (part) lead(part.at, part.name);
    // Until the first steal, and on every flight from one titan to the next, an arrow leads to the nearest titan that is out of view.
    const falling = this.moment.place === 'air' && this.moment.chain > 0;
    if ((d.goal || falling) && !d.look && !this.moment.titan && !this.spots.some((m, i) => i < n && m.kind === 'steal')) {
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

  /** One big arrow to where the arena is changing. It is over once the player has seen the place; with something in front of it, once it moves, so that it hides nothing. */
  private pointOut(w: World, look: Look, d: HudData): void {
    const { lookAt: at } = this;
    d.look = null;
    // Room for what is shouted meanwhile.
    if (shouted(w)) this.labels.take(0.5, 0.19, 0.32, 0.11);
    if (!at || d.place === 'dead') return;
    const room = d.place === 'titan' ? LOOKS_IN_TITAN : LOOKS, s = pointAt(look.view, at, look.aspect, this.lookSpot, room), { body } = w.player.holder;
    // Faced is not enough: it stays over the place until there has been something to see there.
    this.seenAt = s.edge ? null : this.seenAt ?? w.tick;
    if (this.seenAt !== null && w.tick - Math.max(this.seenAt, w.fight?.change?.movesAt ?? 0) > TAKEN_IN) { this.lookAt = null; return; }
    // Nothing in front of the Colossus once it is in view.
    if (d.fall && !s.edge) return;
    for (const a of w.actors) if (a.alive && a.kind === 'titan' && a !== body && dist(a.pos, body.pos) < CLOSE && spanOf(look.view, look.yaw, a, this.span)) beside(s, this.span, look.view, at, look.aspect, room);
    d.look = s;
    // With its arrow, and just short of the prompt.
    this.labels.take(s.x, s.y - 0.03, 0.07, 0.1);
  }

  /** Whether a soldier you could otherwise see is behind this plate. */
  private hides(w: World, { view: m }: Look, { x, y }: TitanTag): boolean {
    const eye = eyeOf(w.player.holder.body);
    return w.actors.some((a) => {
      if (!a.alive || a.size !== 'infantry' || a.team === 'player' || !overhead(m, a.pos, null, this.behind)) return false;
      const { x: px, y: feet } = this.behind;
      this.head.x = a.pos.x; this.head.y = a.pos.y + a.height; this.head.z = a.pos.z;
      if (Math.abs(px - x) > PLATE.w || feet < y - PLATE.h || !overhead(m, this.head, null, this.behind) || this.behind.y > y) return false;
      return w.solids.clear(eye, this.head);
    });
  }

  /** Names over the titans in view, and bars over the one you are looking at: over the windscreen, once you have one, unless that place is taken. */
  private tagTitans(w: World, look: Look, d: HudData): void {
    const { tick } = w, { place } = this.moment, onFoot = d.place === 'foot';
    let n = 0;
    const seen = place !== 'latched' && place !== 'wreck' && d.place !== 'dead', inTitan = d.place === 'titan', free = !d.boss && d.titan?.doom === null;
    // While the big arrow is up a name is enough. The one being looked at first: its plate has the right of way. Then elites, so that nobody else's name ends up beside a star.
    for (const turn of [0, 1, 2]) if (seen) for (const a of w.actors) {
      if (!a.alive || a.kind !== 'titan' || a.team === 'player' || inPod(a, tick) || n >= this.tags.length) continue;
      const looked = a.id === this.faced && tick - this.facedAt < STICKY;
      if ((looked ? 0 : isElite(a) ? 1 : 2) !== turn || (!looked && !this.inView.has(a.id))) continue;
      const at = lerp(a.prev, a.pos, look.alpha), elite = isElite(a), faced = looked && !d.look && (!inTitan || free), name = elite ? `Elite ${nameOf(a)}` : nameOf(a);
      let tag = this.tags[n];
      at.y += a.height + 0.9;
      // Its star stays over its head, wherever its name goes.
      const bare = (): void => { if (n < this.tags.length && overhead(look.view, at, null, tag, inTitan ? GLASS : undefined)) { n++; this.labels.take(tag.x, tag.y - 0.02, 0.05, 0.05); tag.id = a.id; tag.elite = tag.star = true; tag.faced = tag.roof = tag.clear = false; tag.kneel = tag.doom = null; tag.name = ''; } };
      if (elite && faced && inTitan) { bare(); if (n >= this.tags.length) continue; tag = this.tags[n]; }
      tag.roof = faced && inTitan;
      if (!tag.roof && (!overhead(look.view, at, faced ? (shouted(w) ? 0.46 : d.boss?.goal ? 0.39 : 0.27) : null, tag, inTitan ? GLASS : undefined)
        || !this.labels.take(tag.x, tag.y - (faced ? 0.06 : a.doomAt === null ? 0.013 : 0.03), faced ? 0.12 : halfWidth(name), faced ? 0.06 : a.doomAt === null ? 0.016 : 0.033))) { if (elite) bare(); continue; }
      n++;
      tag.id = a.id; tag.faced = faced; tag.name = name; tag.elite = elite && !tag.roof; tag.star = false;
      tag.clear = faced && !tag.roof && this.hides(w, look, tag);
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
