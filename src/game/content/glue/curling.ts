import { middle } from '../../collision/capsule';
import { glue, per } from '../../core/define';
import type { Verbs } from '../../core/verbs';
import type { Actor, Nums } from '../../core/types';
import { norm, sub, vec, type Vec } from '../../core/vec';

type V = Nums<{ range: unknown; width: unknown; damage: unknown }>;

/** Break one frozen enemy and send the ice on along the ground the way you were going. */
function smash(act: Verbs, v: V, t: Actor, way: Vec): void {
  const from = middle(t), dir = norm(vec(way.x, 0, way.z));
  act.shatter([t], v.damage);
  act.shoot(from, dir, {
    speed: 40, seconds: v.range / 40, radius: v.width, pierce: 12,
    land(other) { if (other && other !== t) act.hit(other, v.damage); },
  });
}

export default glue({
  name: 'Curling',
  text: 'Dash or slide into a frozen enemy to smash it. A block of ice flies on {range} metres and hits everyone in its way.',
  values: { range: per(10, 4, 22), width: per(0.6, 0.5, 2), damage: per(70, 30, 160) },
  needs: ['frozen'], gives: ['shatter'],
  on: {
    dash(c, ev) {
      const way = sub(ev.to, ev.from);
      for (const t of ev.passed) if (c.find.has(t, 'frozen')) smash(c.do, c.v, t, way);
    },
    step(c, ev) {
      if (ev.mode !== 'slide') return;
      for (const t of c.find.with('frozen', ev.at, 1.5)) smash(c.do, c.v, t, c.body.vel);
    },
  },
});
