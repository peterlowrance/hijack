// What drives the player on: the place comes apart behind them, or something rises below. It looks deadly and is not:
// it stays short of the last way point they reached, so there is always firm ground to come back to, and it stings but never kills.
import { destroy, hurtSolid } from '../core/damage';
import { TICK_RATE, ticks } from '../core/tuning';
import type { ArenaLayout, ChaseDef } from '../core/types';
import { dist, vec, type Vec } from '../core/vec';
import { out, type World } from '../core/world';
import type { Chase, Sprint } from './state';

/** What goes. Walls and houses stand on something else, so they stay; a train takes everything on it along. */
export const FALLS: ReadonlySet<string> = new Set(['floor', 'ramp', 'footing', 'rail', 'platform', 'walkway', 'wagon', 'load', 'billboard', 'express']);
/** In metres on its own axis. */
export const CHASE = {
  along: {
    /** It stops this far short of the last way point, and starts to hurry once it is this far behind the player. */
    short: 7, far: 13,
    /** How much faster for each metre further. */
    hurry: 1.6,
    /** Closer than this for so many seconds, and it stings. */
    near: 9,
  },
  below: { short: 4, far: 7, hurry: 0.9, near: 5 },
  patience: 2.5, hurts: 6,
  /** The closest gunfire comes to somebody who stands about, in metres. */
  heels: 5,
  /** What rises boils up over the floor instead: seconds up, there and down again, how far over the feet, and what it costs. You see it come. */
  surge: { up: 1.1, stays: 0.5, down: 1.2, over: 0.7, hurts: 10 },
  /** Seconds between two blasts along the outside, a little ahead of whoever runs, and how far out. They hurt nobody. */
  blasts: 1.2, out: 1.6,
} as const;
const PUSH = vec(0, -6, 0);
/** How far a place is on the axis of this chase. */
const reachOf = ({ way }: ChaseDef, at: Vec): number => (way === 'along' ? at.x : at.y);

export function newChase(w: World, def: ChaseDef, { looks }: ArenaLayout): Chase {
  const goes = def.holds ? [] : w.solids.solids.slice(0, looks.length).filter((s, i) => FALLS.has(looks[i]) || s.hp !== undefined)
    // A deck goes once it has been passed, a walkway once it is wet.
    .map((s) => ({ solid: s.id, end: def.way === 'along' ? s.max.x : s.c.y, breaks: s.hp !== undefined, goneAt: null })).filter((g) => g.end <= def.to);
  return { def, from: null, at: def.from, share: 0, close: 0, goesOn: [], surgedAt: null, peak: 0, surge: 0, goes: goes.sort((a, b) => a.end - b.end) };
}

/** Is somebody here already under what rises? */
export const swallowed = (c: Chase | null, at: Vec): boolean => c?.def.way === 'below' && c.from !== null && at.y < c.at;

export function stepChase(w: World, s: Sprint, sting: (amount: number) => void): void {
  const { chase: c } = s;
  if (!c) return;
  const { def } = c, { pilot } = w.player, { short, far, hurry, near } = CHASE[def.way];
  if (c.from === null) { if (s.reached < def.on) return; c.from = w.tick + ticks(def.wait); }
  if (w.tick < c.from) return;
  if (w.tick === c.from) out(w, { t: 'chase', stage: 'starts', at: def.way === 'along' ? vec(c.at) : vec(pilot.pos.x, c.at, pilot.pos.z) });
  let firm = s.reached;
  while (firm > 0 && !s.ways[firm].firm) firm--;
  const me = reachOf(def, pilot.pos), speed = def.speed + Math.max(0, me - c.at - far) * hurry;
  const next = Math.min(c.at + speed / TICK_RATE, Math.max(c.at, stopOf(w, s, c)));
  // Gunfire takes no floor away, so it may come up to anybody's heels, and begins again further back once they have been put back.
  c.at = def.holds ? Math.min(def.to, me - CHASE.heels, next) : Math.max(c.at, Math.min(def.to, reachOf(def, s.ways[firm].at) - short, next));
  c.share = shareAt(s, c);
  for (const g of c.goes) {
    if (g.end > c.at) break;
    if (g.goneAt === null) { g.goneAt = w.tick; drop(w, g.solid); }
  }
  // Whatever has come down on the way goes with it, and so does anybody still there.
  if (!def.holds) for (const p of s.pieces) if (p.solid !== null && p.restsAt !== null && p.goneAt === null && (def.way === 'along' ? p.def.to.at.x + p.def.size.x / 2 : p.def.to.at.y) < c.at) { p.goneAt = w.tick; w.solids.remove(p.solid); }
  for (const a of w.actors) if (a.troop && a.alive && reachOf(def, a.pos) < c.at + c.surge) destroy(w, a, s.hazards.nature);
  const beat = w.tick - c.from, n = beat / ticks(CHASE.blasts);
  if (beat && Number.isInteger(n) && c.at < def.to && c.at < stopOf(w, s, c)) out(w, { t: 'chase', stage: 'blasts', at: blastAt(s, c, pilot.pos, n) });
  if (def.holds) return;
  if (c.surgedAt !== null) { surge(w, c, sting); return; }
  // Where it ends it is over, and whoever stands there has got away.
  c.close = pilot.alive && c.at < def.to && c.at < stopOf(w, s, c) && me - c.at < near ? c.close + 1 : 0;
  if (c.close < ticks(CHASE.patience) || s.doneAt !== null) return;
  c.close = 0;
  if (def.way === 'below') {
    c.surgedAt = w.tick; c.peak = Math.max(0, me - c.at) + CHASE.surge.over;
    out(w, { t: 'chase', stage: 'surges', at: vec(pilot.pos.x, c.at, pilot.pos.z) });
    return;
  }
  sting(CHASE.hurts);
  out(w, { t: 'chase', stage: 'bites', at: vec(c.at, pilot.pos.y, pilot.pos.z) });
}

/** Where it waits for now. */
function stopOf(w: World, s: Sprint, c: Chase): number {
  const { stops = [] } = c.def;
  for (let i = 0; i < stops.length; i++) {
    if (s.reached >= stops[i].until) c.goesOn[i] ??= w.tick + ticks(stops[i].wait);
    if (!(w.tick >= c.goesOn[i])) return stops[i].at;
  }
  return Infinity;
}

/** Up over the floor, a moment there, and down again. It stings on the way up, the tick it gets to the feet of whoever is still there. */
function surge(w: World, c: Chase, sting: (amount: number) => void): void {
  const { up, stays, down, hurts } = CHASE.surge, t = (w.tick - c.surgedAt) / TICK_RATE, was = c.at + c.surge, { pilot } = w.player;
  const k = t < up ? t / up : t < up + stays ? 1 : Math.max(0, 1 - (t - up - stays) / down);
  c.surge = c.peak * k * k * (3 - 2 * k);
  if (pilot.alive && pilot.pos.y >= was && pilot.pos.y < c.at + c.surge) { sting(hurts); out(w, { t: 'chase', stage: 'bites', at: vec(pilot.pos.x, c.at + c.surge, pilot.pos.z) }); }
  if (t >= up + stays + down) { c.surgedAt = null; c.surge = 0; }
}

/** Beside the way and a little ahead of the player, now on one side and now on the other. */
function blastAt(s: Sprint, { def, at }: Chase, pos: Vec, n: number): Vec {
  const side = (n % 2 ? 1 : -1) * (def.half + CHASE.out), on = (n * 7) % 12;
  if (def.way === 'along') return vec(pos.x + 10 + on, pos.y - 1, side);
  const to = Math.min(s.reached + 1, s.ways.length - 1), x = s.ways[to].at.x - s.ways[to - 1].at.x, z = s.ways[to].at.z - s.ways[to - 1].at.z, l = Math.hypot(x, z) || 1, ahead = 5 + on / 2;
  return vec(pos.x + (x * ahead - z * side) / l, at, pos.z + (z * ahead + x * side) / l);
}

/** Share of the way that it has already passed. */
function shareAt({ ways }: Sprint, { def, at }: Chase): number {
  let all = 0, done = 0, passed = 1;
  for (let i = 1; i < ways.length; i++) {
    const from = reachOf(def, ways[i - 1].at), to = reachOf(def, ways[i].at), long = dist(ways[i - 1].at, ways[i].at);
    all += long;
    // Up a tower and down again: nothing beyond the first leg it is still on lies behind it yet.
    if (passed === 1) done += long * (passed = Math.min(1, Math.max(0, (at - from) / Math.max(0.1, to - from))));
  }
  return done / Math.max(1, all);
}

function drop(w: World, solid: number): void {
  const s = w.solids.solids[solid];
  if (!s.alive) return;
  if (s.hp !== undefined) { hurtSolid(w, solid, Infinity, PUSH); return; }
  w.solids.remove(solid);
  out(w, { t: 'gone', solid, look: w.arena.looks[solid], at: vec(s.c.x, s.max.y, s.c.z) });
}
