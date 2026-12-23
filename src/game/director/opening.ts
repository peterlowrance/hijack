// The start of a player's very first run. The same fight in the same arena, but
// everyone comes in the order things are learned: room to run, soldiers to
// shoot, some to grapple up to, then a titan to steal. Doing the thing is what
// brings on the next, and after a while it comes anyway. The stolen titan gets a
// moment of its own and a second one lands in front of it, to eject into. Then the ordinary waves begin.
import { ticks } from '../core/tuning';
import type { Owned } from '../core/types';
import { copy, forward, vec, type Vec } from '../core/vec';
import { eyeOf, type World } from '../core/world';
import { callPod } from './arrivals';
import type { Fight, Wave } from './fight';
import { clearOfTitans, formation, standing } from './places';

export type OpeningStep = 'move' | 'shoot' | 'grapple' | 'steal' | 'second';
export interface Opening {
  step: OpeningStep;
  /** Tick this step began. */
  since: number;
  /** Metres run so far, and where the pilot was a tick ago. */
  ran: number; last: Vec;
  /** The grapple has caught something, now or in an earlier step. */
  hooked: boolean;
  /** Squads sent in this step, and titans so far. */
  squads: number; titans: number;
  /** Nobody is sent before this tick. */
  nextAt: number;
}

export const OPENING = {
  /** Metres to run and seconds to have before the first soldiers, and how long they wait for someone who does nothing. */
  run: 14, look: 5, idle: 20,
  /** Riflemen in the first squads, one after the other. */
  squads: [2, 3],
  /** Longest a step lasts when the player does not do its thing, and how long the grapple gets once the soldiers up there are shot. */
  shoot: 60, grapple: 14, noneLeft: 7, steal: 100,
  /** Its landing leaves the titan with this much of its stun bar full. This many are sent before the fight goes on without a steal. */
  shaken: 0.4, titans: 3,
  /** Between two soldiers sent beside the titan, so there is always somebody to get health from. */
  help: 9,
  /** Soldiers who drop in front of the stolen titan at once: something to stomp. */
  reward: 5,
  /** Share of damage the player takes until the first steal. */
  taken: 0.6,
  /** What is left of the ordinary waves afterwards. */
  waves: 2, budget: 0.75,
  /** Seconds in the stolen titan before the second one and the first wave are sent, how far off that one lands at best and at most, and seconds until the titan after it. */
  second: 4, secondAt: 21, secondMost: 28, nextTitan: 12,
} as const;

/** Clear floor round the middle of a landing titan. */
const TITAN_ROOM = 2.6;

/** Worn like an upgrade until the first steal. */
const GENTLE: Owned = {
  def: { id: 'opening', kind: 'glue', name: 'First fight', text: 'You take less damage.', action: null, elements: [], values: {} },
  level: 1, v: {}, mods: {}, state: null,
};

export const lighter = (waves: readonly Wave[]): Wave[] =>
  waves.slice(0, OPENING.waves).map((v) => ({ ...v, budget: Math.round(v.budget * OPENING.budget) }));

export function beginOpening(w: World): Opening {
  w.player.holder.buffs.push({ from: GENTLE, stat: 'taken', mul: OPENING.taken, add: 0, stacks: 1, until: Infinity });
  return { step: 'move', since: w.tick, ran: 0, last: copy(w.player.pilot.pos), hooked: false, squads: 0, titans: 0, nextAt: 0 };
}

/** One tick of it. Clears `f.opening` when the ordinary fight takes over. */
export function stepOpening(w: World, f: Fight): void {
  const o = f.opening, { pilot, mode, holder } = w.player, waited = w.tick - o.since, coming = f.pods.length > 0;
  if (!pilot.alive) return;
  if (pilot.seat && o.step !== 'second') {
    go(w, o, 'second');
    holder.buffs = holder.buffs.filter((b) => b.from !== GENTLE);
    soldiers(w, f, OPENING.reward, false);
    return;
  }
  o.ran += Math.hypot(pilot.pos.x - o.last.x, pilot.pos.z - o.last.z);
  o.last = copy(pilot.pos);
  if (mode.k === 'hooked') o.hooked = true;
  let men = 0, titans = 0;
  for (const a of w.actors) if (a.alive && a.team !== holder.team) { if (a.size === 'infantry') men++; else titans++; }
  const quiet = !men && !coming, over = (seconds: number): boolean => waited >= ticks(seconds);

  switch (o.step) {
    case 'move':
      f.intensity = 0.1;
      if ((o.ran >= OPENING.run && over(OPENING.look)) || over(OPENING.idle)) go(w, o, 'shoot');
      break;
    case 'shoot':
      f.intensity = 0.4;
      if (quiet && w.tick >= o.nextAt) {
        if (o.squads === OPENING.squads.length) { go(w, o, 'grapple'); break; }
        soldiers(w, f, OPENING.squads[o.squads++], false);
        o.nextAt = w.tick + ticks(2);
      }
      if (over(OPENING.shoot)) go(w, o, 'grapple');
      break;
    case 'grapple':
      if (!o.squads++) soldiers(w, f, 2, true);
      if (o.hooked || over(OPENING.grapple) || (quiet && over(OPENING.noneLeft))) go(w, o, 'steal');
      break;
    case 'steal':
      f.intensity = 0.65;
      if (over(OPENING.steal) || (o.titans === OPENING.titans && !titans && !coming)) { end(w, f); break; }
      if (!titans && !f.pods.some((p) => p.titan) && w.tick >= o.nextAt) {
        const at = ahead(w, titanSpots(w), 16, 26);
        if (at) { callPod(w, f, at, { titan: { def: 'minigun', elite: false }, squad: [] }); o.titans++; }
        o.nextAt = w.tick + ticks(OPENING.help);
      } else if (!men && !coming && w.tick >= o.nextAt) {
        soldiers(w, f, 1, false);
        o.nextAt = w.tick + ticks(OPENING.help);
      }
      break;
    case 'second':
      // Whoever is out of the first one already gets it at once.
      if (pilot.seat && !over(OPENING.second)) break;
      if (!titans && !f.pods.some((p) => p.titan)) second(w, f);
      end(w, f);
      break;
  }
}

/** One of the titans the waves owe comes early, near and in plain view. A Bulwark: it walks up to you, so it is still in reach of an eject later. */
function second(w: World, f: Fight): void {
  const { body } = w.player.holder, eye = eyeOf(body), near = titanSpots(w, AROUND).filter((p) => Math.hypot(p.x - body.pos.x, p.z - body.pos.z) < OPENING.secondMost);
  const at = ahead(w, near.filter((p) => w.solids.clear(eye, vec(p.x, p.y + 4, p.z))), 15, OPENING.secondAt) ?? ahead(w, near, 15, OPENING.secondAt);
  if (!at) return;
  callPod(w, f, at, { titan: { def: 'bulwark', elite: false }, squad: [] });
  f.recent.unshift('bulwark');
  f.owed = Math.max(0, f.owed - 1);
}

/** Room for a landing titan: in front of the player, or where they usually land. */
const titanSpots = (w: World, turns = FRONT): Vec[] => [...inFront(w, TITAN_ROOM, 7, turns), ...w.arena.spawns.titan].filter((p) => clearOfTitans(w, p, 6) && standing(w.solids, p, 1.6, 6));

function go(w: World, o: Opening, step: OpeningStep): void {
  o.step = step; o.since = w.tick; o.squads = 0; o.nextAt = w.tick + ticks(0.5);
}

/** The second titan is on its way, or this has gone on long enough: on with the ordinary fight. */
function end(w: World, f: Fight): void {
  const { holder } = w.player;
  holder.buffs = holder.buffs.filter((b) => b.from !== GENTLE);
  f.opening = null;
  f.waveAt = w.tick;
  f.nextSquadAt = w.tick;
  f.nextTitanAt = w.tick + ticks(OPENING.nextTitan);
}

function soldiers(w: World, f: Fight, n: number, high: boolean): void {
  const { infantry } = w.arena.spawns, { body } = w.player.holder, { y } = body.pos;
  const eye = eyeOf(body), up = (p: Vec): boolean => p.y > y + 2.5 && w.solids.clear(eye, vec(p.x, p.y + 1.5, p.z));
  const at = (high && ahead(w, infantry.filter(up), 10, 20)) || ahead(w, [...inFront(w, 0.8, 1.8), ...infantry.filter((p) => Math.abs(p.y - y) < 2.5)], 13, 18) || ahead(w, infantry, 13, 18);
  if (!at) return;
  const places = formation(w.solids, at, n);
  callPod(w, f, at, { titan: null, squad: Array.from({ length: n }, (_, i) => ({ def: 'grunt' as const, at: places[i] ?? at })) });
}

/** Radians to either side of straight ahead. The second titan has to be in the open, wherever that is. */
const FRONT: readonly number[] = [0, 0.2, -0.2, 0.45, -0.45, 0.8, -0.8], AROUND = [...FRONT, 1.2, -1.2, 1.7, -1.7, 2.3, -2.3, Math.PI];
/** Open floor a short run away, in the direction the player is looking. */
function inFront(w: World, room: number, height: number, turns = FRONT): Vec[] {
  const { pos, yaw } = w.player.holder.body, spots: Vec[] = [];
  for (const away of [17, 21, 25]) for (const turn of turns) {
    const look = forward(yaw + turn), spot = standing(w.solids, vec(pos.x + look.x * away, pos.y + 1, pos.z + look.z * away), room, height, 2.5);
    if (spot) spots.push(spot);
  }
  return spots;
}

/** The spot that is easiest to notice: in view, in front, and about `best` metres off. */
function ahead(w: World, spots: readonly Vec[], nearest: number, best: number): Vec | null {
  const { body } = w.player.holder, eye = eyeOf(body), look = forward(body.yaw);
  let found: Vec | null = null, score = -Infinity;
  for (const at of spots) {
    const x = at.x - eye.x, z = at.z - eye.z, away = Math.hypot(x, z);
    if (away < nearest) continue;
    const s = (3 * (x * look.x + z * look.z)) / away - Math.abs(away - best) / 8 + (w.solids.clear(eye, vec(at.x, at.y + 1.5, at.z)) ? 3 : 0);
    if (s > score) { score = s; found = at; }
  }
  return found;
}
