import { glue, per } from '../../core/define';

export default glue({
  name: 'Panic Button',
  text: 'Below half health on foot, you blast enemies away and heal {heal}. Works {uses} times a fight.',
  values: { uses: per(1, 1, 3), heal: per(25, 10, 55), radius: per(7, 1, 10), damage: per(40, 20, 100) },
  state: () => ({ used: 0 }),
  on: {
    hurt(c) {
      const { body } = c;
      if (body.kind !== 'pilot' || !body.alive || body.hp >= body.maxHp / 2 || c.state.used >= c.v.uses) return;
      c.state.used++;
      c.do.heal(c.v.heal);
      c.do.burst(body.pos, c.v.radius, c.v.damage, { push: 14 });
    },
  },
});
