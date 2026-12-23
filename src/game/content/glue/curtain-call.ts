import { glue, per } from '../../core/define';

export default glue({
  name: 'Curtain Call',
  text: 'Finishers explode for {damage} damage.',
  values: { damage: per(45, 30, 165), radius: per(5, 1, 9) },
  on: { kill(c, ev) { if (ev.source === 'glory') c.do.burst(ev.at, c.v.radius, c.v.damage, { proc: 0.5, push: 9, not: [ev.target] }); } },
});
