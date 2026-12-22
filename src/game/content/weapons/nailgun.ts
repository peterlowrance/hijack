import { gun } from '../../core/define';

export default gun({
  name: 'Nailgun', text: 'Fires fast. Best at setting off on-hit upgrades.',
  trigger: 'auto', rate: 13, mag: 45, reload: 1.4, damage: 7, proc: 0.45,
  fire({ do: act, muzzle, aim, damage, proc }) {
    act.shoot(muzzle, aim, {
      speed: 95, seconds: 1.2,
      land(target, at, weak) { if (target) act.hit(target, damage, { proc, at, weak }); },
    });
  },
});
