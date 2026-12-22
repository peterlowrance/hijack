// The titan hunter. Hold to draw and let go: a half draw drops a soldier, and a
// full draw sticks in whatever it hits and blows a moment later.
import { gun } from '../../core/define';
import { add, sub, turn } from '../../core/vec';

const BLAST = 4.5;
/** Seconds a stuck arrow waits before it goes off. */
const FUSE = 0.9;

export default gun({
  name: 'Explosive Bow',
  text: 'Hold to draw, release to shoot. A fully drawn arrow sticks to what it hits, even a titan, then explodes.',
  trigger: 'charge', rate: 1.1, mag: 5, reload: 1.2, damage: 100, proc: 1,
  unlock: {
    how: 'Steal 10 titans, over any number of runs.',
    when: (career) => Object.values(career.stolen).reduce((sum, n) => sum + n, 0) >= 10,
  },
  fire({ do: act, muzzle, aim, charge, damage, proc }) {
    const full = charge >= 0.999;
    act.shoot(muzzle, aim, {
      speed: 35 + 75 * charge, gravity: 10, radius: 0.15, seconds: 2,
      land(target, at, weak) {
        if (target) act.hit(target, damage * (0.15 + 0.35 * charge), { proc, at, weak });
        if (!full) return;
        // The arrow rides whatever it is in, turning with it.
        const inside = target && turn(sub(at, target.pos), -target.yaw);
        act.mark(target ?? at, BLAST, FUSE);
        act.after(FUSE, () => {
          act.burst(target ? add(target.pos, turn(inside, target.yaw)) : at, BLAST, damage, { proc: proc * 0.6, push: 10 });
        });
      },
    });
  },
});
