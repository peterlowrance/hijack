import { part, per } from '../../core/define';
import type { Find } from '../../core/find';
import type { Actor } from '../../core/types';
import { add, forward, vec, yawOf, type Vec } from '../../core/vec';
import type { Verbs } from '../../core/verbs';

const UP = vec(0, 1, 0), DOWN = vec(0, -1, 0);
/** How high a bolt starts, and how far below its start it looks for something to strike. A roof shelters whoever is under it. */
const SKY = 26;
export const DEEPEST = 60;
/** Lightning loves metal: what titans and bosses take, compared with a soldier. */
const METAL = 3;

/** A soldier's share is 1. Every Stormcaller part uses the same rule. */
export const weight = (t: Actor): number => (t.size === 'titan' || t.size === 'boss' ? METAL : 1);

/** Marks the ground, then strikes it. The mark is the warning, whoever called the bolt. */
export function bolt(
  act: Verbs, find: Find, at: Vec,
  o: { radius: number; damage: number; wait: number; proc?: number; then?: (struck: Actor[]) => void },
): void {
  act.mark(at, o.radius, o.wait);
  act.after(o.wait, () => {
    const struck = act.burst(at, o.radius, o.damage, { proc: o.proc, push: 6 });
    // The flash itself, unless there is a roof. It also catches whoever is in the air above the mark.
    if (find.sees(add(at, UP, 0.5), add(at, UP, SKY))) {
      for (const { target } of act.ray(add(at, UP, SKY), DOWN, { range: SKY, radius: o.radius / 2 })) {
        if (!target || struck.includes(target)) continue;
        act.hit(target, o.damage, { proc: o.proc });
        struck.push(target);
      }
    }
    for (const t of struck) if (weight(t) > 1) act.hit(t, o.damage * (weight(t) - 1), { proc: 0 });
    act.apply(struck, 'shocked');
    o.then?.(struck);
  });
}

const STRIDE = 5.5;
const RADIUS = 3.5;
/** Seconds between two bolts, and between a mark and its bolt. */
const BEAT = 0.1;
const WAIT = 0.5;

export default part({
  boss: 'stormcaller', slot: 'arm',
  name: 'Marching Thunder',
  text: 'Every titan you steal can call {bolts} lightning bolts from the sky. They march away from you in a line, wherever you aim. Triple damage to titans.',
  values: { bolts: per(7, 2, 15), damage: per(45, 12) },
  gives: ['shocked'],
  weapon: {
    trigger: 'auto', rate: 0.5, damage: 45, proc: 0.5,
    fire({ do: act, find, body, muzzle, aim, v, proc }) {
      const dir = forward(yawOf(aim)), start = { ...muzzle }, first = body.radius + 4;
      const high = find.sees(muzzle, add(muzzle, UP, SKY)) ? SKY : 0;
      for (let i = 0; i < v.bolts; i++) {
        act.after(i * BEAT, () => {
          const at = find.floor(add(add(start, dir, first + i * STRIDE), UP, high), DEEPEST);
          if (at) bolt(act, find, at, { radius: RADIUS, damage: v.damage, wait: WAIT, proc });
        });
      }
    },
  },
  ai: { range: [6, 42], warn: 0.6, cooldown: 7 },
});
