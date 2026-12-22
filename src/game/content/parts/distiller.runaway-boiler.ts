import { part, per } from '../../core/define';
import { add, norm, scale, sub, vec } from '../../core/vec';
import { scald } from './distiller.kit/kit';

/** Metres between two `step` facts. */
const STRIDE = 1.5;
/** Steps to full steam: the speed comes in this many bites. */
const BITES = 5;
/** Seconds without a step before it all blows off. Long enough for a jump. */
const COOLS = 1.3;
/** Seconds one stretch of ramming lasts, and before the same enemy can be run over again. */
const RAM = 0.4;
const AGAIN = 1;

export default part({
  boss: 'distiller', slot: 'legs',
  name: 'Runaway Boiler',
  text: 'Keep moving and steam builds, on foot or in a titan. After {metres} metres you are {top%} faster and smash through everyone within {reach} metres of you. Stopping lets it out.',
  values: { metres: per(24, -3, 12), top: per(0.5, 0.1, 0.8), reach: per(1.2, 0.5, 3.2), damage: per(35, 15) },
  unlock: { how: 'Destroy Distiller twice.', when: (career) => (career.bossKills.distiller ?? 0) >= 2 },
  state: () => ({ who: 0, run: 0, stepped: 0, rams: 0, struck: new Set<number>() }),
  meter: (c) => (c.now - c.state.stepped > COOLS ? 0 : c.state.run / c.v.metres),
  on: {
    step(c) {
      const { body, state: s } = c;
      // A new pair of legs starts cold too.
      if (s.who !== body.id || c.now - s.stepped > COOLS) { s.who = body.id; s.run = 0; }
      s.stepped = c.now;
      s.run = Math.min(c.v.metres, s.run + STRIDE);
      const bites = Math.floor((s.run / c.v.metres) * BITES);
      if (bites) c.do.buff('move.speed', { mul: (1 + c.v.top) ** (1 / BITES), seconds: COOLS, max: bites });
      if (bites < BITES || c.now < s.rams) return;
      s.rams = c.now + RAM;
      c.do.zone(body, {
        radius: body.radius + c.v.reach, seconds: RAM, every: 0.1,
        inside(them) {
          for (const t of them) {
            if (s.struck.has(t.id)) continue;
            s.struck.add(t.id);
            c.do.after(AGAIN, () => s.struck.delete(t.id));
            // Out of the way, and up.
            const out = norm(sub(t.pos, body.pos));
            scald(c.do, t, c.v.damage, { proc: 0.5, push: add(scale(vec(out.x, 0, out.z), 11), vec(0, 7, 0)) });
          }
        },
      });
    },
  },
  ai: { range: [8, 40], warn: 0.7, cooldown: 9 },
});
