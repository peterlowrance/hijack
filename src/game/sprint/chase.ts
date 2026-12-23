// The place comes apart behind the player and keeps them running. It looks deadly and is not: it stays behind the
// last way point they reached, so there is always firm ground to come back to, and it stings but never kills.
import { destroy, hurtSolid } from '../core/damage';
import { TICK_RATE, ticks } from '../core/tuning';
import type { ArenaLayout, ChaseDef } from '../core/types';
import { dist, vec } from '../core/vec';
import { out, type World } from '../core/world';
import type { Chase, Sprint } from './state';

/** What goes. Walls and houses stand on the hull, so they stay. */
export const FALLS: ReadonlySet<string> = new Set(['floor', 'ramp', 'footing', 'rail', 'platform', 'walkway']);
export const CHASE = {
  /** It stops this far short of the last way point, and starts to hurry once it is this far behind the player. */
  short: 7, far: 13,
  /** How much faster for each metre further. */
  hurry: 1.6,
  /** Closer than this for so many seconds, and it stings. */
  near: 9, patience: 2.5, hurts: 6,
  /** Seconds between two blasts along the outside, a little ahead of whoever runs, and how far out. They hurt nobody. */
  blasts: 1.2, out: 1.6,
} as const;
const PUSH = vec(0, -6, 0);

export function newChase(w: World, def: ChaseDef, { looks }: ArenaLayout): Chase {
  const goes = w.solids.solids.slice(0, looks.length).filter((s, i) => (FALLS.has(looks[i]) || s.hp !== undefined) && s.max.x <= def.to).map((s) => ({ solid: s.id, end: s.max.x, breaks: s.hp !== undefined, goneAt: null }));
  return { def, from: null, at: def.from, share: 0, close: 0, goes: goes.sort((a, b) => a.end - b.end) };
}

export function stepChase(w: World, s: Sprint, sting: (amount: number) => void): void {
  const { chase: c } = s;
  if (!c) return;
  const { def } = c, { pilot } = w.player;
  if (c.from === null) { if (s.reached < def.on) return; c.from = w.tick + ticks(def.wait); }
  if (w.tick < c.from) return;
  if (w.tick === c.from) out(w, { t: 'chase', stage: 'starts', at: vec(c.at) });
  let firm = s.reached;
  while (firm > 0 && !s.ways[firm].firm) firm--;
  const speed = def.speed + Math.max(0, pilot.pos.x - c.at - CHASE.far) * CHASE.hurry;
  c.at = Math.max(c.at, Math.min(def.to, s.ways[firm].at.x - CHASE.short, c.at + speed / TICK_RATE));
  c.share = shareAt(s, c.at);
  for (const g of c.goes) {
    if (g.end > c.at) break;
    if (g.goneAt === null) { g.goneAt = w.tick; drop(w, g.solid); }
  }
  // Whatever has come down on the deck goes with it, and so does anybody still there.
  for (const p of s.pieces) if (p.solid !== null && p.restsAt !== null && p.goneAt === null && p.def.to.at.x + p.def.size.x / 2 < c.at) { p.goneAt = w.tick; w.solids.remove(p.solid); }
  for (const a of w.actors) if (a.troop && a.alive && a.pos.x < c.at) destroy(w, a, s.hazards.nature);
  const beat = w.tick - c.from, n = beat / ticks(CHASE.blasts);
  if (beat && Number.isInteger(n) && c.at < def.to) out(w, { t: 'chase', stage: 'blasts', at: vec(pilot.pos.x + 10 + ((n * 7) % 12), pilot.pos.y - 1, (n % 2 ? 1 : -1) * (def.half + CHASE.out)) });
  c.close = pilot.alive && pilot.pos.x - c.at < CHASE.near ? c.close + 1 : 0;
  if (c.close < ticks(CHASE.patience) || s.doneAt !== null) return;
  c.close = 0;
  sting(CHASE.hurts);
  out(w, { t: 'chase', stage: 'bites', at: vec(c.at, pilot.pos.y, pilot.pos.z) });
}

/** Share of the way that lies behind this x. */
function shareAt({ ways }: Sprint, x: number): number {
  let all = 0, done = 0;
  for (let i = 1; i < ways.length; i++) {
    const from = ways[i - 1].at, to = ways[i].at, long = dist(from, to);
    all += long;
    done += long * Math.min(1, Math.max(0, (x - from.x) / Math.max(0.1, to.x - from.x)));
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
