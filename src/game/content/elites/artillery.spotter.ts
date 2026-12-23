import { elite, per } from '../../core/define';
import { copy } from '../../core/vec';

const FALL = 1.2;

export default elite({
  name: 'Sky Spotter',
  text: 'While it fires, extra shells drop on up to {shells} enemies, even behind cover. Circles show where. Its ult rains twice.',
  trick: 'Its shells find you behind cover. Watch the circles',
  values: { shells: per(2, 1, 4), radius: per(3.5, 0.5, 4.5), damage: per(70, 15) },
  gives: ['extraUlt'],
  state: () => ({ ready: 0 }),
  on: {
    shot(c) {
      if (c.now < c.state.ready) return;
      const targets = c.find.near(c.body.pos, 60, c.v.shells);
      if (!targets.length) return;
      c.state.ready = c.now + FALL;
      // Where they stand now. Anyone who keeps moving gets away.
      const marks = targets.map((t) => copy(t.pos)), radius = c.v.radius;
      for (const at of marks) c.do.mark(at, radius, FALL);
      c.do.after(FALL, () => {
        for (const at of marks) c.do.burst(at, radius, c.v.damage, { push: 7 });
      });
    },
  },
  change: { ult(_, ult) { ult.strikes++; } },
});
