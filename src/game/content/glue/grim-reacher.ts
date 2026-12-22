import { glue, per } from '../../core/define';

export default glue({
  name: 'Grim Reacher',
  text: 'You can start a glory kill from {farther%} farther away, and each one gives you {more} more health.',
  values: { farther: per(0.6, 0.3, 1.5), more: per(8, 6, 32) },
  stats: (v) => ({ 'glory.reach': { mul: 1 + v.farther } }),
  on: { kill(c, ev) { if (ev.source === 'glory') c.do.heal(c.v.more); } },
});
