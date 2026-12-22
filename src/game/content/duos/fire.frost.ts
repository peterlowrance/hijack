import { duo, per } from '../../core/define';
import type { Actor, Ctx } from '../../core/types';
import type { Vec } from '../../core/vec';

/** One explosion. Frozen enemies inside are spared for a moment, then go off themselves, so it rolls through a crowd. */
function steam(c: Ctx<any, unknown>, at: Vec, from: Actor): void {
  const next = c.find.with('frozen', at, c.v.radius);
  c.do.burst(at, c.v.radius, c.v.damage, { not: [from, ...next], push: 6 });
  for (const t of next) {
    c.do.after(0.15, () => {
      // Two explosions can reach the same enemy: the first one uses up the ice.
      if (!t.alive || !c.find.has(t, 'frozen')) return;
      c.do.shatter([t], c.v.damage);
      steam(c, t.pos, t);
    });
  }
}

export default duo('fire', 'frost', {
  name: 'Steam Bath',
  text: 'A frozen enemy that shatters or dies explodes into steam: {damage} damage within {radius} metres. Frozen enemies caught in it explode too.',
  values: { radius: per(5, 1, 10), damage: per(50, 20, 150) },
  // Killing something frozen shatters it, so any way of freezing is enough.
  needs: ['frozen'], gives: ['shatter'],
  on: { shatter(c, ev) { steam(c, ev.at, ev.target); } },
});
