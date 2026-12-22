import { titan, volume } from '../../core/define';
import type { Actor, UltUse } from '../../core/types';
import { add, norm, vec } from '../../core/vec';
import { against, big, charge, plant, sameDriver } from './kit/act';
import { looking } from './kit/aim';

const LUNGE = { length: 20, speed: 52, damage: 150, pilot: 30 };
const DRAW = 0.3;

const shove = (t: Actor): number => (big(t) ? 160 : 14);

// One enormous blade and the fastest legs in the game. It has to be close, and it has the least hull to lose on the way.
export default titan({
  name: 'Duelist', hp: 750, speed: 10, dashCooldown: 1.4, code: 'DASW', eliteCode: 'DASWDA',
  // It stands bent forward, so the hatch is low and far out in front and the reactor is up on its back.
  hatch: vec(0, 3.4, -1.7), seat: vec(0, 3.8, -1.2),
  volumes: [
    volume('legs', 0, 2.6, 1.2), volume('body', 2, 5.9, 1.35, { z: -0.4 }),
    volume('hatch', 2.7, 4.1, 0.69, { z: -1.7 }), volume('core', 4.2, 5.3, 0.55, { z: 0.75, weak: true }),
  ],
  weapon: {
    trigger: 'auto', rate: 1.5, damage: 130, proc: 1,
    fire({ do: act, find, muzzle, aim, damage, proc }) {
      const range = 8.5;
      act.cone(muzzle, aim, { range, angle: 1, amount: against(find, muzzle, range, damage, 32), proc });
    },
  },
  // Straight at them, cutting everyone it passes. Shots that meet it on the way go back where they came from.
  power: {
    cooldown: 5,
    use(u) {
      const { do: act, body } = u;
      const seconds = charge(u, u.aim, {
        length: LUNGE.length, speed: LUNGE.speed, swath: 3.6, smash: 120,
        each(t, dir) { act.hit(t, t.size === 'pilot' ? LUNGE.pilot : LUNGE.damage, { push: add(vec(0, 5, 0), dir, shove(t)) }); },
      });
      act.pose('lunge', seconds + 0.3);
      act.deflect({ seconds: seconds + 0.25, land(target, at, weak) { if (target) act.hit(target, 60, { at, weak }); } });
    },
  },
  // Draws, crosses half the arena in one step cutting everything it passes, and turns the last of the swing into a wave.
  ult: {
    radius: 24,
    windup(u) {
      const { do: act, body } = u, mine = sameDriver(body);
      plant(u, DRAW);
      act.pose('lunge', DRAW + 0.45);
      act.deflect({ seconds: DRAW + 0.5, land(target, at, weak) { if (target) act.hit(target, 60, { at, weak }); } });
      act.after(DRAW, () => {
        if (!mine()) return;
        charge(u, looking(body), {
          length: 40, speed: 95, swath: 6, smash: Infinity,
          each(t, dir) { act.hit(t, t.size === 'pilot' ? 55 : 480, { proc: 0.5, push: add(vec(0, 8, 0), dir, shove(t)) }); },
        });
      });
      return DRAW + 0.45;
    },
    strike: finish,
  },
  ai: { prefer: [2, 6.5], burst: 1, rest: 0.7 },
  unlock: { how: 'Steal 10 titans.', when: (career) => Object.values(career.stolen).reduce((sum, n) => sum + n, 0) >= 10 },
});

/** Two crossing cuts in front, then a blade of air that keeps going. */
function finish(u: UltUse): void {
  const { do: act, find } = u, from = add(u.at, vec(0, 3, 0)), dir = norm(vec(u.aim.x, 0, u.aim.z));
  const cut = (amount: number): void => { act.cone(from, dir, { range: u.radius, angle: 1.2, amount: against(find, from, u.radius, amount, 30), proc: 0 }); };
  cut(260);
  act.after(0.14, () => cut(200));
  act.shoot(from, dir, {
    speed: 58, radius: u.radius / 6, seconds: 1.1, pierce: 24,
    land(t, at) { if (t) act.hit(t, t.size === 'pilot' ? 40 : 240, { at, proc: 0, push: add(vec(0, 6, 0), dir, shove(t)) }); },
  });
}
