import { middle } from '../../collision/capsule';
import { part, per } from '../../core/define';
import { add } from '../../core/vec';
import { weight } from './stormcaller.skyfall';

/** Metres between two links of the chain. */
const LINK = 12;
/** Each link carries this much of the first hit. */
const SHARE = 0.75;
/** A miss crackles where it landed for this long, then jumps to whoever is still this near. */
const CRACKLE = 0.35;
const REACH = 5;

export default part({
  boss: 'stormcaller', slot: 'arm',
  name: 'Chain Lightning Cannon',
  text: 'Every titan you steal gets a cannon whose lightning jumps from the enemy it hits to {jumps} more. Miss, and it jumps from the wall to whoever is near.',
  values: { jumps: per(4, 2, 10), damage: per(40, 10) },
  gives: ['shocked', 'arc'],
  weapon: {
    trigger: 'auto', rate: 1.2, damage: 40, proc: 1,
    fire({ do: act, find, muzzle, aim, v, proc }) {
      const chain = { jumps: v.jumps, range: LINK, amount: v.damage * SHARE };
      act.shoot(muzzle, aim, {
        speed: 75, radius: 0.5, seconds: 1.2,
        land(target, at, weak) {
          if (target) {
            act.hit(target, v.damage * weight(target), { proc, at, weak });
            act.apply(target, 'shocked');
            act.arc(target, chain);
            return;
          }
          const from = add(at, aim, -0.4);
          act.mark(from, REACH, CRACKLE);
          act.after(CRACKLE, () => {
            // A wall between you and the crackle keeps you safe.
            const near = find.near(from, REACH).find((t) => find.sees(from, middle(t)));
            if (!near) return;
            act.hit(near, v.damage * SHARE * weight(near), { proc });
            act.apply(near, 'shocked');
            act.arc(near, { ...chain, jumps: v.jumps - 1 });
          });
        },
      });
    },
  },
  ai: { range: [8, 60], warn: 0.6, cooldown: 4 },
});
