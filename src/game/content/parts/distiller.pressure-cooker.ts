import { part, per } from '../../core/define';
import { blast, ignite } from './distiller.kit/kit';

/** The fireball with no pressure at all, as a share of a full one. */
const LEAST = 0.5;
const RADIUS = 20;
/** The strike, then the whistle, then this. Time to run. */
const WHISTLE = 0.7;

export default part({
  boss: 'distiller', slot: 'core',
  name: 'Pressure Cooker',
  text: 'Damage you take builds pressure, full once you lose {hull%} of a hull. Your next ult lets it all out: up to {reach%} wider, then a fireball for up to {damage} damage, triple to titans.',
  values: { hull: per(0.5, -0.1, 0.2), reach: per(0.5, 0.15, 1.1), damage: per(70, 30) },
  gives: ['burning'],
  /** 0 to 1. */
  state: () => ({ pressure: 0 }),
  meter: (c) => c.state.pressure,
  change: { ult(c, ult) { ult.radius *= 1 + c.v.reach * c.state.pressure; } },
  on: {
    hurt(c, ev) { c.state.pressure = Math.min(1, c.state.pressure + ev.dealt / (c.body.maxHp * c.v.hull)); },
    ultStrike(c, ev) {
      if (ev.index) return;
      const force = LEAST + (1 - LEAST) * c.state.pressure, radius = RADIUS * force;
      c.state.pressure = 0;
      c.do.mark(ev.at, radius, WHISTLE);
      c.do.after(WHISTLE, () => {
        ignite(c.do, c.find, blast(c.do, ev.at, radius, c.v.damage * force, { push: 14 }), 3);
      });
    },
  },
});
