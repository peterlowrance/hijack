import { glue, per } from '../../core/define';

export default glue({
  name: 'Electric Fence',
  text: 'Enemies that hurt you get zapped for {damage} damage.',
  values: { jumps: per(1, 1, 5), damage: per(20, 10, 60) },
  gives: ['shocked', 'arc'],
  state: () => ({ zapped: new Set<number>() }),
  on: {
    hurt(c, ev) {
      const from = ev.from.body;
      // A stream of bullets earns one zap, not one per bullet.
      if (!from.alive || from.team === c.me.team || c.state.zapped.has(from.id)) return;
      c.state.zapped.add(from.id);
      c.do.after(0.75, () => c.state.zapped.delete(from.id));
      c.do.apply(from, 'shocked');
      c.do.hit(from, c.v.damage);
      c.do.arc(from, { jumps: c.v.jumps, range: 10, amount: c.v.damage });
    },
  },
});
