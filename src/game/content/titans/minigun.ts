import { titan, volume } from '../../core/define';
import { vec } from '../../core/vec';

export default titan({
  name: 'Minigun Brute', hp: 900, speed: 7, dashCooldown: 2.5, code: 'WWSD', eliteCode: 'WWSDAD',
  // Front is -z here. These match the model's weak points, which face +z, so x and z are flipped.
  hatch: vec(0, 4.8, -1.3), seat: vec(0, 5, -0.7),
  volumes: [volume('legs', 0, 3, 1.3), volume('body', 2.6, 6, 1.6), volume('hatch', 4.1, 5.5, 0.7, { z: -1.3 }), volume('core', 4.1, 5.1, 0.5, { z: 1.3, weak: true })],
  weapon: {
    trigger: 'auto', rate: 12, heat: 0.02, damage: 18, proc: 0.4,
    fire({ do: act, muzzle, aim, damage, proc }) {
      for (const hit of act.ray(muzzle, aim, { range: 90, radius: 0.3 })) {
        if (hit.target) act.hit(hit.target, damage, { proc, at: hit.at, weak: hit.weak });
      }
    },
  },
  // Placeholder for "fires without overheating": cools the gun. The titan module owns the timed version.
  power: { cooldown: 10, use({ body }) { body.titan.weapon.heat = 0; } },
  ult: {
    radius: 18,
    strike(u) { u.do.burst(u.at, u.radius, 300, { push: 12 }); },
  },
  ai: { prefer: [14, 30], burst: 1.4, rest: 1.1 },
});
