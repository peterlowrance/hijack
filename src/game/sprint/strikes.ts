// Lightning, shells, bursting pipes: a circle on the floor, and a moment later it hits. Whoever keeps going is never
// caught by one, and none comes down where the player would be put back after a fall. Whoever stands about has the next one coming.
import { ticks } from '../core/tuning';
import type { StrikeDef } from '../core/types';
import { copy, vec, type Vec } from '../core/vec';
import { Verbs } from '../core/verbs';
import { out, type World } from '../core/world';
import { standing } from '../director/places';
import type { Sprint, Strikes, WayPoint } from './state';

export const STRIKES = {
  /** None costs more than this. */
  most: 10,
  /** Metres between the rim of a circle and a way point, and as far up or down it still hits. */
  clear: 1.2, tall: 2,
  /** How often it looks for a free spot ahead before it leaves one out. */
  tries: 6,
  /** Most that the floor under one may rise or fall, in metres. */
  level: 0.45,
  /** Seconds in one place after which one is aimed at you, and until the next of those. */
  patience: 2.5, rests: 2.4,
} as const;

const DOWN = vec(0, -1, 0);

export const newStrikes = (def: StrikeDef): Strikes => ({ def, nextAt: null, count: 0, live: [], aimedAt: -Infinity });

/** Would it hit where somebody has to stand? */
export const spares = (ways: readonly WayPoint[], at: Vec, radius: number): boolean =>
  ways.every((p) => !p.firm || Math.abs(p.at.y - at.y) > STRIKES.tall * 2 || Math.hypot(p.at.x - at.x, p.at.z - at.z) > radius + STRIKES.clear);

export function stepStrikes(w: World, s: Sprint, sting: (amount: number) => void): void {
  for (const k of s.strikes) {
    const { def, live } = k, { look, radius, warn } = def;
    for (let i = live.length - 1; i >= 0; i--) {
      if (w.tick < live[i].hitsAt) continue;
      const [{ at }] = live.splice(i, 1);
      out(w, { t: 'strike', look, stage: 'hits', at, radius, seconds: 0 });
      if (hits(w, at, radius)) sting(Math.min(STRIKES.most, def.hurts));
    }
    if (s.reached < def.on || s.reached >= def.until || s.doneAt !== null) continue;
    k.nextAt ??= w.tick + ticks(def.wait);
    if (w.tick < k.nextAt) continue;
    k.nextAt += ticks(def.every);
    const mine = 'ahead' in def.spots ? waiting(w, s, k) : null, at = mine ?? spotOf(w, s, k);
    k.count++;
    if (mine) k.aimedAt = w.tick;
    if (!at || (!mine && !spares(s.ways, at, radius))) continue;
    live.push({ at, markedAt: w.tick, hitsAt: w.tick + ticks(warn) });
    new Verbs(w, s.hazards.nature, { cause: null, action: null, element: null, source: 'strike' }).mark(at, radius, warn);
    out(w, { t: 'strike', look, stage: 'marks', at: copy(at), radius, seconds: warn });
  }
}

/** Only those with their feet on the floor, and nobody who has just been put back. */
function hits(w: World, at: Vec, radius: number): boolean {
  const { pilot } = w.player, { pos } = pilot;
  return pilot.alive && pilot.grounded && w.tick >= pilot.safeUntil && Math.abs(pos.y - at.y) < STRIKES.tall && Math.hypot(pos.x - at.x, pos.z - at.z) < radius;
}

/** Under the feet of somebody who has been about in one place for too long. Whoever is only just back from a fall has time to look round. */
function waiting(w: World, { stands }: Sprint, { aimedAt }: Strikes): Vec | null {
  const { pilot } = w.player;
  if (!pilot.grounded || w.tick < pilot.safeUntil || w.tick - stands.since < ticks(STRIKES.patience) || w.tick - aimedAt < ticks(STRIKES.rests)) return null;
  return copy(pilot.pos);
}

function spotOf(w: World, s: Sprint, { def, count, live }: Strikes): Vec | null {
  const { spots, radius } = def, { ai } = w.rng;
  if (!('ahead' in spots)) return copy(spots[count % spots.length]);
  for (let n = 0; n < STRIKES.tries; n++) {
    const at = onTheWay(s, w.player.pilot.pos, ai.range(...spots.ahead), (count % 2 ? 1 : -1) * ai.range(0.2, 1) * spots.aside);
    const spot = standing(w.solids, vec(at.x, at.y + 1.5, at.z), 0.4, 1.8, 6);
    if (spot && level(w, spot, radius) && spares(s.ways, spot, radius) && live.every((l) => Math.hypot(l.at.x - spot.x, l.at.z - spot.z) > radius)) return spot;
  }
  return null;
}

/** On a slope or a step a circle is a thin line to whoever comes up it: only where the floor is as good as level. */
function level(w: World, { x, y, z }: Vec, radius: number): boolean {
  const r = radius * 0.8;
  return [[r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dz]) => { const hit = w.solids.ray(vec(x + dx, y + 2, z + dz), DOWN, 3); return !hit || Math.abs(hit.dist - 2) < STRIKES.level; });
}

/** A place `metres` further along the way than somebody at `pos`, and `aside` metres to the right of it. */
function onTheWay({ ways, reached }: Sprint, pos: Vec, metres: number, aside: number): Vec {
  let from = pos, x = 1, z = 0;
  for (let i = reached + 1; i < ways.length; i++) {
    const { at } = ways[i], long = Math.hypot(at.x - from.x, at.z - from.z);
    if (long > 0.1) { x = (at.x - from.x) / long; z = (at.z - from.z) / long; }
    if (metres > long && i < ways.length - 1) { metres -= long; from = at; continue; }
    const k = Math.min(1, metres / Math.max(0.1, long));
    return vec(from.x + (at.x - from.x) * k - z * aside, from.y + (at.y - from.y) * k, from.z + (at.z - from.z) * k + x * aside);
  }
  return copy(from);
}
