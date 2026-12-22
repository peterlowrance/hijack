import { glue, per } from '../../core/define';

export default glue({
  name: 'Panic Button',
  text: 'When you drop below half health on foot, a {radius} metre blast throws enemies back and you get back {heal} health. Uses in each arena: {uses}.',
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
