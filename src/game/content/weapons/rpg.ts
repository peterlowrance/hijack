// The plain one: point, fire, big explosion. Its own blast never hurts whoever fired it.
import { gun } from '../../core/define';

const BLAST = 5.5;
/** A rocket that hits somebody in person does this much on top, as a share of the blast. */
const DIRECT = 0.4;

export default gun({
  name: 'Rocket Launcher',
  text: 'Fires a rocket. Big explosion.',
  trigger: 'auto', rate: 0.9, mag: 3, reload: 1.8, damage: 95, proc: 0.7,
  fire({ do: act, muzzle, aim, damage, proc }) {
    act.shoot(muzzle, aim, {
      speed: 45, radius: 0.25, seconds: 3,
      land(target, at, weak) {
        if (target) act.hit(target, damage * DIRECT, { proc, at, weak });
        act.burst(at, BLAST, damage, { proc, push: 12 });
      },
    });
  },
});
