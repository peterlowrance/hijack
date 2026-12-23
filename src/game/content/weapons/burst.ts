// The reliable one: tap, tap, tap at any range. Nothing to learn about it.
import { gun } from '../../core/define';
import { forward, type Vec } from '../../core/vec';
import { eyeOf } from '../../core/world';

/** Seconds between the rounds of one burst. */
const GAP = 4 / 60;

export default gun({
  name: 'Burst Rifle',
  text: 'Fires three rounds a pull, accurate at any distance.',
  trigger: 'auto', rate: 2.4, mag: 10, reload: 1.3, damage: 17, proc: 0.6,
  fire({ do: act, body, muzzle, aim, damage, proc }) {
    const round = (from: Vec, dir: Vec): void => {
      for (const hit of act.ray(from, dir, { range: 80, radius: 0.12 })) if (hit.target) act.hit(hit.target, damage, { proc, at: hit.at, weak: hit.weak });
    };
    round(muzzle, aim);
    // The later rounds follow your aim as it moves, and stop if you die or climb into a titan.
    for (let n = 1; n < 3; n++) {
      act.after(n * GAP, () => {
        if (body.alive && !body.seat) round(eyeOf(body), forward(body.intent.yaw, body.intent.pitch));
      });
    }
  },
});
