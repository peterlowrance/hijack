import { part, per } from '../../core/define';
import type { Vec } from '../../core/vec';
import { add, vec } from '../../core/vec';
import { blast, ignite } from './distiller.kit/kit';

const RADIUS = 6;
const SMALL_RADIUS = 3.5;

export default part({
  boss: 'distiller', slot: 'arm',
  name: 'Boiler Launcher',
  text: 'Every titan you steal kicks out a red-hot boiler that bounces until it meets an enemy. It blows up, sets everyone near on fire and throws out {kegs} small boilers that blow up too.',
  values: { kegs: per(4, 2, 12), damage: per(50, 20) },
  gives: ['burning'],
  unlock: { how: 'Destroy Distiller once.', when: (career) => (career.bossKills.distiller ?? 0) >= 1 },
  weapon: {
    trigger: 'auto', rate: 0.35, damage: 50, proc: 0.8,
    fire({ do: act, find, muzzle, aim, v, proc }) {
      const burst = (at: Vec, radius: number, damage: number, chance: number): void =>
        ignite(act, find, blast(act, at, radius, damage, { proc: chance, push: 9 }));
      act.shoot(muzzle, add(aim, vec(0, 0.12, 0)), {
        speed: 34, gravity: 20, radius: 0.9, bounces: 3, seconds: 2.4,
        land(target, at) {
          burst(at, RADIUS, v.damage, proc);
          // Thrown from above whoever it hit, or they would all go off against the same hull.
          const from = target ? vec(at.x, target.pos.y + target.height + 1, at.z) : add(at, vec(0, 1, 0));
          for (let i = 0; i < v.kegs; i++) {
            const a = (i / v.kegs) * Math.PI * 2;
            act.shoot(from, vec(Math.sin(a), 1, Math.cos(a)), {
              speed: 12, gravity: 22, radius: 0.4, bounces: 1, seconds: 1.5,
              land(_, there) { burst(there, SMALL_RADIUS, v.damage * 0.5, proc / 2); },
            });
          }
        },
      });
    },
  },
  ai: { range: [10, 36], warn: 0.8, cooldown: 7 },
});
