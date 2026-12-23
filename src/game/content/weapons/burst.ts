// The reliable one: tap, tap, tap at any range. Nothing to learn about it.
import { gun } from '../../core/define';
import { forward, type Vec } from '../../core/vec';
import { eyeOf } from '../../core/world';

/** Rounds a pull, and seconds between them: far enough apart to hear each one, with a longer rest until the next pull. */
const ROUNDS = 3, GAP = 5 / 60;
/** What a round does to people, as a share of what it does to titans: one pull leaves a soldier staggering, not dead, so there is somebody to finish. */
const ON_FOOT = 0.53;

export default gun({
  name: 'Burst Rifle',
  text: 'Three quick rounds a pull, accurate at any distance. Hits titans harder than soldiers.',
  trigger: 'auto', rate: 2.4, mag: 10, rounds: ROUNDS, reload: 1.3, damage: 17, proc: 0.6,
  fire({ do: act, body, muzzle, aim, damage, proc }) {
    const round = (from: Vec, dir: Vec): void => {
      for (const { target, at, weak } of act.ray(from, dir, { range: 80, radius: 0.12 })) if (target) act.hit(target, target.size === 'infantry' ? damage * ON_FOOT : damage, { proc, at, weak });
    };
    round(muzzle, aim);
    // The later rounds follow your aim as it moves, and stop if you die or climb into a titan.
    for (let n = 1; n < ROUNDS; n++) {
      act.after(n * GAP, () => {
        if (!body.alive || body.seat) return;
        const from = eyeOf(body), dir = forward(body.intent.yaw, body.intent.pitch);
        act.fired(from, dir, n);
        round(from, dir);
      });
    }
  },
});
