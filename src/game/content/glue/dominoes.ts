import { middle } from '../../collision/capsule';
import { glue, per } from '../../core/define';
import type { Actor } from '../../core/types';

export default glue({
  name: 'Dominoes',
  text: 'Every {count} enemies you shock, a lightning bolt hits the biggest enemy within 40 metres and everything within {radius} metres of it.',
  values: { count: per(6, -1, 3), radius: per(2, 1.25, 6), damage: per(120, 60, 360) },
  needs: ['shocked'],
  state: () => ({ shocked: 0 }),
  on: {
    status(c, ev) {
      if (ev.status !== 'shocked' || ++c.state.shocked < c.v.count) return;
      let biggest: Actor | null = null;
      for (const t of c.find.near(c.body.pos, 40, Infinity)) if (!biggest || t.maxHp > biggest.maxHp) biggest = t;
      // Nobody in reach: the charge waits for the next one.
      if (!biggest) return;
      c.state.shocked = 0;
      c.do.burst(middle(biggest), c.v.radius, c.v.damage);
    },
  },
});
