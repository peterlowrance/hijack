// What the ground itself does. An arena marks a box by its look: 'acid' burns
// whoever stands in it, 'ice' keeps a slide going. Below the arena is a fall.
// An arena that changes may be flooded as well: water slows people, acid burns.
import { destroy, hurtSolid, strike } from '../core/damage';
import { newHolder } from '../core/holder';
import { stat } from '../core/stats';
import { applyStatus } from '../core/status';
import { ticks } from '../core/tuning';
import type { Actor, Holder, Owned } from '../core/types';
import { copy, dist, set, vec, type Vec } from '../core/vec';
import type { StatId } from '../core/vocab';
import { newIntent, type World } from '../core/world';
import { teleport } from '../collision/capsule';
import type { Solid } from '../collision/solids';
import { PILOT } from '../player/tuning';
import { wadingIn } from './liquid';
import { standing } from './places';

export const HAZARD = {
  /** Health per second in acid, and how much more a flood of it does to people, or nobody would bother with a bridge. Titans are tougher, but their plating softens: they take more from everything. */
  acid: { person: 14, titan: 24, melt: 2, flood: 2.5 },
  /** Share of a slide's usual friction that is left on ice. */
  iceFriction: 0.12,
  /** Speed left to people wading in what a change let in, and how much sooner a slide ends in it. Jumps are as good as ever, and titans do not notice. */
  wade: 0.55, waterFriction: 2,
  /** Acid that came with a change never takes the player's last health, and a floor that it takes away costs a titan this share of its hull. */
  leaves: 10, fall: 0.15,
} as const;
const EVERY = ticks(0.5);
/** Metres under the lowest floor at which a body counts as gone. */
const LOST = 14;
/** How far past the edge the pilot may fly before being held back. */
const EDGE = 1;

export interface Hazards {
  acid: Solid[]; ice: Solid[];
  /** Breakable boxes that stand on other breakable boxes, and what holds each one up. */
  stacked: { box: Solid; on: Solid[] }[];
  /** `solids.version` when the stacks were last looked at. */
  seen: number;
  /** The world as an attacker: upgrades need somebody to blame. */
  nature: Holder;
  onIce: Owned; inWater: Owned;
  bottom: number;
  /** Where the player last stood safely, on foot or in a titan. */
  safe: Vec;
}

export function newHazards(w: World): Hazards {
  const looks = w.arena?.looks ?? [], find = (look: string) => w.solids.solids.filter((s) => looks[s.id] === look);
  const body: Actor = {
    ...w.player.pilot, id: 0, kind: 'trooper', size: 'infantry', def: 'arena', team: 'enemy', alive: false, seat: null,
    pos: vec(), prev: vec(), vel: vec(), status: new Map(), fitted: [], intent: newIntent(), holder: null,
  };
  body.holder = newHolder(body, false);
  let bottom = 0;
  for (const s of w.solids.solids) if (looks[s.id] !== undefined) bottom = Math.min(bottom, s.max.y);
  const boxes = w.solids.solids.filter((s) => s.hp !== undefined), stacked = boxes.flatMap((box) => {
    const on = boxes.filter((s) => s !== box && Math.abs(s.max.y - box.min.y) < 0.1
      && s.max.x > box.min.x + 0.2 && s.min.x < box.max.x - 0.2 && s.max.z > box.min.z + 0.2 && s.min.z < box.max.z - 0.2);
    return on.length ? [{ box, on }] : [];
  });
  return {
    stacked, seen: w.solids.version,
    acid: find('acid'), ice: find('ice'), nature: body.holder, bottom, safe: copy(w.player.pilot.pos),
    onIce: ground('ice', 'Ice', 'Slides carry on across ice.'), inWater: ground('wading', 'Wading', 'Wading is slow.'),
  };
}
/** What the ground does to somebody, in the shape of an upgrade: it can be lent for a moment. */
const ground = (id: string, name: string, text: string): Owned =>
  ({ def: { id, kind: 'glue', name, text, action: null, elements: [], values: {} }, level: 1, v: {}, mods: {}, state: null });

/** The box from `list` this body is standing on, if any. */
function under(a: Actor, list: readonly Solid[]): Solid | null {
  for (const s of list) {
    if (!s.alive) continue;
    if (a.pos.x < s.min.x || a.pos.x > s.max.x || a.pos.z < s.min.z || a.pos.z > s.max.z || Math.abs(a.pos.y - s.max.y) > 0.35) continue;
    const x = a.pos.x - s.c.x, z = a.pos.z - s.c.z;
    if (Math.abs(s.ax.x * x + s.ax.z * z) <= s.h.x && Math.abs(s.az.x * x + s.az.z * z) <= s.h.z) return s;
  }
  return null;
}

export function stepHazards(w: World, h: Hazards): void {
  const { pilot, holder } = w.player, liquid = w.fight?.change?.liquid;
  if ((h.acid.length || liquid?.def.look === 'acid') && w.tick % EVERY === 0) for (const a of w.actors) burn(w, h, a);
  if (h.ice.length && w.tick % 6 === 0 && pilot.grounded && !pilot.seat && under(pilot, h.ice)) lend(w, holder, h.onIce, 'slide.friction', HAZARD.iceFriction);
  if (liquid && w.tick % 6 === 0) for (const a of w.actors) wade(w, h, a);

  if (h.seen !== w.solids.version && w.tick % 6 === 0) topple(w, h);

  for (const a of w.actors) if (a.pos.y < h.bottom - LOST && a.kind !== 'pilot' && a.alive && !(a === pilot.seat && caught(w, h, a))) lose(w, h, a);
  if (!pilot.alive) return;
  const { body } = holder;
  if (!pilot.seat && pilot.pos.y < h.bottom - LOST) pullUp(w, firm(w, h.safe));
  else if (body.groundTicks > 10 && w.tick % 15 === 0 && !under(body, h.acid) && wadingIn(w, body.pos) !== 'acid') set(h.safe, body.pos);
  if (w.arena) hold(holder.body, w.arena.size);
}

function burn(w: World, h: Hazards, a: Actor): void {
  if (!a.alive || a.seat || a.kind === 'drone' || !a.grounded) return;
  // Where it has flooded a pool nobody can see which is which, so both are the same.
  const flood = wadingIn(w, a.pos) === 'acid';
  if (!flood && !under(a, h.acid)) return;
  // Hostile to whoever is in it, and it is the player who gets paid for knocking somebody in.
  const by = a.team === 'player' ? h.nature : w.player.holder, big = a.size === 'titan' || a.size === 'boss';
  set(h.nature.body.pos, a.pos);
  applyStatus(w, by, a, 'melted', { seconds: HAZARD.acid.melt });
  const most = !flood || a.kind !== 'pilot' ? Infinity : (a.hp - HAZARD.leaves) / (stat(a.holder, 'taken') * stat(a.holder, 'pilot.taken'));
  if (most > 0) strike(w, by, a, Math.min(most, (big ? HAZARD.acid.titan : HAZARD.acid.person * (flood ? HAZARD.acid.flood : 1)) * (EVERY / 60)), { proc: 0, source: 'acid' });
}

/** People up to their waist in anything are slow. */
function wade(w: World, h: Hazards, a: Actor): void {
  if (!a.alive || a.seat || a.kind === 'drone' || a.size === 'titan' || a.size === 'boss' || !wadingIn(w, a.pos)) return;
  lend(w, a.holder, h.inWater, 'move.speed', HAZARD.wade);
  if (a.kind === 'pilot') lend(w, a.holder, h.inWater, 'slide.friction', HAZARD.waterFriction);
}

/** For as long as somebody stays on it, and a moment longer. */
function lend(w: World, { buffs }: Holder, from: Owned, stat: StatId, mul: number): void {
  const had = buffs.find((b) => b.from === from && b.stat === stat), until = w.tick + 9;
  if (had) had.until = until;
  else buffs.push({ from, stat, mul, add: 0, stacks: 1, until });
}

/** Knock the bottom out of a stack and the rest comes down, one storey at a time. */
function topple(w: World, h: Hazards): void {
  h.seen = w.solids.version;
  const falling = h.stacked.filter(({ box, on }) => box.alive && on.every((s) => !s.alive));
  for (const { box } of falling) hurtSolid(w, box.id, Infinity, vec(0, -1, 0));
}

/** An enemy off the edge is a kill for whoever last hit it. The player's own titan just breaks. */
function lose(w: World, h: Hazards, a: Actor): void {
  destroy(w, a, a.team === 'enemy' ? w.player.holder : h.nature);
}

/** A change took the floor away under the player's titan: that costs it some hull, not the titan. It is back at the nearest place with room for it. */
function caught(w: World, h: Hazards, a: Actor): boolean {
  const c = w.fight?.change;
  if (!c || c.movesAt === null || w.tick < c.movesAt) return false;
  const [at] = [h.safe, ...w.fight.spawns.titan].filter((p) => standing(w.solids, p, TITAN_WIDE, a.height) && wadingIn(w, p) !== 'acid' && !w.actors.some((o) => o !== a && o.alive && !o.seat && o.size === 'titan' && dist(o.pos, p) < TITAN_WIDE * 2.5))
    .sort((p, q) => dist(p, h.safe) - dist(q, h.safe));
  if (!at) return false;
  teleport(a, vec(at.x, at.y + 0.3, at.z));
  set(a.vel, vec());
  strike(w, h.nature, a, Math.min(a.hp - 1, a.maxHp * HAZARD.fall), { proc: 0 });
  return true;
}
const TITAN_WIDE = 1.7;

/** Where the pilot last stood, if that is still there. Otherwise the nearest place soldiers come from. */
function firm(w: World, safe: Vec): Vec {
  const good = (p: Vec): boolean => !!standing(w.solids, p, PILOT_WIDE, PILOT.tall) && wadingIn(w, p) !== 'acid';
  if (!w.fight?.change || good(safe)) return safe;
  const near = w.fight.spawns.infantry.filter(good).sort((a, b) => dist(a, safe) - dist(b, safe));
  return near[0] ?? safe;
}
const PILOT_WIDE = 0.4;

/** Some floors are lower than others, so only this module knows that you are gone. The player module does the rest. */
function pullUp(w: World, safe: Vec): void {
  const { pilot, own } = w.player;
  set(own.firm, vec(safe.x, safe.y + 0.3, safe.z));
  pilot.pos.y = Math.min(pilot.pos.y, PILOT.pit - 1);
}

/** Nobody the player drives leaves over the edge, however hard they were launched. Outward speed is lost, height is kept. */
function hold(a: Actor, size: Vec): void {
  const x = size.x / 2 + EDGE, z = size.z / 2 + EDGE;
  if (Math.abs(a.pos.x) > x) { a.pos.x = Math.sign(a.pos.x) * x; if (a.vel.x * a.pos.x > 0) a.vel.x = 0; }
  if (Math.abs(a.pos.z) > z) { a.pos.z = Math.sign(a.pos.z) * z; if (a.vel.z * a.pos.z > 0) a.vel.z = 0; }
}
