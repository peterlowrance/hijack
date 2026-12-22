// Six heavy rounds, each one worth aiming. The trick is the ricochet: a round
// that meets a wall or the floor jumps to the nearest enemy it can see.
import { middle } from '../../collision/capsule';
import type { Hit } from '../../collision/cast';
import { gun } from '../../core/define';
import { add, scale, sub } from '../../core/vec';

/** Metres a ricochet will travel to find somebody. */
const RICOCHET = 14;

export default gun({
  name: 'Hand Cannon',
  text: 'Slow and very heavy. A shot that hits a wall or the floor ricochets into the nearest enemy.',
  trigger: 'auto', rate: 1.5, mag: 6, reload: 1.5, damage: 70, proc: 1,
  fire({ do: act, find, muzzle, aim, damage, proc }) {
    const strike = (hits: Hit[]): void => {
      for (const hit of hits) {
        if (hit.target) act.hit(hit.target, damage, { proc, at: hit.at, weak: hit.weak, push: scale(aim, 9) });
      }
    };
    const hits = act.ray(muzzle, aim, { range: 100, radius: 0.1 });
    strike(hits);
    const wall = hits.length === 1 && hits[0].solid !== null ? hits[0] : null;
    if (!wall) return;
    const from = add(wall.at, wall.normal, 0.05);
    const mark = find.near(from, RICOCHET).find((a) => find.sees(from, middle(a)));
    if (mark) strike(act.ray(from, sub(middle(mark), from), { range: RICOCHET + 6, radius: 0.1 }));
  },
});
