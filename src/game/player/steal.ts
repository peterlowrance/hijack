// Hanging on to a titan, tearing its hatch off, throwing the pilot out and
// climbing in. And the same rip on a dead boss, to take one of its parts.
import { looseParts, type LoosePart } from '../boss/loose';
import { gapOf } from '../boss/weak';
import { middle } from '../collision/capsule';
import { takeTitan } from '../core/holder';
import { Content } from '../core/registry';
import { stat } from '../core/stats';
import { give } from '../core/triggers';
import { ticks } from '../core/tuning';
import type { Actor } from '../core/types';
import { add, copy, dist, dot, forward, lerp, norm, scale, set, sub, turn, vec, type Vec } from '../core/vec';
import { eyeOf, out, type World } from '../core/world';
import { Btn, type InputFrame } from '../input';
import { callOff } from '../titan/body';
import { isElite } from '../titan/spawn';
import { reward, startLock, typeLock } from './lock';
import { jumped, refill, setMode, show, toFoot } from './mode';
import { forget, pressed, take } from './press';
import type { Climb, PlayerMode } from './state';
import { grabLoose, stepTear } from './tear';
import { PILOT as P } from './tuning';

const defOf = (t: Actor) => Content.titans.get(t.def);
/** World position of a titan's hatch. */
export const hatchOf = (t: Actor): Vec => add(t.pos, turn(defOf(t).hatch, t.yaw));
const seatOf = (t: Actor): Vec => add(t.pos, turn(defOf(t).seat, t.yaw));
/** Straight out from the hatch, level. */
function outward(t: Actor): Vec {
  const { hatch } = defOf(t), l = Math.hypot(hatch.x, hatch.z) || 1;
  return turn(vec(hatch.x / l, 0, hatch.z / l), t.yaw);
}
/** Where the pilot's feet are while hanging on the hatch. */
export const grip = (t: Actor): Vec => add(add(hatchOf(t), outward(t), P.gripOut), vec(0, -P.gripDown));

/** Only a stunned one, see core/stun.ts. Any other throws you off. Landing on one knee is not being stunned. */
export const canSteal = (w: World, t: Actor): boolean => w.tick < t.kneelUntil && t.act.id !== 'drop';

const canGrab = (w: World, t: Actor): boolean => {
  const { pilot, own } = w.player;
  return t.kind === 'titan' && t.alive && t.team !== pilot.team && !pilot.tow && !(own.avoid === t && w.tick < own.avoidUntil);
};

/** Falling onto the upper half of a titan grabs it, no grapple needed. */
export function bumpTitan(w: World, t: Actor): boolean {
  const { pilot: b } = w.player;
  if (b.grounded || b.vel.y > t.vel.y || b.pos.y < t.pos.y + t.height * 0.4 || !canGrab(w, t)) return false;
  latch(w, t);
  return true;
}

export function latch(w: World, titan: Actor): void {
  const { player: p } = w;
  p.own.slack = sub(p.pilot.pos, grip(titan));
  p.buckUntil = 0;
  p.jumps = 0; p.dashes = 0;
  forget(w, Btn.jump);                                 // jumping off takes a new press
  setMode(w, { k: 'latched', titan, rip: 0, need: ticks(P.rip * stat(p.holder, 'rip.time')), sure: false });
}

/** From the ground it is up over the knee first. The one press does all of it. */
function startClimb(w: World, t: Actor): void {
  const { player: p } = w, m = p.mode, { pos } = p.pilot;
  if (m.k !== 'latched' || !canSteal(w, t) || grip(t).y - pos.y < 1.2) return;
  // Round the outside of it when you start from behind.
  const front = outward(t), from = sub(pos, t.pos), l = Math.hypot(from.x, from.z) || 1, ahead = (from.x * front.x + from.z * front.z) / l, side = from.x * front.z - from.z * front.x < 0 ? -1 : 1;
  const round = ahead < 0.3, x = round ? front.z * side + front.x * 0.3 : front.x + (from.x / l) * 0.7, z = round ? -front.x * side + front.z * 0.3 : front.z + (from.z / l) * 0.7, k = Math.hypot(x, z) || 1;
  m.climb = { since: w.tick, from, knee: vec((x / k) * (t.radius + 0.55), t.height * 0.27, (z / k) * (t.radius + 0.55)) };
  forget(w, Btn.use);
  seize(w, t, m);
  show(w, 'climb', P.climbTicks);
}
/** One tick of it: two leaps, each of them quick off the mark. Returns false once you are at the hatch. */
function climbing(w: World, t: Actor, c: Climb): boolean {
  const { pilot: b } = w.player, age = w.tick - c.since, first = age < P.kneeAt, top = sub(grip(t), t.pos);
  if (age === P.kneeAt) out(w, { t: 'climb', who: b.id, stage: 'knee' });
  if (age >= P.climbTicks) { out(w, { t: 'climb', who: b.id, stage: 'hatch' }); return false; }
  const u = first ? age / P.kneeAt : (age - P.kneeAt) / (P.climbTicks - P.kneeAt), k = 1 - (1 - u) ** 2, a = first ? c.from : c.knee, z = first ? c.knee : top;
  set(b.pos, add(add(t.pos, lerp(a, z, k)), vec(0, Math.sin(Math.PI * u) * (first ? 0.55 : 0.35))));
  set(b.vel, t.vel);
  return true;
}

/** What E would do on foot: climb on, start on a part of a wreck, or grab a loose one of a living boss. Of several parts it is the one looked at. */
export type Reach = { titan: Actor } | { boss: Actor; part: string; at: Vec } | { loose: LoosePart };
export function inReach(w: World): Reach | null {
  const other = beside(w), loose = looseBeside(w);
  if (!loose || !other) return loose ? { loose } : other;
  return 'titan' in other && faced(w, hatchOf(other.titan)) > faced(w, loose.at) ? other : { loose };
}
const faced = (w: World, at: Vec): number => { const { pilot } = w.player; return dot(norm(sub(at, eyeOf(pilot))), forward(pilot.yaw, pilot.pitch)); };

/** Parts that hang loose and that you may grab: just off one, it takes a moment. */
export const grabbable = (w: World): LoosePart[] => { const { own } = w.player; return looseParts(w).filter((l) => !(own.avoid === l.boss && w.tick < own.avoidUntil)); };
function looseBeside(w: World): LoosePart | null {
  const me = middle(w.player.pilot);
  let found: LoosePart | null = null, best = -Infinity;
  for (const l of grabbable(w)) {
    // The part itself may be up against a wall.
    if (gapOf(l.boss, l.point.at[l.spot], me) > P.tearReach || !(w.solids.clear(me, l.at) || w.solids.clear(me, middle(l.boss)))) continue;
    const f = faced(w, l.at);
    if (f > best) { best = f; found = l; }
  }
  return found;
}
function beside(w: World): Exclude<Reach, { loose: LoosePart }> | null {
  const { pilot } = w.player, me = middle(pilot);
  for (const a of w.actors) {
    let found: Part | null = null, best = -Infinity;
    if (a.boss?.wreck) for (const { part, at } of a.boss.wreck) {
      const f = faced(w, at);
      if (dist(me, at) <= P.partReach && f > best) { best = f; found = { boss: a, part, at }; }
    }
    if (found) return found;
    if (!canGrab(w, a)) continue;
    // A stunned titan can be climbed from the ground, if nothing is in between.
    const near = canSteal(w, a) && Math.hypot(a.pos.x - me.x, a.pos.z - me.z) <= a.radius + P.climbReach && Math.abs(a.pos.y - pilot.pos.y) < a.height * 0.6 && w.solids.clear(me, add(a.pos, vec(0, a.height * 0.5)));
    if (near || dist(me, hatchOf(a)) <= P.reach) return { titan: a };
  }
  return null;
}

/** On foot: E next to something that can be ripped. Leaves the press alone when there is nothing, so a door or a gun can have it. */
export function startRip(w: World): boolean {
  if (!pressed(w, Btn.use, P.buffer) || w.player.pilot.status.has('frozen')) return false;
  const to = inReach(w);
  if (!to) return false;
  if ('titan' in to) {
    latch(w, to.titan);                                // the press stays, and starts the rip next tick
    startClimb(w, to.titan);
  }
  else if ('loose' in to) grabLoose(w, to.loose);
  else grabPart(w, to);
  return true;
}
type Part = Extract<Reach, { boss: Actor }>;
function grabPart(w: World, to: Part): void {
  forget(w, Btn.use);
  setMode(w, { k: 'ripPart', boss: to.boss, part: to.part, at: copy(to.at), rip: 0, need: ticks(P.ripPart * stat(w.player.holder, 'rip.time')), point: null, spot: 0, turn: 0, lock: null });
}
/** The grapple pulled us to a boss part: hang on to it, so it can be ripped however high it is. */
export function hangOnPart(w: World): boolean {
  const to = inReach(w);
  if (!to || !('boss' in to)) return false;
  grabPart(w, to);
  return true;
}

export function stepLatched(w: World, f: InputFrame): void {
  const { player: p } = w, { pilot: b, own } = p, m = p.mode;
  if (m.k !== 'latched') return;
  const t = m.titan;
  b.tow = null;                                        // both hands are on the titan
  if (!t.alive || t.team === b.team) { b.vel = add(t.vel, vec(0, P.climbHop)); offTheWall(w, t); return toFoot(w); }
  if (m.climb) {
    if (climbing(w, t, m.climb)) return;
    m.climb = null; own.slack = vec();
  }
  own.slack = scale(own.slack, 0.7);
  set(b.pos, add(grip(t), own.slack));
  set(b.vel, t.vel);
  if (take(w, Btn.jump, P.buffer)) return kickClear(w, t);

  if (!m.sure && !canSteal(w, t)) {
    if (!p.buckUntil) { p.buckUntil = w.tick + P.buckTicks; show(w, 'buck', P.buckTicks); }
    if (w.tick >= p.buckUntil) throwOff(w, t);
    return;
  }
  p.buckUntil = 0;
  if (isElite(t) && !m.lock?.openAt) {
    forget(w, Btn.use);                                // nothing to rip before the password is in
    const done = typeLock(w, f, t, (m.lock ??= startLock(w, t)));
    if (done === 'late') throwOff(w, t, P.lateThrow);
    if (done !== 'open') return;
    m.sure = false;
  }
  const tapped = take(w, Btn.use, P.jumpBuffer) || !!m.lock;
  if (!m.sure && !tapped && !(f.held & Btn.use)) return;   // letting go only pauses it
  if (!m.sure) seize(w, t, m);
  if (m.rip === 0) {
    t.titan.hatch = 'ripping';
    out(w, { t: 'hatch', titan: t.id, stage: 'ripping', ticks: m.need });
    show(w, 'rip', m.need);
  }
  if (++m.rip < m.need) return;
  board(w, t);
}

/** From the first pull it is yours: it cannot get up, blow up or be shot from under you, and nobody can hurt you. */
function seize(w: World, t: Actor, m: Extract<PlayerMode, { k: 'latched' }>): void {
  const { pilot } = w.player, end = w.tick + Math.max(0, m.need - m.rip) + (m.climb ? P.climbTicks : 0) + 2;
  m.sure = true;
  t.kneelUntil = Math.max(t.kneelUntil, end);
  t.safeUntil = Math.max(t.safeUntil, end);
  pilot.safeUntil = Math.max(pilot.safeUntil, end);
  if (t.doomAt !== null) t.doomAt = Math.max(t.doomAt, end + 1);
}

/**
 * With its face against a wall, a titan holds you inside that wall, and letting
 * go there could leave you on the far side. This puts you back above it, or
 * inside its outline under a low roof. True if it had to.
 */
export function offTheWall(w: World, t: Actor): boolean {
  const { pilot: b } = w.player, chest = add(t.pos, vec(0, t.height * 0.7)), top = add(t.pos, vec(0, t.height + 0.1));
  if (w.solids.clear(chest, middle(b)) && w.solids.clear(chest, b.pos)) return false;
  set(b.pos, w.solids.clear(chest, add(top, vec(0, P.tall))) ? top : chest);
  return true;
}

/** Jump off a titan, away from the hatch, or back over its shoulders when there is a wall there. */
function kickClear(w: World, t: Actor): void {
  const { player: p } = w, { pilot: b, own } = p;
  b.vel = add(add(t.vel, outward(t), offTheWall(w, t) ? -6 : 6), vec(0, P.jump));
  t.titan.hatch = 'closed';
  own.avoid = t; own.avoidUntil = w.tick + P.regrip;
  jumped(w, 'jump');
  toFoot(w);
}

/** It is still up, or you were too slow, and it shakes you off its back. */
function throwOff(w: World, t: Actor, hard = 1): void {
  const { player: p } = w, { pilot: b, own } = p, away = offTheWall(w, t) ? -1 : 1;
  b.vel = add(add(t.vel, outward(t), P.buckOut * hard * away), vec(0, P.buckUp * hard));
  p.buckUntil = 0;
  // One about to blow waits until you are clear of it.
  if (t.doomAt !== null) t.doomAt = Math.max(t.doomAt, w.tick + P.tossTicks);
  own.avoid = t; own.avoidUntil = w.tick + P.buckRest;
  show(w, 'tossed', P.tossTicks);
  out(w, { t: 'shrugged', titan: t.id });
  toFoot(w);
}

function board(w: World, t: Actor): void {
  const { player: p } = w, { pilot, own } = p;
  if (p.mode.k === 'latched' && p.mode.lock) reward(w, t);
  t.titan.hatch = 'open';
  out(w, { t: 'hatch', titan: t.id, stage: 'open' });
  takeTitan(w, t);
  callOff(t);
  // What was asked of the last titan says nothing about this one.
  own.asked = {}; own.early.length = 0; own.spaceDown = false;
  t.safeUntil = Math.max(t.safeUntil, w.tick + P.boardTicks);
  if (t.doomAt !== null) t.doomAt = Math.max(t.doomAt, w.tick + P.boardTicks + ticks(P.lastLegs));
  pilot.tow = null;
  refill(w);
  own.slack = sub(pilot.pos, seatOf(t));
  show(w, 'board', P.boardTicks);
  setMode(w, { k: 'boarding', titan: t, since: w.tick });
}

export function stepBoarding(w: World): void {
  const { player: p } = w, m = p.mode;
  if (m.k !== 'boarding') return;
  const age = w.tick - m.since, t = m.titan;
  if (age === P.throwAt) out(w, { t: 'hatch', titan: t.id, stage: 'thrown' });
  sit(w, t, 1 - age / P.boardTicks);
  if (age < P.boardTicks) return;
  t.titan.hatch = 'closed';
  setMode(w, { k: 'titan', titan: t, code: null });
}

/** The pilot goes wherever the seat goes. `slack` is how much of the climb in is left. */
export function sit(w: World, t: Actor, slack = 0): void {
  const { pilot, own } = w.player;
  set(pilot.pos, slack > 0 ? add(seatOf(t), own.slack, slack) : seatOf(t));
  set(pilot.vel, t.vel);
}

export function stepRipPart(w: World, f: InputFrame): void {
  const { player: p } = w, { pilot: b } = p, m = p.mode;
  if (m.k !== 'ripPart') return;
  if (m.point) return stepTear(w, f, m);
  const away = sub(middle(b), m.at), l = Math.hypot(away.x, away.z) || 1;
  // Pull in to arm's length and hang there.
  const hold = vec(m.at.x + (away.x / l) * 1.1, m.at.y - 1.1, m.at.z + (away.z / l) * 1.1);
  if (w.solids.clear(middle(b), add(hold, vec(0, 0.9)))) set(b.pos, lerp(b.pos, hold, 0.2));
  b.vel = vec();
  if (take(w, Btn.jump, P.buffer) || !m.boss.boss.wreck.length) return hopOff(w, away, l);
  if (!(f.held & Btn.use) && m.need > 0) return;
  if (m.rip === 0) show(w, 'rip', m.need);
  if (++m.rip < m.need) return;
  const def = Content.parts.get(m.part);
  give(p.holder, def);
  // One piece only: the others go dark.
  m.boss.boss.wreck = [];
  out(w, { t: 'partRipped', part: def.id, slot: def.slot });
  hopOff(w, away, l);
}
function hopOff(w: World, away: Vec, l: number): void {
  w.player.pilot.vel = vec((away.x / l) * 4, 6, (away.z / l) * 4);
  toFoot(w);
}
