// Runs the stretch before a boss: how far you are, what moves, where you come back to when you fall.
// It costs a little health at worst. Nothing here can kill, lock you in or make you wait: not the place, and not its guards (`TUNING.leaves`).
// How to write one: the top of src/game/content/sprints/refinery.boilover.ts.
import { addTrooper } from '../director/arrivals';
import { newHazards, stepHazards } from '../director/hazards';
import { stat } from '../core/stats';
import { resetBuild } from '../core/triggers';
import { ticks, TUNING } from '../core/tuning';
import type { SprintDef } from '../core/types';
import { copy, dist, set, sub, vec, yawOf, type Vec } from '../core/vec';
import type { BossId } from '../core/vocab';
import { out, type World } from '../core/world';
import { teleport } from '../collision/capsule';
import { enter, interrupt } from '../enemies/think';
import { hurtPilot } from '../player/exit';
import { refill, stopMoves, toFoot } from '../player/mode';
import { newCameos, stepCameos } from './cameo';
import { newChase, stepChase, swallowed } from './chase';
import { newPiece, stepPiece } from './pieces';
import type { Sprint, SprintPlan } from './state';
import { newStrikes, stepStrikes } from './strikes';

export { poseOf, newPose } from './pieces';
export { rideAt, newRide, type RideNow } from './ride';
export type { Sprint, SprintPlan } from './state';

export const SPRINT = {
  /** How close counts as having got there, in metres; the same for flying past the next one a little to the side. */
  near: 5, beside: 15,
  /** And how far under or over it, so that the storey below does not count. */
  under: 2.5, over: 7,
  /** This far under the way, with no floor below, is a fall. */
  deep: 5,
  fallHurts: 10, hitHurts: 10,
  /** Seconds of safety after a fall, and falls at one spot until you are set down on the far side of it. */
  safe: 1.5, tries: 3,
  /** Seconds back on your feet before they carry you again, or whoever still holds W would run straight off once more; and seconds in which another fall is free. */
  dazed: 0.45, free: 3,
  /** Moving about within so many metres is standing still. */
  about: 6,
  /** A guard notices you from here. Once you are past, only from there. */
  notices: 34, behind: 10,
  /** How close you have to come to a health pickup. */
  reach: 1.8,
} as const;
const DOWN = vec(0, -1, 0);

/** Fills it. Call once, after the player's build is in place and before the first tick. */
export function startSprint(w: World, def: SprintDef, plan: SprintPlan, boss: { id: BossId; parts: readonly string[] }): Sprint {
  const { pilot, holder } = w.player;
  const s: Sprint = {
    id: def.id, name: def.name, goal: def.goal, boss: boss.id, ways: plan.ways, startedAt: w.tick, reached: 0, progress: 0, doneAt: null, falls: 0, stumbles: 0, fellAt: -1, stands: { at: copy(pilot.pos), since: w.tick },
    pieces: plan.pieces.map((p) => newPiece(w, p)),
    health: plan.health.map((h) => ({ ...h, taken: false })), cameos: newCameos(w, plan.cameos, boss.id, boss.parts), strikes: plan.strikes.map(newStrikes),
    ride: plan.ride && { def: plan.ride, from: null, lastFrom: null, hitsAt: null }, guards: [],
    hazards: newHazards(w), chase: plan.chase && newChase(w, plan.chase, plan.arena),
  };
  w.sprint = s;
  resetBuild(holder);
  pilot.yaw = pilot.intent.yaw = yawOf(sub(plan.ways[1]?.at ?? vec(), pilot.pos));
  for (const g of plan.guards) {
    const who = addTrooper(w, { def: g.id, at: g.at });
    if (!who) continue;
    const far = plan.ways.map((p) => dist(p.at, g.at));
    s.guards.push({ who, start: who.troop.state, post: far.indexOf(Math.min(...far)), awake: false });
    // A state no brain knows: it stands where it is.
    who.troop.state = 'idle';
  }
  return s;
}

export function stepSprint(w: World): void {
  const s = w.sprint;
  if (!s) return;
  const { pilot } = w.player;
  stepHazards(w, s.hazards);
  if (s.fellAt === w.tick - 1) pilot.safeUntil = Math.max(pilot.safeUntil, w.tick + ticks(SPRINT.safe));
  if (pilot.alive) {
    if (fallen(w, s)) setBack(w, s);
    else if (s.doneAt === null) follow(w, s);
    pickUp(w, s);
    wake(w, s);
  }
  if (s.falls && w.tick - s.fellAt < ticks(SPRINT.dazed)) pilot.vel.x = pilot.vel.z = 0;
  if (dist(pilot.pos, s.stands.at) > SPRINT.about) { set(s.stands.at, pilot.pos); s.stands.since = w.tick; }
  const to = Math.min(s.reached + 1, s.ways.length - 1), ahead = sub(s.ways[to].at, s.ways[to - 1].at);
  for (const p of s.pieces) {
    stepPiece(w, p, s.reached >= p.def.on, ahead, () => hurt(w, SPRINT.hitHurts));
    if (s.reached >= p.def.until && p.solid !== null && p.goneAt === null) { p.goneAt = w.tick; w.solids.remove(p.solid); }
  }
  const sting = (amount: number): void => hurt(w, amount);
  stepStrikes(w, s, sting);
  stepCameos(w, s, sting);
  stepChase(w, s, sting);
  stepRide(w, s);
}

// ---------- the way ----------

function follow(w: World, s: Sprint): void {
  const { pos } = w.player.pilot;
  for (let i = s.ways.length - 1; i > s.reached; i--) {
    if (!there(s, i, pos)) continue;
    arriveAt(w, s, i);
    break;
  }
  s.progress = Math.max(s.progress, along(s, pos));
}

/** Close enough to a way point; for the next one, past it a few metres to the side is as good. */
function there(s: Sprint, i: number, pos: Vec): boolean {
  const { at } = s.ways[i], x = pos.x - at.x, z = pos.z - at.z, d = Math.hypot(x, z);
  if (pos.y < at.y - SPRINT.under || pos.y > at.y + SPRINT.over) return false;
  if (d <= SPRINT.near) return true;
  const { at: from } = s.ways[i - 1];
  return i === s.reached + 1 && d <= SPRINT.beside && x * (at.x - from.x) + z * (at.z - from.z) > 0;
}

function arriveAt(w: World, s: Sprint, i: number): void {
  s.reached = i; s.stumbles = 0;
  out(w, { t: 'way', n: i, of: s.ways.length - 1, at: copy(s.ways[i].at) });
  if (i < s.ways.length - 1) return;
  s.doneAt = w.tick; s.progress = 1;
  w.player.pilot.safeUntil = Infinity;
  out(w, { t: 'sprintDone' });
}

/** Share of the whole way that lies behind somebody standing here. */
function along({ ways, reached }: Sprint, pos: Vec): number {
  let all = 0, done = 0;
  for (let i = 1; i < ways.length; i++) {
    const long = dist(ways[i - 1].at, ways[i].at);
    if (i <= reached) done += long;
    else if (i === reached + 1) done += Math.max(0, long - dist(pos, ways[i].at));
    all += long;
  }
  return all ? Math.min(1, done / all) : 1;
}

// ---------- falling ----------

/** Below the way with nothing under them, or in what comes up from below. Whoever hangs on a line is not lost yet. */
function fallen(w: World, { ways, reached, chase }: Sprint): boolean {
  if (swallowed(chase, w.player.pilot.pos)) { out(w, { t: 'chase', stage: 'swallows', at: copy(w.player.pilot.pos) }); return true; }
  const { pilot, mode } = w.player, here = ways[reached].at.y, next = ways[Math.min(reached + 1, ways.length - 1)].at.y;
  const low = Math.min(here, next) - SPRINT.deep, { y } = pilot.pos;
  if (y >= low || pilot.grounded) return false;
  return y < low - SPRINT.deep * 2 || (mode.k !== 'hooked' && !w.solids.ray(pilot.pos, DOWN, 40));
}

/** Back on the last firm ground of the way, a little worse for it. After a few tries at one spot, on the far side. */
function setBack(w: World, s: Sprint): void {
  const { pilot, own } = w.player;
  if (!s.falls || w.tick - s.fellAt > ticks(SPRINT.free)) hurt(w, SPRINT.fallHurts);
  s.falls++; s.stumbles++;
  s.fellAt = w.tick;
  let i = s.reached;
  const far = s.stumbles < SPRINT.tries ? -1 : s.ways.findIndex((p, n) => n > i && p.firm);
  if (far > 0) arriveAt(w, s, i = far);
  while (i > 0 && !s.ways[i].firm) i--;
  teleport(pilot, s.ways[i].at);
  set(own.firm, pilot.pos);
  set(s.stands.at, pilot.pos); s.stands.since = w.tick;
  set(pilot.vel, vec());
  pilot.tow = null; w.player.glory = null;
  stopMoves(w); toFoot(w); refill(w);
  out(w, { t: 'fell', at: copy(pilot.pos), over: far > 0 });
}

/** The place itself hurts by whole numbers, whatever the mode and the build make of other blows. */
function hurt(w: World, amount: number): void {
  const { pilot, holder } = w.player, most = Math.min(amount, pilot.hp - TUNING.leaves);
  if (most <= 0) return;
  if (pilot.safeUntil < Infinity) pilot.safeUntil = Math.min(pilot.safeUntil, w.tick);
  hurtPilot(w, most / (stat(holder, 'taken') * stat(holder, 'pilot.taken')));
}

// ---------- everything else ----------

function pickUp(w: World, s: Sprint): void {
  const { pilot } = w.player;
  if (pilot.hp >= pilot.maxHp) return;
  for (const h of s.health) {
    if (h.taken || dist(pilot.pos, h.at) > SPRINT.reach) continue;
    h.taken = true;
    const amount = Math.min(h.amount, pilot.maxHp - pilot.hp);
    pilot.hp += amount;
    out(w, { t: 'pickup', at: copy(h.at), amount });
  }
}

/** Guards stand still until you come near or shoot at them, and let you go once you are past: nobody is shot in the back on a wall. */
function wake(w: World, s: Sprint): void {
  const { pos } = w.player.pilot;
  for (const g of s.guards) {
    const { who } = g;
    if (!who.alive) continue;
    const d = dist(who.pos, pos), up = s.reached > g.post + 1 ? d < SPRINT.behind : g.awake || d < SPRINT.notices || who.hp < who.maxHp;
    if (up === g.awake) continue;
    g.awake = up;
    if (up) enter(w, who, g.start); else interrupt(w, who, 'idle');
  }
}

function stepRide(w: World, { ride: r, reached }: Sprint): void {
  if (!r) return;
  const { slide, on, wait, end } = r.def;
  if (r.from === null && reached >= on) r.from = w.tick + ticks(wait);
  if (end && r.lastFrom === null && reached >= end.last.on) { r.lastFrom = Math.max(w.tick, r.from); r.hitsAt = r.lastFrom + ticks(end.last.seconds); }
  if (slide && w.tick === r.from) out(w, { t: 'ride', stage: 'slides' });
  if (slide && r.from !== null && w.tick === r.from + ticks(slide.seconds)) out(w, { t: 'ride', stage: 'splash' });
  if (w.tick === r.hitsAt) out(w, { t: 'ride', stage: 'hits' });
}
