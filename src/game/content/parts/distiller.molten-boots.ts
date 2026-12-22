import { part, per } from '../../core/define';
import type { Ctx, Nums } from '../../core/types';
import type { Vec } from '../../core/vec';
import { ignite, wading } from './distiller.kit/kit';

/** Metres a second. An ordinary jump comes down at 9.5. */
const HARD = 8;
/** Hitting the ground this fast is worth a full-sized eruption. */
const FULL = 14;
const BURNS = 2.5;

const values = { radius: per(5, 1, 9), damage: per(35, 15) };

/** `force` 1 is a full eruption. */
function erupt(c: Ctx<Nums<typeof values>, { ready: number }>, at: Vec, force: number): void {
  // Coming down on a stomp is one eruption, not two.
  if (c.now < c.state.ready) return;
  c.state.ready = c.now + 0.15;
  const v = c.v as Nums<typeof values>, radius = v.radius * force * (c.body.size === 'pilot' ? 1 : 1.8);
  ignite(c.do, c.find, c.do.burst(at, radius, v.damage * force, { push: 7 }));
  if (force >= 1) c.do.zone(at, { radius: radius * 0.7, seconds: BURNS, inside: (them) => ignite(c.do, c.find, wading(them, at)) });
}

export default part({
  boss: 'distiller', slot: 'legs',
  name: 'Molten Boots',
  text: 'Your landings erupt in flame. The harder you hit the ground, the bigger the blast: {radius} metres after a good fall. Titan stomps erupt too, nearly twice as wide.',
  values,
  gives: ['burning'],
  state: () => ({ ready: 0 }),
  on: {
    land(c, ev) { if (ev.speed >= HARD) erupt(c, ev.at, Math.min(1.5, ev.speed / FULL)); },
    stomp(c, ev) { erupt(c, ev.at, 1); },
  },
  ai: { range: [0, 18], warn: 0.7, cooldown: 7 },
});
