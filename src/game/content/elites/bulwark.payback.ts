import { middle } from '../../collision/capsule';
import { elite, per } from '../../core/define';

/** The warning before the wave goes off. */
const SWELL = 0.8;

export default elite({
  name: 'Payback Plating',
  text: 'This titan stores the damage it takes. Every {charge} damage, it lets out a {radius} metre shockwave that throws enemies back.',
  trick: 'Hurt it enough and it lets out a shockwave',
  values: { charge: per(260, -50, 160), radius: per(10, 2, 14), damage: per(50, 15) },
  state: () => ({ stored: 0, ready: 0 }),
  meter: (c) => c.state.stored / c.v.charge,
  on: {
    hurt(c, ev) {
      const s = c.state, body = c.body;
      s.stored += ev.dealt;
      if (c.now < s.ready || s.stored < c.v.charge) return;
      s.stored = 0;
      s.ready = c.now + SWELL;
      const radius = c.v.radius;
      c.do.mark(body, radius, SWELL);
      c.do.after(SWELL, () => {
        if (body.alive && c.me.body === body) c.do.burst(middle(body), radius, c.v.damage, { push: 18 });
      });
    },
    steal(c) { c.state.stored = 0; },
  },
});
