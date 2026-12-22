import { part, per } from '../../core/define';
import { add, scale, turn } from '../../core/vec';

/** Radians between two cannonballs: 3 m apart at 20 m, so you can stand between them. */
const SPREAD = 0.15;

export default part({
  boss: 'icebreaker', slot: 'arm',
  name: 'Broadside',
  text: 'Every titan you steal gets a row of ship cannons: {balls} cannonballs at once, bouncing along the ground and bowling soldiers over.',
  values: { balls: per(5, 2, 9), damage: per(60, 20) },
  weapon: {
    trigger: 'auto', rate: 0.5, damage: 60, proc: 0.6,
    fire({ do: act, muzzle, aim, v, proc }) {
      for (let i = 0; i < v.balls; i++) {
        const dir = turn(aim, (i - (v.balls - 1) / 2) * SPREAD), push = add(scale(dir, 12), { x: 0, y: 5, z: 0 });
        act.shoot(muzzle, dir, {
          speed: 45, radius: 0.5, gravity: 18, bounces: 2, pierce: 2, seconds: 1.6,
          land(target, at, weak) { if (target) act.hit(target, v.damage, { proc, at, weak, push }); },
        });
      }
    },
  },
  ai: { range: [8, 38], warn: 0.8, cooldown: 7 },
});
