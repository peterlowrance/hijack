// What holds the city up gives out: everybody weighs less than half. Slabs of the ring come loose and drift into the hole.
// Two of them close corners of the ring; the others are giant steps from the ring up to the block over the island, and down again.
import { change } from '../../core/define';
import { vec, type Vec } from '../../core/vec';

const FLAT = { yaw: 0, pitch: 0, roll: 0 };
/** Below the clouds. */
const DEEP = -60;

export default change({
  name: 'Low Gravity', shout: 'Gravity is failing!', advice: 'Soon every jump goes twice as high', warn: 3,
  build(b, rng) {
    // Which two corners are closed, and which two are steps.
    const s = rng.next() < 0.5 ? 1 : -1;
    b.gravity(0.4);
    // The ring over it all, which breaks first.
    b.look(vec(0, 20, 0));
    b.loosen('platform', vec(0, 5, 0), { id: 'heart', wait: 0, seconds: 3.6, curve: 'slide', solid: 'both', to: { at: vec(0, 11.9, 0) } });

    const slab = (id: string, from: Vec, to: Vec, size: Vec, wait: number): void => b.piece({ id, look: 'platform', size, from: { ...FLAT, at: from }, to: { ...FLAT, at: to }, wait, seconds: 3.2, curve: 'slide', solid: 'after' });
    for (const e of [1, -1]) {
      const x = 23 * e, z = 23 * e * s;
      // Level with the ring, so its rail has to go or no titan could get there.
      b.gone('parapet', vec(29.3 * e, 0, 25.4 * e * s), 1.5, 1.6);
      b.gone('parapet', vec(25 * e, 0, 29.3 * e * s), 1.5, 1.6);
      slab(`corner.${e}`, vec(x, DEEP, z), vec(x, -2, z), vec(12, 2, 12), 0.6);
      slab(`low.${e}`, vec(21.5 * e, DEEP, -21.5 * e * s), vec(21.5 * e, 3.6, -21.5 * e * s), vec(8, 1.6, 8), 1);
      // These float in from outside, over the ring: the signs in the hole are in the way from below.
      slab(`high.${e}`, vec(0, 26, 92 * e), vec(0, 9, 19 * e), vec(10, 1.2, 8), 1.4);
      b.way(vec(21.5 * e, 5.2, -21.5 * e * s), 'Jump up here');
      b.spawn('titan', vec(x, 0, z));
      b.spawn('infantry', vec(21.5 * e, 5.2, -21.5 * e * s));
      b.spawn('infantry', vec(0, 10.2, 19 * e));
    }
  },
});
