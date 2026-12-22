// The reliable one: tap, tap, tap at any range. Keeping all three rounds of a
// burst on one enemy is the trick, and the third one explodes.
import { gun } from '../../core/define';
import type { Actor } from '../../core/types';
import { forward, type Vec } from '../../core/vec';
import { eyeOf } from '../../core/world';

/** Seconds between the rounds of one burst. */
const GAP = 4 / 60;
const BLAST = 3;

export default gun({
  name: 'Burst Rifle',
  text: 'Fires three rounds a pull, accurate at any distance. Put all three into one enemy and the third explodes.',
  trigger: 'auto', rate: 2.4, mag: 10, reload: 1.3, damage: 11, proc: 0.5,
  fire({ do: act, body, muzzle, aim, damage, proc }) {
    let first: Actor | null = null, onIt = 0;
    const round = (from: Vec, dir: Vec, n: number): void => {
      const hits = act.ray(from, dir, { range: 80, radius: 0.12 });
      for (const hit of hits) if (hit.target) act.hit(hit.target, damage, { proc, at: hit.at, weak: hit.weak });
      const met = hits[0]?.target;
      if (!met) return;
      if (n === 0) first = met;
      if (met === first) onIt++;
      if (onIt === 3) act.burst(hits[0].at, BLAST, damage * 2, { proc, push: 6 });
    };
    round(muzzle, aim, 0);
    // The later rounds follow your aim as it moves, and stop if you die or climb into a titan.
    for (let n = 1; n < 3; n++) {
      act.after(n * GAP, () => {
        if (body.alive && !body.seat) round(eyeOf(body), forward(body.intent.yaw, body.intent.pitch), n);
      });
    }
  },
});
