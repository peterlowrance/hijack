import { part, per } from '../../core/define';
import type { Actor } from '../../core/types';
import { add, copy, forward } from '../../core/vec';

/** Time to look where you want it: the player is already in the air by then. */
const RISES = 0.5;
const SPEED = 28;
const LENGTH = 72;
/** Metres between two crashes of the bow. */
const STRIDE = 4;

export default part({
  boss: 'icebreaker', slot: 'core',
  name: 'Ghost Ship',
  text: 'Your ults raise a ghost ship, {width} metres wide. It sails off where you are looking and rams everything in its way, titans hardest.',
  values: { width: per(10, 4, 22), damage: per(90, 30) },
  unlock: { how: 'Destroy Icebreaker three times.', when: (career) => (career.bossKills.icebreaker ?? 0) >= 3 },
  on: {
    ultStrike(c, ev) {
      const from = copy(ev.at), rammed: Actor[] = [];
      from.y += 2;
      c.do.after(RISES, () => {
        const course = forward(c.me.body.intent.yaw);
        for (let sailed = 0; sailed <= LENGTH; sailed += STRIDE) {
          c.do.after(sailed / SPEED, () => {
            const got = c.do.burst(add(from, course, sailed), c.v.width / 2, c.v.damage, { not: rammed, push: 14 });
            for (const t of got) {
              rammed.push(t);
              if (t.size === 'titan' || t.size === 'boss') c.do.hit(t, c.v.damage * 2, { proc: 0 });
            }
          });
        }
      });
    },
  },
});
