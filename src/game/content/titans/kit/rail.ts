// A slug that goes through shields and the scenery that breaks.
import type { Actor } from '../../../core/types';
import { add, dist, norm, sub, type Vec } from '../../../core/vec';
import type { Verbs } from '../../../core/verbs';

export interface Rail {
  range: number; radius: number;
  /** Bodies it goes through before stopping. */
  pierce: number;
  /** How many breakable things it goes through. */
  punch: number;
  hit(t: Actor, at: Vec, weak: boolean): void;
}

/** Fire it. Returns the last place it reached. Only a body that is deflecting, or scenery that will not break, stops it early. */
export function rail(act: Verbs, muzzle: Vec, aim: Vec, o: Rail): Vec {
  const dir = norm(aim), struck = new Set<Actor>(), legs: { from: Vec; dir: Vec }[] = [{ from: muzzle, dir }];
  let end = add(muzzle, dir, o.range), punch = o.punch;
  for (const leg of legs) {
    const range = o.range - dist(muzzle, leg.from);
    if (range <= 0) continue;
    for (const hit of act.ray(leg.from, leg.dir, { range, radius: o.radius, pierce: o.pierce, breach: true })) {
      if (hit.target) {
        if (!struck.has(hit.target)) o.hit(hit.target, hit.at, hit.weak);
        struck.add(hit.target);
        continue;
      }
      end = hit.at;
      if (hit.solid === null || punch-- <= 0 || dist(leg.from, hit.at) <= 0.1) continue;
      // Upgrades may have split the shot, so go by where this one went.
      const way = norm(sub(hit.at, leg.from));
      legs.push({ from: add(hit.at, way, -0.05), dir: way });
    }
  }
  return end;
}
