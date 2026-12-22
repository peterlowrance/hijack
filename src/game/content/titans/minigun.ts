import { titan, volume } from '../../core/define';
import { ticks } from '../../core/tuning';
import type { Actor } from '../../core/types';
import { add, forward, vec, yawOf } from '../../core/vec';
import { blast } from './kit/act';

const CALM = 4;
/** The ult: 16 volleys, 30 a second, for as long as the wreck stands. */
const MELT = { volleys: 16, barrels: 10 };

export default titan({
  name: 'Minigun Brute', hp: 900, speed: 7, dashCooldown: 2.5, code: 'WWSD', eliteCode: 'WWSDAD',
  // Front is -z here. These match the model's weak points, which face +z, so x and z are flipped.
  hatch: vec(0, 4.8, -1.4), seat: vec(0, 5, -0.7),
  volumes: [volume('legs', 0, 3, 1.3), volume('body', 2.6, 6, 1.6), volume('hatch', 4.1, 5.5, 0.7, { z: -1.4 }), volume('core', 4.1, 5.1, 0.5, { z: 1.3, weak: true })],
  weapon: {
    trigger: 'auto', rate: 12, heat: 0.02, damage: 18, proc: 0.4,
    fire({ do: act, muzzle, aim, damage, proc }) {
      for (const hit of act.ray(muzzle, aim, { range: 90, radius: 0.3 })) {
        if (hit.target) act.hit(hit.target, hit.target.size === 'pilot' ? 7 : damage, { proc, at: hit.at, weak: hit.weak });
      }
    },
  },
  // Rapid fire: twice the rate and no heat for a while. Also unlocks a gun that has just overheated.
  power: { cooldown: 10, use({ body }) { body.titan.noHeat = ticks(CALM); } },
  // It bursts, and until the wreck goes every barrel fires at once, in every direction.
  ult: {
    radius: 18,
    strike(u) {
      const { do: act } = u, from = add(u.at, vec(0, 5, 0)), first = yawOf(u.aim);
      // Being in the way once is enough: more rounds only look worse.
      const met = new Set<Actor>();
      blast(u, u.at, u.radius, 300, 60, { push: 12 });
      for (let n = 0; n < MELT.volleys; n++) {
        act.after((n + 1) / 30, () => {
          for (let i = 0; i < MELT.barrels; i++) {
            // The ring turns a little with every volley, and dips by turns from the horizon to the ground close by.
            const dir = forward(first + ((i + n * 0.382) / MELT.barrels) * Math.PI * 2, -0.05 - 0.1 * ((n + i) % 4));
            for (const hit of act.ray(from, dir, { range: 90, radius: 0.5, pierce: 2 })) {
              if (!hit.target || met.has(hit.target)) continue;
              met.add(hit.target);
              act.hit(hit.target, hit.target.size === 'pilot' ? 30 : 200, { proc: 0.2, at: hit.at });
            }
          }
        });
      }
    },
  },
  ai: { prefer: [14, 30], burst: 1.4, rest: 1.1 },
});
