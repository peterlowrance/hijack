import { glue, per } from '../../core/define';

export default glue({
  name: 'Shock Absorbers',
  text: 'Double jumps and wall jumps zap {count} enemies for {damage} damage.',
  values: { count: per(2, 1, 6), range: per(10, 1, 14), damage: per(30, 10, 70) },
  gives: ['shocked', 'arc'],
  on: {
    jump(c, ev) {
      if (ev.what !== 'jump') c.do.arc(c.body, { jumps: c.v.count, range: c.v.range, amount: c.v.damage });
    },
  },
});
