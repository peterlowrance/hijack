import { glue, per } from '../../core/define';

export default glue({
  name: 'Shock Absorbers',
  text: 'Double jump or kick off a wall and lightning leaps from your boots through up to {count} enemies within {range} metres, for {damage} damage each.',
  values: { count: per(2, 1, 6), range: per(10, 1, 14), damage: per(30, 10, 70) },
  gives: ['shocked', 'arc'],
  on: {
    jump(c, ev) {
      if (ev.what !== 'jump') c.do.arc(c.body, { jumps: c.v.count, range: c.v.range, amount: c.v.damage });
    },
  },
});
