// Hold the trigger and keep it on them. Nothing to learn about it.
import { gun } from '../../core/define';

export default gun({
  name: 'Machine Gun',
  text: 'Hold the trigger. Fires very fast.',
  trigger: 'auto', rate: 13, mag: 60, reload: 1.6, damage: 9, proc: 0.45,
  fire({ do: act, muzzle, aim, damage, proc }) {
    for (const hit of act.ray(muzzle, aim, { range: 70, radius: 0.12 })) if (hit.target) act.hit(hit.target, damage, { proc, at: hit.at, weak: hit.weak });
  },
});
