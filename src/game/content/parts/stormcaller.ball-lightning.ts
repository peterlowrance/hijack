import { part, per } from '../../core/define';
import { add, forward, vec } from '../../core/vec';
import { DEEPEST, weight } from './stormcaller.skyfall';

const SPEED = 26;
const RISE = 3;
/** They skim the ground at chest height, even when a hovering boss throws them. */
const CHEST = 1.2;
/** A ball that has done its bouncing pops, this wide. */
const POP = 3;

export default part({
  boss: 'stormcaller', slot: 'core',
  name: 'Ball Lightning Core',
  text: 'Your ults throw out {balls} balls of lightning in a ring. They bounce around, zap whoever they touch and the next two enemies near, then pop. Triple damage to titans.',
  values: { balls: per(8, 2, 16), damage: per(35, 12) },
  gives: ['shocked', 'arc'],
  unlock: { how: 'Destroy Stormcaller twice.', when: (career) => (career.bossKills.stormcaller ?? 0) >= 2 },
  on: {
    ultStrike(c, ev) {
      const from = add(c.find.floor(add(ev.at, vec(0, 0.5, 0)), DEEPEST) ?? ev.at, vec(0, CHEST, 0)), turned = c.body.intent.yaw;
      for (let i = 0; i < c.v.balls; i++) {
        const out = forward(turned + ((i + 0.5) / c.v.balls) * Math.PI * 2), aim = vec(out.x, RISE / SPEED, out.z);
        c.do.shoot(from, aim, {
          speed: Math.hypot(SPEED, RISE), radius: 0.9, gravity: 14, bounces: 5, pierce: 3, seconds: 3.5,
          land(target, at) {
            if (!target) {
              c.do.apply(c.do.burst(at, POP, c.v.damage / 2), 'shocked');
              return;
            }
            c.do.hit(target, c.v.damage * weight(target), { proc: 0.5, at });
            c.do.apply(target, 'shocked');
            c.do.arc(target, { jumps: 2, range: 9, amount: c.v.damage / 2 });
          },
        });
      }
    },
  },
});
