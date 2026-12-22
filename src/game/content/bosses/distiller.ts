import { boss, volume } from '../../core/define';
import { add, turn, vec, yawOf, type Vec } from '../../core/vec';
import type { Verbs } from '../../core/verbs';

/** Burns whoever stands in it and softens their armour. Pilots can jump out of it in one hop. */
function puddle(act: Verbs, at: Vec, radius: number, seconds: number): void {
  act.zone(at, {
    radius, seconds, every: 0.5,
    inside(them) {
      for (const t of them) {
        if (t.pos.y - at.y > 1) continue;
        act.hit(t, 9, { proc: 0 });
        act.apply(t, 'melted', { seconds: 2 });
      }
    },
  });
}

export default boss({
  name: 'Distiller', biome: 'refinery', hp: 17000, speed: 4.5, parts: 3,
  // The boiler in its chest is far bigger than the others' cores.
  volumes: [
    volume('legs', 0, 5, 1.6, { x: 1.9 }), volume('legs', 0, 5, 1.6, { x: -1.9 }), volume('body', 4.2, 11, 3),
    volume('arm', 7, 10.2, 1.3, { x: 3.6, z: -0.5, weak: true }), volume('arm', 7, 10.2, 1.3, { x: -3.6, z: -0.5, weak: true }), volume('arm', 10.2, 12.4, 1, { z: 1.2, weak: true }),
    volume('core', 5, 9.4, 1.7, { z: -2, weak: true }), volume('core', 6, 8.6, 1.2, { z: 2.5, weak: true }), volume('core', 3.2, 5, 0.8, { z: -1.8, weak: true }),
    volume('legs', 2.4, 4.4, 1.15, { x: 1.9, z: -1.7, weak: true }), volume('legs', 2.4, 4.4, 1.15, { x: -1.9, z: -1.7, weak: true }),
  ],
  // Three gobs of acid that come down at three distances along its aim, each leaving a small pool.
  weapon: {
    trigger: 'auto', rate: 3, damage: 34, proc: 1,
    fire({ do: act, muzzle, aim, damage, proc }) {
      for (const speed of [24, 31, 40]) {
        act.shoot(muzzle, add(aim, vec(0, 0.12, 0)), {
          speed, radius: 0.6, gravity: 12,
          land(target, at) {
            if (target) act.hit(target, damage, { proc, at });
            else puddle(act, at, 2.6, 3);
          },
        });
      }
    },
  },
  ai: { range: [0, 60], warn: 0.6, cooldown: 3.5 },
  // The boiler blows: a blast close by, and eight gobs of acid flung out in a ring.
  ult: {
    radius: 13,
    windup: () => 1.6,
    strike(u) {
      u.do.burst(u.at, u.radius, 60, { push: 12 });
      const from = yawOf(u.aim) + u.index * 0.4;
      for (let i = 0; i < 8; i++) {
        u.do.shoot(add(u.at, vec(0, 8)), turn(vec(0, 0.8, -1), from + (i / 8) * Math.PI * 2), {
          speed: i % 2 ? 15 : 20, radius: 0.8, gravity: 16,
          land(target, at) {
            if (target) u.do.hit(target, 40, { at });
            puddle(u.do, at, 4.5, 7);
          },
        });
      }
    },
  },
  ultCooldown: 20,
  phases: [
    { below: 1, speed: 1, rest: 1.5 },
    { below: 0.66, speed: 1.15, rest: 1.1, reinforce: { rocket: 2, grunt: 3 } },
    { below: 0.33, speed: 1.3, rest: 0.75, reinforce: { drone: 4, shield: 2 } },
  ],
});
