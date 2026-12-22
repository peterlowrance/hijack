import { boss, volume } from '../../core/define';
import { add, forward, vec, yawOf } from '../../core/vec';

export default boss({
  name: 'Stormcaller', biome: 'skycity', hp: 18500, speed: 9, parts: 3,
  // Slimmer than the others, and in the air: harder to hit until something breaks and it drops.
  volumes: [
    volume('legs', 0, 5.4, 1.1, { x: 1.4 }), volume('legs', 0, 5.4, 1.1, { x: -1.4 }), volume('body', 5, 10, 2.2), volume('head', 9.6, 11.6, 0.8),
    volume('arm', 5.4, 9, 1, { x: 3, z: -0.4, weak: true }), volume('arm', 5.4, 9, 1, { x: -3, z: -0.4, weak: true }), volume('arm', 9.6, 11.4, 0.9, { z: 1.6, weak: true }),
    volume('core', 7, 9, 1, { z: -1.8, weak: true }), volume('core', 7, 9, 1, { z: 1.8, weak: true }), volume('core', 4.8, 6.4, 0.8, { z: -1.4, weak: true }),
    volume('legs', 0, 2, 0.95, { x: 1.4, z: -0.4, weak: true }), volume('legs', 0, 2, 0.95, { x: -1.4, z: -0.4, weak: true }),
  ],
  // A stream of sparks at where you are: keep moving sideways.
  weapon: {
    trigger: 'auto', rate: 8, damage: 18, proc: 0.4,
    fire({ do: act, muzzle, aim, damage, proc }) {
      act.shoot(muzzle, aim, {
        speed: 55, radius: 0.35,
        land(target, at) { if (target) { act.hit(target, damage, { proc, at }); act.apply(target, 'shocked', { seconds: 1 }); } },
      });
    },
  },
  ai: { range: [0, 60], warn: 0.5, cooldown: 3 },
  // Lightning marches outwards along five lines. Stand between two of them.
  ult: {
    radius: 30,
    windup: () => 1.5,
    strike(u) {
      const from = yawOf(u.aim) + u.index * (Math.PI / 5), ground = u.find.floor(add(u.at, vec(0, 0.5, 0)), 10) ?? u.at;   // called from the air, it strikes the floor below
      for (let step = 0; step < 7; step++) {
        u.do.after(step * 0.16, () => {
          for (let ray = 0; ray < 5; ray++) {
            const at = add(ground, forward(from + (ray / 5) * Math.PI * 2), 4 + step * 4.4);
            for (const t of u.do.burst(at, 2.8, 64, { push: 7 })) u.do.apply(t, 'shocked');
          }
        });
      }
    },
  },
  ultCooldown: 18,
  phases: [
    { below: 1, speed: 1, rest: 1.3 },
    { below: 0.66, speed: 1.1, rest: 1, reinforce: { drone: 4, grunt: 2 } },
    { below: 0.33, speed: 1.25, rest: 0.6, reinforce: { sniper: 1, drone: 4 } },
  ],
});
