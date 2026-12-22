import { duo, per } from '../../core/define';
import type { Actor } from '../../core/types';

export default duo('fire', 'overdrive', {
  name: 'Burning Rubber',
  text: 'Dash through a burning enemy to blow it up for {damage} damage, set fire to everyone within {radius} metres and get your dash back.',
  values: { radius: per(4, 1, 9), damage: per(45, 20, 145) },
  needs: ['burning'], gives: ['burning'],
  on: {
    dash(c, ev) {
      const lit = ev.passed.filter((t) => t.alive && c.find.has(t, 'burning'));
      if (!lit.length) return;
      c.do.refillDash();
      // Every one goes off, but nobody is caught by two blasts of the same dash.
      const caught: Actor[] = [];
      for (const t of lit) {
        const struck = c.do.burst(t.pos, c.v.radius, c.v.damage, { not: caught, push: 5 });
        c.do.apply(struck, 'burning');
        caught.push(...struck);
      }
    },
  },
});
