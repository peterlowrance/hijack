import { boss, volume } from '../../core/define';
import { add, forward, turn, vec, yawOf } from '../../core/vec';

export default boss({
  name: 'Icebreaker', biome: 'shipyard', hp: 14000, speed: 6, parts: 3,
  // What glows is listed by slot, in the order parts are mounted: three shoulders, three cores, two knees.
  volumes: [
    volume('legs', 0, 5, 1.5, { x: 1.7 }), volume('legs', 0, 5, 1.5, { x: -1.7 }), volume('body', 4.2, 11, 3),
    volume('arm', 7.6, 10.2, 1.2, { x: 3.4, z: -0.6, weak: true }), volume('arm', 7.6, 10.2, 1.2, { x: -3.4, z: -0.6, weak: true }), volume('arm', 10, 12, 1, { z: 1, weak: true }),
    volume('core', 5.6, 8, 1.1, { z: -2.6, weak: true }), volume('core', 6, 8.4, 1.1, { z: 2.6, weak: true }), volume('core', 3.4, 5, 0.8, { z: -1.8, weak: true }),
    volume('legs', 2.4, 4.4, 0.9, { x: 1.7, z: -1.2, weak: true }), volume('legs', 2.4, 4.4, 0.9, { x: -1.7, z: -1.2, weak: true }),
  ],
  // Three slow shards of ice side by side: stand still and one hits you.
  weapon: {
    trigger: 'auto', rate: 2, damage: 34, proc: 1,
    fire({ do: act, muzzle, aim, damage, proc }) {
      for (const yaw of [-0.12, 0, 0.12]) {
        act.shoot(muzzle, turn(aim, yaw), { speed: 32, radius: 0.4, land(target, at) { if (target) act.hit(target, damage, { proc, at }); } });
      }
    },
  },
  ai: { range: [0, 60], warn: 0.5, cooldown: 3 },
  // Both fists into the ice. The slam is the circle you see; then a crack of ice spikes runs out along its aim.
  ult: {
    radius: 14,
    windup: () => 1.2,
    strike(u) {
      u.do.burst(u.at, u.radius, 110, { push: 14 });
      const course = forward(yawOf(u.aim));
      for (let i = 1; i <= 6; i++) u.do.after(i * 0.12, () => u.do.burst(add(add(u.at, course, u.radius + i * 4), vec(0, 0.5)), 3, 50, { push: 8 }));
    },
  },
  ultCooldown: 22,
  phases: [
    { below: 1, speed: 1, rest: 1.5 },
    { below: 0.66, speed: 1.15, rest: 1.1, reinforce: { grunt: 6 } },
    { below: 0.33, speed: 1.3, rest: 0.7, reinforce: { grunt: 4, shield: 2 } },
  ],
});
