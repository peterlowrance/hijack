import { boon, per } from '../../core/define';
import type { Actor } from '../../core/types';
import { copy } from '../../core/vec';

/** The ring travels outwards in this many steps, so you see it go and it catches each enemy once. */
const WAVES = 3;
const STEP = 0.1;

export default boon('stomp', 'shock', {
  name: 'Lightning Ring',
  text: 'Stomps send a ring of lightning out to {radius} metres, shocking every enemy it passes.',
  values: { radius: per(10, 2.5, 18), damage: per(35, 15, 95) },
  gives: ['shocked'],
  on: {
    stomp(c, ev) {
      const at = copy(ev.at), reached: Actor[] = [];
      for (let i = 1; i <= WAVES; i++) {
        c.do.after(i * STEP, () => {
          const got = c.do.burst(at, (c.v.radius * i) / WAVES, c.v.damage, { not: reached });
          c.do.apply(got, 'shocked');
          reached.push(...got);
        });
      }
    },
  },
});
