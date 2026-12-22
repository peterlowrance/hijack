import { part, per } from '../../core/define';
import { STATUS } from '../../core/status';
import { copy } from '../../core/vec';

/** The wave rolls outwards in this many rings, so you see it coming. */
const RINGS = 8;
const STEP = 0.1;
/** It hugs the ground: anyone whose feet are higher than this is over it. */
const HIGH = 1;
/** Longer than any fight. */
const FOR_GOOD = 600;

export default part({
  boss: 'icebreaker', slot: 'core',
  name: 'Permafrost Core',
  text: 'Your ults send a wave of ice {reach} metres along the ground. Soldiers it touches stay frozen until you kill them, titans for {seconds} seconds.',
  values: { reach: per(24, 6, 42), seconds: per(3, 1, 6) },
  gives: ['frozen'],
  on: {
    ultStrike(c, ev) {
      const at = copy(ev.at);
      for (let i = 1; i <= RINGS; i++) {
        c.do.after(i * STEP, () => {
          const outer = (c.v.reach * i) / RINGS, inner = (c.v.reach * (i - 1)) / RINGS;
          c.do.zone(at, {
            radius: outer, seconds: STEP * 2, every: 1,
            inside(them) {
              for (const t of them) {
                const gap = Math.hypot(t.pos.x - at.x, t.pos.z - at.z);
                if (gap + t.radius < inner || t.pos.y - at.y > HIGH) continue;
                // Titans thaw early, so ask for longer: the card's seconds are what a titan really stays frozen.
                const seconds = t.size === 'infantry' ? FOR_GOOD : t.size === 'titan' ? c.v.seconds / STATUS.frozen.lasts.titan : c.v.seconds;
                c.do.apply(t, 'frozen', { seconds });
              }
            },
          });
        });
      }
    },
  },
});
