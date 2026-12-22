import { boss, volume } from '../../core/define';
import { turn } from '../../core/vec';

export default boss({
  name: 'Icebreaker', biome: 'shipyard', hp: 6000, speed: 5, parts: 3,
  volumes: [volume('legs', 0, 5, 2), volume('body', 4, 11, 3), volume('core', 6, 8, 1, { z: -2.6, weak: true })],
  // Three slow shards side by side: stand still and one hits you. Its arms are the real threat, but it can roll none.
  weapon: {
    trigger: 'auto', rate: 2, damage: 12, proc: 1,
    fire({ do: act, muzzle, aim, damage, proc }) {
      for (const yaw of [-0.12, 0, 0.12]) {
        act.shoot(muzzle, turn(aim, yaw), { speed: 32, radius: 0.4, land(target, at) { if (target) act.hit(target, damage, { proc, at }); } });
      }
    },
  },
  ai: { range: [0, 60], warn: 0.5, cooldown: 3 },
  // A plain slam. The cores it rolled change it exactly as they will change yours.
  ult: { radius: 14, strike(u) { u.do.burst(u.at, u.radius, 70, { push: 14 }); } },
  ultCooldown: 22,
  phases: [
    { below: 1, speed: 1, rest: 1.6 },
    { below: 0.66, speed: 1.15, rest: 1.2, reinforce: { grunt: 6 } },
    { below: 0.33, speed: 1.3, rest: 0.8, reinforce: { grunt: 4, shield: 2 } },
  ],
});
