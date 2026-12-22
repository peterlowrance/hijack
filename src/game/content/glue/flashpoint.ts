import { middle } from '../../collision/capsule';
import { glue, per } from '../../core/define';

export default glue({
  name: 'Flashpoint',
  text: 'Pile {flames} flames onto one enemy and it flashes over: a {radius} metre blast that sets everyone caught in it on fire.',
  values: { flames: per(5, -1, 3), radius: per(4, 1.25, 8), damage: per(50, 25, 150) },
  needs: ['burning'],
  state: () => ({ spent: new Set<number>() }),
  on: {
    // `damaged`, not `hit`: it runs after whatever added the flames, and fire ticks count too.
    damaged(c, ev) {
      const t = ev.target, fire = t.status.get('burning');
      if (!fire || fire.stacks < c.v.flames || c.state.spent.has(t.id)) return;
      c.state.spent.add(t.id);
      c.do.after(3, () => c.state.spent.delete(t.id));
      c.do.apply(c.do.burst(middle(t), c.v.radius, c.v.damage), 'burning');
    },
  },
});
