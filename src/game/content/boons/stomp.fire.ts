import { boon, per } from '../../core/define';
import type { Actor } from '../../core/types';
import { add, forward } from '../../core/vec';

/** Metres between blasts, how far each reaches, and seconds between them. */
const GAP = 4;
const REACH = 3;
const STEP = 0.12;

export default boon('stomp', 'fire', {
  name: 'Fault Line',
  text: 'Stomps split the ground: {blasts} fire blasts march out the way you are looking, setting enemies alight.',
  values: { blasts: per(3, 1, 7), damage: per(40, 15, 100), flames: per(2, 0.5, 4) },
  gives: ['burning'],
  on: {
    stomp(c, ev) {
      const way = forward(c.body.intent.yaw), reached: Actor[] = [];
      for (let i = 1; i <= c.v.blasts; i++) {
        const at = add(ev.at, way, i * GAP);
        c.do.after(i * STEP, () => {
          const got = c.do.burst(at, REACH, c.v.damage, { not: reached, push: 6 });
          for (let n = 0; n < Math.floor(c.v.flames); n++) c.do.apply(got, 'burning');
          reached.push(...got);
        });
      }
    },
  },
});
