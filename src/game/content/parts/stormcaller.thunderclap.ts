import { part, per } from '../../core/define';
import type { Actor } from '../../core/types';
import { weight } from './stormcaller.skyfall';

/** Titans make a bigger bang. */
const BIG = 1.6;
/** Damage lands at the end of the tick, so ask who is still standing just after it. */
const DEAD_BY = 0.04;

export default part({
  boss: 'stormcaller', slot: 'legs',
  name: 'Thunderclap',
  text: 'Dashing sets off thunder where you start and stop, hitting everyone within {radius} metres.',
  values: { radius: per(5, 1, 9), damage: per(35, 12) },
  gives: ['shocked'],
  on: {
    dash(c, ev) {
      const radius = c.v.radius * (c.body.size === 'pilot' ? 1 : BIG), struck: Actor[] = [];
      for (const at of [ev.from, ev.to]) struck.push(...c.do.burst(at, radius, c.v.damage, { push: 14, not: struck, proc: 0.5 }));
      if (!struck.length) return;
      for (const t of struck) if (weight(t) > 1) c.do.hit(t, c.v.damage * (weight(t) - 1), { proc: 0 });
      c.do.apply(struck, 'shocked');
      const from = c.body;
      c.do.after(DEAD_BY, () => { if (c.me.body === from && struck.some((t) => !t.alive)) c.do.refillDash(); });
    },
  },
  ai: { range: [6, 34], warn: 0.7, cooldown: 7 },
});
