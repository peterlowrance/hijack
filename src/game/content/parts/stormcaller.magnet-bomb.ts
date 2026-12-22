import { part, per } from '../../core/define';
import { copy } from '../../core/vec';
import { weight } from './stormcaller.skyfall';

/** The drag lasts at most 0.8 s, so whoever is dragged in has half a second to dash out again. */
const FUSE = 1.3;
const BLAST = 5;

export default part({
  boss: 'stormcaller', slot: 'arm',
  name: 'Magnet Bomb',
  text: 'Every titan you steal can throw a giant magnet. It drags in every soldier within {reach} metres, then blows up. Triple damage to titans.',
  values: { reach: per(13, 3, 25), damage: per(60, 25) },
  gives: ['pulled'],
  weapon: {
    trigger: 'auto', rate: 0.4, damage: 60, proc: 1,
    fire({ do: act, muzzle, aim, v, proc }) {
      act.shoot(muzzle, aim, {
        speed: 30, radius: 1, seconds: 1.4,
        land(_, where) {
          const at = copy(where);
          act.pull(at, { radius: v.reach, speed: 20 });
          act.mark(at, BLAST, FUSE);
          act.after(FUSE, () => {
            for (const t of act.burst(at, BLAST, v.damage, { proc, push: 14 })) {
              if (weight(t) > 1) act.hit(t, v.damage * (weight(t) - 1), { proc: 0 });
            }
          });
        },
      });
    },
  },
  ai: { range: [8, 36], warn: 0.8, cooldown: 9 },
});
