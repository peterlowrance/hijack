// The boss shows itself on the way: the real body with this run's parts on it, but its own brain is not at home.
// It counts as a friend and has nothing that could be hit, so no shot, hook or shove ever finds it.
// There is one body for all its scenes. A scene that is due ends the one before it.
import { setAct } from '../boss/brain';
import { equip } from '../boss/wake';
import { Content } from '../core/registry';
import { own } from '../core/triggers';
import { TICK_RATE, ticks } from '../core/tuning';
import type { Actor, CameoAct, CameoDef, PartDef } from '../core/types';
import { Verbs } from '../core/verbs';
import { copy, set, sub, vec, yawOf, type Vec } from '../core/vec';
import type { BossId } from '../core/vocab';
import { out, spawn, type World } from '../core/world';
import type { Cameo, Sprint } from './state';

type Does<K extends CameoAct['k']> = Extract<CameoAct, { k: K }>;
type Sting = (amount: number) => void;

export const CAMEO = {
  /** Seconds from the circle until its fists come down, how wide that is, what it costs, and how long before the next. */
  warn: 1.2, radius: 4.5, hurts: 10, rest: 2.6,
  /** Seconds it leaves a newcomer alone. */
  grace: 3.4,
  /** It lets go of you, and is out of sight again. */
  lingers: 0.9, sinks: 1.4,
  /** Longest a blow at something else is on its way, and the fastest it keeps level with you, in metres a second. */
  swing: 1.1, keeps: 30,
  /** Its work done, it goes for whoever is this near, in metres seen from above, once they have stood about for so many seconds. */
  hunts: 30, idles: 1.6,
} as const;
/** The moments the blow lands in 'pound' and in 'swing', as shares of the whole act. */
const LANDS = 0.6, SWING = 0.75;
/** Radians a second it turns to keep its eyes on you. */
const TURNS = 2.4;

export function newCameos(w: World, defs: readonly CameoDef[], id: BossId, parts: readonly string[]): Cameo[] {
  if (!defs.length) return [];
  const { hp } = Content.bosses.get(id), [first] = defs;
  const a = spawn(w, { kind: 'boss', def: id, team: 'player', at: first.from, hp, volumes: [], yaw: first.yaw, fitted: parts.map((p) => own(Content.upgrades.get(p) as PartDef)) });
  equip(w, a);
  a.safeUntil = Infinity;
  face(a, first.yaw);
  const line = { to: copy(first.from), speed: 0, stopAt: Infinity, until: 0 };
  return defs.map((def) => ({
    def, who: a.id, line, from: null, until: null, over: false, slam: copy(def.to), slamAt: null, readyAt: Infinity, swung: false, level: null,
    blows: def.does.k === 'works' ? def.does.blows.map(() => null) : [],
  }));
}

/** `sting` takes health from the player, but never the last of it. */
export function stepCameos(w: World, s: Sprint, sting: Sting): void {
  const { cameos } = s, a = cameos.length ? w.actors.find((x) => x.id === cameos[0].who) : null;
  if (!a) return;
  a.vel.x = a.vel.y = a.vel.z = 0;
  a.grounded = true;
  // Whoever moves titans leaves a body on a line alone.
  cameos[0].line.until = w.tick + 1;
  a.tow = cameos[0].line;
  let n = cameos.findIndex((c) => !c.over);
  if (n < 0) return;
  for (; n + 1 < cameos.length && s.reached >= cameos[n + 1].def.on; n++) cameos[n].over = true;
  const c = cameos[n];
  if (c.from === null) {
    set(a.pos, c.def.from);
    face(a, c.def.yaw);
    if (s.reached < c.def.on) return;
    c.from = w.tick + ticks(c.def.wait); c.readyAt = c.from + ticks(CAMEO.grace);
  }
  if (w.tick >= c.from) play(w, s, a, c, n, sting);
  // Once it is over it waits where the next scene begins, or where the last one did.
  if (c.over) set(a.pos, (cameos[n + 1] ?? c).def.from);
}

/** One tick of a scene. */
function play(w: World, s: Sprint, a: Actor, c: Cameo, n: number, sting: Sting): void {
  const { def } = c, tell = (stage: 'enters' | 'aims' | 'slams' | 'swings' | 'leaves', at: Vec): void => out(w, { t: 'cameo', who: a.id, scene: n, stage, at: copy(at) });
  if (w.tick === c.from) { if (def.rises && !def.quiet) tell('enters', def.to); enters(w, s, a, c); }
  if (c.until === null && s.reached >= def.past) c.until = w.tick + ticks(CAMEO.lingers);
  watch(a, w.player.pilot.pos);
  if (def.does.k === 'blocks') blocks(w, s, a, c, def.does, tell, sting);
  else if (def.does.k === 'works') works(w, s, a, c, def.does, tell, sting);
  else if (def.does.k === 'beside') beside(w, s, a, c, def.does);
  else if (w.tick === c.slamAt) { c.slamAt = null; land(w, c, def.does.radius, tell, sting); }

  const up = def.rises ? Math.min(1, (w.tick - c.from) / ticks(def.rises)) : 1, down = c.until === null ? 0 : Math.max(0, (w.tick - c.until) / ticks(CAMEO.sinks));
  if (w.tick === c.until) tell('leaves', a.pos);
  const k = Math.max(0, 1 - (1 - up) ** 2 - down * down);
  a.pos.x = c.level ?? def.from.x + (def.to.x - def.from.x) * k;
  a.pos.y = def.from.y + (def.to.y - def.from.y) * k;
  a.pos.z = def.from.z + (def.to.z - def.from.z) * k;
  if (down >= 1) c.over = true;
}

function enters(w: World, s: Sprint, a: Actor, c: Cameo): void {
  const { def } = c, { does } = def;
  if (does.k === 'blocks') {
    // Up it comes, and both fists go into the edge of the deck.
    c.slam.x = does.edge - 2.5; c.slam.y = 0; c.slam.z = def.to.z;
    strike(w, a, c, def.rises + 0.6);
  } else if (does.k === 'steps') {
    set(c.slam, does.at);
    c.slamAt = w.tick + ticks(def.rises);
    setAct(w, a, 'stomp', def.rises);
    warn(w, s, c.slam, does.radius, def.rises);
  }
}

function face(a: Actor, yaw: number): void {
  a.yaw = a.titan.legYaw = a.titan.torsoYaw = a.intent.yaw = yaw;
}
function watch(a: Actor, at: Vec): void {
  const want = yawOf(sub(at, a.pos)), off = Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw)), most = TURNS / TICK_RATE;
  face(a, a.yaw + Math.max(-most, Math.min(most, off)));
}

function strike(w: World, a: Actor, c: Cameo, seconds: number): void {
  c.slamAt = w.tick + ticks(seconds);
  setAct(w, a, 'pound', seconds / LANDS);
}
const warn = (w: World, s: Sprint, at: Vec, radius: number, seconds: number): void =>
  new Verbs(w, s.hazards.nature, { cause: null, action: null, element: null, source: 'cameo' }).mark(at, radius, seconds);

type Tell = (stage: 'aims' | 'slams' | 'swings', at: Vec) => void;
function land(w: World, { slam }: Cameo, radius: number, tell: Tell, sting: Sting): void {
  const { pilot } = w.player;
  tell('slams', slam);
  if (pilot.alive && pilot.grounded && Math.hypot(pilot.pos.x - slam.x, pilot.pos.z - slam.z) < radius) sting(CAMEO.hurts);
}

function blocks(w: World, s: Sprint, a: Actor, c: Cameo, does: Does<'blocks'>, tell: Tell, sting: Sting): void {
  const { pilot, mode } = w.player, { pos } = pilot, short = does.edge - pos.x;
  if (w.tick === c.slamAt) { c.slamAt = null; land(w, c, CAMEO.radius, tell, sting); }
  if (c.until !== null || !pilot.alive) return;
  if (pilot.grounded) c.swung = false;
  // Past its chest on the line: it swings, and it is always just too late.
  if (!c.swung && !pilot.grounded && (short < 0 || (mode.k === 'hooked' && short < does.reach))) {
    c.swung = true; c.slamAt = null;
    setAct(w, a, 'swing', SWING);
    tell('swings', a.pos);
    return;
  }
  if (c.slamAt !== null || w.tick < c.readyAt || !pilot.grounded || short < 0 || short > does.reach) return;
  aims(w, s, a, c, vec(Math.min(pos.x, does.edge - 1.5), pos.y, pos.z), tell);
}
/** A circle there, and a moment later its fists. */
function aims(w: World, s: Sprint, a: Actor, c: Cameo, at: Vec, tell: Tell): void {
  set(c.slam, at);
  c.readyAt = w.tick + ticks(CAMEO.warn + CAMEO.rest);
  strike(w, a, c, CAMEO.warn);
  warn(w, s, c.slam, CAMEO.radius, CAMEO.warn);
  tell('aims', c.slam);
}

/** Busy with something else, until the last blow has landed: then it turns round, and whoever still stands about has its fists come down on them. */
function works(w: World, s: Sprint, a: Actor, c: Cameo, does: Does<'works'>, tell: Tell, sting: Sting): void {
  does.blows.forEach(({ on, wait }, i) => { if (c.blows[i] === null && s.reached >= on) c.blows[i] = w.tick + ticks(wait); });
  const { pos, grounded } = w.player.pilot, last = c.blows.reduce((most, at) => (at === null ? Infinity : Math.max(most, at)), 0);
  if (w.tick <= last) face(a, yawOf(sub(does.at, a.pos)));
  if (c.blows.includes(w.tick)) { c.slamAt = null; tell('slams', does.at); }
  if (w.tick === c.slamAt) { c.slamAt = null; land(w, c, CAMEO.radius, tell, sting); }
  if (w.tick > last) {
    if (c.slamAt === null && c.until === null && grounded && w.tick >= c.readyAt && w.tick - Math.max(last, s.stands.since) > ticks(CAMEO.idles) && Math.hypot(pos.x - a.pos.x, pos.z - a.pos.z) < CAMEO.hunts) aims(w, s, a, c, pos, tell);
    return;
  }
  if (c.slamAt !== null) return;
  const next = c.blows.reduce<number>((least, at) => (at !== null && at > w.tick ? Math.min(least, at) : least), Infinity);
  if (next - w.tick <= ticks(CAMEO.swing)) strike(w, a, c, (next - w.tick) / TICK_RATE);
}

/** Keeps level with the player, and throws whatever strikes there are. */
function beside(w: World, s: Sprint, a: Actor, c: Cameo, does: Does<'beside'>): void {
  const want = w.player.pilot.pos.x + does.ahead, most = CAMEO.keeps / TICK_RATE;
  c.level = c.level === null ? want : c.level + Math.max(-most, Math.min(most, (want - c.level) * 0.08));
  for (const k of s.strikes) for (const hit of k.live) if (hit.markedAt === w.tick) setAct(w, a, 'pound', k.def.warn / LANDS);
}
