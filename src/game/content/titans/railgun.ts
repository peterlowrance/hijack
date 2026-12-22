import { titan, volume } from '../../core/define';
import { add, dist, norm, vec } from '../../core/vec';
import { blast, plant, sameDriver } from './kit/act';
import { eye, looking } from './kit/aim';
import { rail } from './kit/rail';

const RANGE = 160;
const BRACE = 0.7;
/** The ult's beam: how far, and how far apart the blasts that follow it are. */
const HORIZON = 260, SPACING = 8, BLASTS = 16;

// Hold to charge, let go to fire. One shot goes through a line of soldiers,
// shields and all. Tall, thin and slow to answer anyone who gets close.
export default titan({
  name: 'Railgun Sniper', hp: 650, speed: 7.5, dashCooldown: 3, code: 'SSWW', eliteCode: 'SSWWSW',
  hatch: vec(0, 5.05, -1.35), seat: vec(0, 5.2, -0.7),
  volumes: [
    volume('legs', 0, 3.4, 1.2), volume('body', 2.7, 6.6, 1.35),
    volume('hatch', 4.35, 5.75, 0.69, { z: -1.35 }), volume('core', 5, 6.1, 0.5, { z: 1.15, weak: true }),
  ],
  weapon: {
    trigger: 'charge', rate: 0.8, damage: 260, proc: 1,
    fire({ do: act, body, muzzle, aim, charge, damage, proc }) {
      // A quick tap is a poke. The last bit of the charge is worth the most.
      const share = 0.15 + 0.85 * charge * charge, full = charge > 0.95;
      rail(act, muzzle, aim, {
        range: RANGE, radius: 0.4, pierce: full ? 6 : 1, punch: full ? 1 : 0,
        hit(t, at, weak) { act.hit(t, share * (t.size === 'pilot' ? 45 : damage), { proc: proc * Math.max(0.3, charge), at, weak }); },
      });
      const kick = norm(vec(-aim.x, 0, -aim.z));
      if (body.grounded) body.vel = add(body.vel, kick, 7 * charge);
    },
  },
  // Digs in, then sends one enormous slug through everybody and everything breakable in line.
  power: {
    cooldown: 9,
    use(u) {
      const { do: act, body } = u, mine = sameDriver(body);
      plant(u, BRACE);
      act.after(BRACE, () => {
        if (!mine()) return;
        const aim = looking(body);
        rail(act, eye(body), aim, {
          range: RANGE, radius: 1, pierce: 24, punch: 8,
          hit(t, at) { act.hit(t, t.size === 'pilot' ? 60 : 460, { at, push: add(vec(0, 5, 0), aim, 14) }); },
        });
        body.vel = add(body.vel, norm(vec(-aim.x, 0, -aim.z)), 15);
      });
    },
  },
  // One beam across the whole map. A heartbeat later the ground it crossed blows up, from here to the far end.
  ult: {
    radius: 12,
    windup(u) { plant(u, 0.5); return 0.5; },
    strike(u) {
      const { do: act } = u, from = add(u.at, vec(0, 5, 0)), wide = u.radius / 4;
      const end = rail(act, from, u.aim, {
        range: HORIZON, radius: wide, pierce: 24, punch: 9,
        hit(t, at) { act.hit(t, t.size === 'pilot' ? 70 : 900, { at, push: add(vec(0, 8, 0), u.aim, 20) }); },
      });
      const line = norm(u.aim), length = dist(from, end), count = Math.min(BLASTS, Math.floor(length / SPACING));
      for (let n = 1; n <= count; n++) {
        const at = add(from, line, n * SPACING);
        act.after(0.35 + n * 0.05, () => blast(u, at, wide * 2, 130, 25, { push: 10 }));
      }
    },
  },
  ai: { prefer: [35, 70], burst: 1.35, rest: 1.4 },
  unlock: { how: 'Steal two titans in a row without touching the ground.', when: (career) => career.bestChain >= 2 },
});
