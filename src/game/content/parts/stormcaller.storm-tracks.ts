import { part, per } from '../../core/define';
import { DT } from '../../core/tuning';
import { add, vec } from '../../core/vec';
import { bolt, DEEPEST } from './stormcaller.skyfall';

/** Long enough that you are gone and whoever chases you is not. */
const WAIT = 0.7;
const RADIUS = 3;
const BIG = 1.5;
const MOST = 5;

export default part({
  boss: 'stormcaller', slot: 'legs',
  name: 'Storm Tracks',
  text: 'Every {gap} metres you travel, even in the air, lightning strikes the ground you just passed over. Each enemy it hits makes you {boost%} faster for {seconds} seconds, up to 5 times.',
  values: { gap: per(6, -1, 3), damage: per(35, 12), boost: per(0.07, 0.02, 0.13), seconds: per(3) },
  gives: ['shocked'],
  unlock: { how: 'Destroy Stormcaller once.', when: (career) => (career.bossKills.stormcaller ?? 0) >= 1 },
  state: () => ({ run: 0 }),
  // Distance, not footsteps: whoever hovers or flies leaves tracks too.
  move(c) {
    const { body, state: s } = c;
    s.run += Math.hypot(body.vel.x, body.vel.z) * DT;
    if (s.run < c.v.gap) return;
    s.run = 0;
    const at = c.find.floor(add(body.pos, vec(0, 0.5, 0)), DEEPEST);
    if (!at) return;
    bolt(c.do, c.find, at, {
      radius: RADIUS * (body.size === 'pilot' ? 1 : BIG), damage: c.v.damage, wait: WAIT,
      then(struck) { for (const _ of struck) c.do.buff('move.speed', { mul: 1 + c.v.boost, seconds: c.v.seconds, max: MOST }); },
    });
  },
  ai: { range: [8, 40], warn: 0.6, cooldown: 8 },
});
