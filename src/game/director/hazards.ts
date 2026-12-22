// What the ground itself does. An arena marks a box by its look: 'acid' burns
// whoever stands in it, 'ice' keeps a slide going. Below the arena is a fall.
import { destroy, hurtSolid, strike } from '../core/damage';
import { landed, newHolder } from '../core/holder';
import { applyStatus } from '../core/status';
import { ticks } from '../core/tuning';
import type { Actor, Holder, Owned } from '../core/types';
import { copy, set, vec, type Vec } from '../core/vec';
import { newIntent, out, type World } from '../core/world';
import { teleport } from '../collision/capsule';
import type { Solid } from '../collision/solids';

export const HAZARD = {
  /** Health per second in acid. Titans are tougher, but their plating softens: they take more from everything. */
  acid: { person: 14, titan: 24, melt: 2 },
  /** Falling out of the arena costs this much, and never the last of your health. */
  fall: 20,
  /** Share of a slide's usual friction that is left on ice. */
  iceFriction: 0.12,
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
  onIce: Owned;
  bottom: number;
  /** Where the pilot last stood safely. */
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
    onIce: {
      def: { id: 'ice', kind: 'glue', name: 'Ice', text: 'Slides carry on across ice.', action: null, elements: [], values: {} },
      level: 1, v: {}, mods: {}, state: null,
    },
  };
}

/** The box from `list` this body is standing on, if any. */
function under(a: Actor, list: readonly Solid[]): Solid | null {
  for (const s of list) {
    if (a.pos.x < s.min.x || a.pos.x > s.max.x || a.pos.z < s.min.z || a.pos.z > s.max.z || Math.abs(a.pos.y - s.max.y) > 0.35) continue;
    const x = a.pos.x - s.c.x, z = a.pos.z - s.c.z;
    if (Math.abs(s.ax.x * x + s.ax.z * z) <= s.h.x && Math.abs(s.az.x * x + s.az.z * z) <= s.h.z) return s;
  }
  return null;
}

export function stepHazards(w: World, h: Hazards): void {
  const { pilot, holder } = w.player;
  if (h.acid.length && w.tick % EVERY === 0) for (const a of w.actors) burn(w, h, a);
  if (h.ice.length && w.tick % 6 === 0 && pilot.grounded && !pilot.seat && under(pilot, h.ice)) glide(w, h);

  if (h.seen !== w.solids.version && w.tick % 6 === 0) topple(w, h);

  for (const a of w.actors) if (a.pos.y < h.bottom - LOST && a.kind !== 'pilot' && a.alive) lose(w, h, a);
  if (!pilot.alive) return;
  if (!pilot.seat) {
    if (pilot.pos.y < h.bottom - LOST) rescue(w, h, pilot);
    else if (pilot.groundTicks > 10 && w.tick % 15 === 0 && !under(pilot, h.acid)) set(h.safe, pilot.pos);
  }
  if (w.arena) hold(holder.body, w.arena.size);
}

function burn(w: World, h: Hazards, a: Actor): void {
  if (!a.alive || a.seat || a.kind === 'drone' || !a.grounded || !under(a, h.acid)) return;
  // Hostile to whoever is in it, and it is the player who gets paid for knocking somebody in.
  const by = a.team === 'player' ? h.nature : w.player.holder, big = a.size === 'titan' || a.size === 'boss';
  set(h.nature.body.pos, a.pos);
  applyStatus(w, by, a, 'melted', { seconds: HAZARD.acid.melt });
  strike(w, by, a, (big ? HAZARD.acid.titan : HAZARD.acid.person) * (EVERY / 60), { proc: 0, source: 'acid' });
}

function glide(w: World, h: Hazards): void {
  const { buffs } = w.player.holder, had = buffs.find((b) => b.from === h.onIce), until = w.tick + 9;
  if (had) had.until = until;
  else buffs.push({ from: h.onIce, stat: 'slide.friction', mul: HAZARD.iceFriction, add: 0, stacks: 1, until });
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

/** Your crew winches you back to where you last stood. */
function rescue(w: World, h: Hazards, pilot: Actor): void {
  const cost = Math.min(HAZARD.fall, pilot.hp - 1);
  set(h.nature.body.pos, h.safe);
  if (cost > 0) strike(w, h.nature, pilot, cost, { proc: 0 });
  teleport(pilot, vec(h.safe.x, h.safe.y + 0.3, h.safe.z));
  set(pilot.vel, vec());
  pilot.tow = null;
  if (w.player.mode.k !== 'foot') out(w, { t: 'mode', from: w.player.mode.k, to: 'foot' });
  w.player.mode = { k: 'foot' };
  landed(w, h.safe);
}

/** Nobody the player drives leaves over the edge, however hard they were launched. Outward speed is lost, height is kept. */
function hold(a: Actor, size: Vec): void {
  const x = size.x / 2 + EDGE, z = size.z / 2 + EDGE;
  if (Math.abs(a.pos.x) > x) { a.pos.x = Math.sign(a.pos.x) * x; if (a.vel.x * a.pos.x > 0) a.vel.x = 0; }
  if (Math.abs(a.pos.z) > z) { a.pos.z = Math.sign(a.pos.z) * z; if (a.vel.z * a.pos.z > 0) a.vel.z = 0; }
}
