import { boon, per } from '../../core/define';
import { dist, lerp } from '../../core/vec';

export default boon('move', 'shock', {
  name: 'Live Rail',
  text: 'Dash past enemies to zap everyone within {reach} metres of you. The lightning then jumps onward; extra enemies hit: {jumps}.',
  values: { reach: per(3, 0.75, 5), damage: per(20, 10, 50), jumps: per(1, 1, 4) },
  gives: ['shocked', 'arc'],
  on: {
    dash(c, ev) {
      const zapped = c.find.near(lerp(ev.from, ev.to, 0.5), dist(ev.from, ev.to) / 2 + c.body.radius + c.v.reach);
      if (!zapped.length) return;
      for (const t of zapped) c.do.hit(t, c.v.damage);
      c.do.apply(zapped, 'shocked');
      // Draws the lightning through everyone you passed, then carries it further.
      c.do.arc(zapped[zapped.length - 1], { jumps: zapped.length - 1 + c.v.jumps, range: 9, amount: c.v.damage / 2 });
    },
  },
});
