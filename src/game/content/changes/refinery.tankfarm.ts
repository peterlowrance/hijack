// The tall tank in the middle bursts. Its acid fills the street between the two rows of tanks from side to side, and its own shell and
// pipes land across it. What is left of it is a hill: up from the west, down over the acid to the north.
import { change } from '../../core/define';
import { dist, vec, type Vec } from '../../core/vec';
import { lying, sloping } from '../../director/build';

/** The tank, and how high its torn foot is. Everything that flies out of it is hidden inside until then. */
const AT = vec(0, 0, 12), WIDE = 14, HIGH = 12, STUMP = 5;
/** The street, from wall to wall and up to the foot of the tank. */
const RIVER = { x: 0, z: -2.75, w: 108, d: 15.5 };

export default change({
  name: 'Burst Tank', shout: 'The big tank is bursting!', advice: 'Keep out of the acid. Take the bridges', warn: 3,
  build(b, rng) {
    // The shell falls to the north-west or to the north-east.
    const side = rng.next() < 0.5 ? -1 : 1, still = { yaw: 0, pitch: 0, roll: 0 };
    b.look(vec(0, 11, 12));
    b.gone('vat', AT);
    b.liquid({ look: 'acid', from: -0.4, to: 0.3, wait: 0.5, seconds: 3.5, area: RIVER });

    // The wave tears out the walls that hid the street from where you came in, and the one in front of the bridge.
    b.gone('wallrun', vec(-14, 0, -16.5), 1, 0.9);
    if (side > 0) b.gone('wallrun', vec(16, 0, -17.5), 1, 1);
    b.way(vec(side * 12, 0, -12.8), 'Over the bridge'); b.way(vec(-18.2, 0, 12), 'Up the tank');

    const stump = { ...still, at: AT };
    b.piece({ id: 'stump', look: 'vat', size: vec(WIDE - 0.2, STUMP, WIDE - 0.2), from: stump, to: stump, wait: 0, seconds: 0.1, curve: 'slide', solid: 'after' });
    // Its back wall still stands, and carries you to the top of the steps beside it.
    const back = { at: vec(0, STUMP, 18.4), yaw: Math.PI / 2, pitch: 0, roll: 0 };
    b.piece({ id: 'back', look: 'wallrun', size: vec(0.8, HIGH - STUMP - 0.1, WIDE - 0.4), from: back, to: back, wait: 0, seconds: 0.1, curve: 'slide', solid: 'after' });

    const plate = (id: string, high: Vec, low: Vec, wait: number): void => {
      const to = sloping(low, high, 0.9);
      b.piece({ id, look: 'platform', size: vec(6.4, 0.9, dist(low, high)), from: { ...to, at: vec(high.x * 0.6, STUMP - 2, high.z + (high.z < 12 ? 2 : 0)), pitch: -Math.PI / 2 }, to, wait, seconds: 1.3, curve: 'fall', solid: 'after' });
    };
    plate('bridge', vec(side * 3.4, STUMP, 5.4), vec(side * 12, 0, -12.4), 0.3);
    plate('way up', vec(-6.7, STUMP, 12), vec(-18.2, 0, 12), 0.7);

    for (const s of [side, -side]) {
      const wait = s === side ? 0.2 : 0.6, pipe = lying(vec(s * 18.6, 2.6, 5.6), vec(s * 18.6, 2.6, -12.8), 2.6), inside = vec(s * 3, -4, 12);
      // Pipes lead from one wall you can run on to the next.
      b.piece({ id: `pipe ${s}`, look: 'pipe', size: vec(2.6, 18.4, 2.6), from: { ...pipe, at: inside, pitch: 0 }, to: pipe, wait, seconds: 1.7, curve: 'burst', solid: 'after' });
      // Low plates, for soldiers and titans.
      b.piece({ id: `ford ${s}`, look: 'platform', size: vec(8, 0.45, 18.4), from: { at: vec(s * 2, 4, 12), yaw: 0, pitch: Math.PI / 2, roll: 0 }, to: { ...still, at: vec(s * 40, 0, -2.8) }, wait: wait + 0.4, seconds: 2, curve: 'burst', solid: 'after' });
    }

    b.spawn('titan', vec(0, STUMP, 11.5));
    for (const at of [vec(-26, 0, 7.4), vec(40, 0.45, -4.5), vec(22, 0, -36)]) b.spawn('titan', at);
    for (const at of [vec(4, STUMP, 15), vec(-4, STUMP, 15), vec(18.6, 2.6, -4), vec(-18.6, 2.6, -4), vec(40, 0.45, -6), vec(-40, 0.45, -6)]) b.spawn('infantry', at);
  },
});
