// The hand closes. Three fingers bend at the knuckle: the first bone rises out of the palm, the fingertip folds down
// against it, and each becomes a bridge from the palm over a peak to the sand outside, with walls to run along both
// sides and room to slide through under the knuckle. One outer finger stays straight, and its road stays open for titans.
import { change } from '../../core/define';
import { add, vec, type Vec } from '../../core/vec';
import { lying, sloping } from '../../director/build';
import { FINGERS } from '../arenas/graveyard.hand';

const PALM = 5, BONE = 15, FOLD = 2.4;
/** How high the two middle knuckles come up, and the outer ones. */
const PEAK = 11, LOW_PEAK = 8.6;

export default change({
  name: 'The Fist', shout: 'The giant hand is closing!', advice: 'Get up on its fingers', warn: 3,
  build(b, rng) {
    const straight = rng.next() < 0.5 ? 0 : 3;
    b.look(vec(6, 10, 0));
    FINGERS.forEach(([z, angle, tall], i) => {
      if (i === straight) return;
      const dir = vec(Math.cos(angle), 0, Math.sin(angle)), at = (out: number, y: number): Vec => add(vec(-10, y, z), dir, out);
      const peak = i % 3 ? PEAK : LOW_PEAK, rise = peak - PALM, knuckle = 0.3 + Math.sqrt(BONE ** 2 - rise ** 2), foot = knuckle + 0.4 + Math.sqrt(tall ** 2 - peak ** 2), wait = i % 3 ? 0 : 0.9;
      b.loosen('limb', at(7, 0), { id: `bone.${i}`, wait, seconds: FOLD, curve: 'slide', solid: 'both', to: sloping(at(0.3, PALM), at(knuckle, peak), PALM) });
      b.loosen('fingertip', at(28.5, 0), { id: `tip.${i}`, wait, seconds: FOLD, curve: 'slide', solid: 'both', to: lying(at(foot, 0), at(knuckle + 0.4, peak), 6) });
      b.loosen('limb', at(23, 0), { id: `joint.${i}`, wait, seconds: FOLD / 2, curve: 'slide', solid: 'before', to: { at: at(23, -4.8) } });
      b.way(at(foot, 0), 'Climb up');
      b.spawn('infantry', at(knuckle - 4, peak - (rise * 4) / (knuckle - 0.3)));
    });

    // The thumb folds down on the other side: the short way up on to the palm.
    const { at, pitch } = lying(vec(-20, 0, 42.6), vec(-24.1, PALM, 31.2), 5.4);
    b.loosen('fingertip', vec(-22.6, 0, 34.6), { id: 'thumb', wait: 1.8, seconds: 1.8, curve: 'slide', solid: 'both', to: { at, pitch } });
    b.way(vec(-20, 0, 42.6), 'Climb up');

    b.spawn('titan', vec(16, 0, 0));
    b.spawn('titan', vec(-15, PALM, 3));
  },
});
