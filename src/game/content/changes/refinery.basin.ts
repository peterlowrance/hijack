// The acid drains away and there is a pit under all four pools. Two of the causeways fall in and become ramps, so you run down one,
// under the middle, and up the other. The gantry is now twice as high above the ground.
import { change } from '../../core/define';
import { dist, vec } from '../../core/vec';
import { lying, sloping } from '../../director/build';

const PIT = -7, EDGE = 27, FOOT = 9.4;

export default change({
  name: 'Drained', shout: 'The acid is draining away!', advice: 'Drop into the pit and fight there', warn: 3,
  build(b, rng) {
    const first = rng.next() < 0.5 ? 1 : -1;
    b.look(vec(0, 1, first * 16));
    b.gone('acid', vec(), 30);
    b.liquid({ look: 'acid', from: -0.4, to: PIT - 0.6, seconds: 3.2, area: { x: 0, z: 0, w: EDGE * 2, d: EDGE * 2 } });

    for (const s of [first, -first]) {
      const wait = s === first ? 1 : 1.8, low = vec(0, PIT, s * FOOT), high = vec(0, 0, s * EDGE), to = sloping(low, high, 0.9);
      b.gone('floor', vec(0, 0, s * 16), 1, wait);
      // Until then it lies hidden in the causeway.
      b.piece({ id: `ramp ${s}`, look: 'ramp', size: vec(9.8, 0.9, dist(low, high)), from: { ...to, at: vec(0, -1.5, s * 17), pitch: 0 }, to, wait, seconds: 1.2, curve: 'fall', solid: 'after' });

      // Rubble fills what is under it: nothing down there but the dark.
      for (const [i, [near, tall]] of [[15, 1.2], [19, 2.8], [23, 4.4]].entries()) {
        const mid = (s * (near + EDGE)) / 2, lies = { yaw: 0, pitch: 0, roll: 0 };
        b.piece({ id: `fill ${s} ${i}`, look: 'brick', size: vec(9.2, tall, EDGE - near), from: { ...lies, at: vec(0, PIT - 6, mid) }, to: { ...lies, at: vec(0, PIT, mid) }, wait: wait + 1, seconds: 0.4, curve: 'slide', solid: 'after' });
      }

      // A narrow way out at the far corner, for whoever is on foot. It has been down there all the time.
      const x = s * first * 24, pipe = lying(vec(x, PIT, s * 9.6), vec(x, 0.1, s * (EDGE + 0.6)), 1.6);
      b.piece({ id: `pipe ${s}`, look: 'pipe', size: vec(2.4, 19.4, 1.6), from: pipe, to: pipe, wait: 0, seconds: 0.1, curve: 'slide', solid: 'after' });

      // The wall at the head of the ramp rolls aside, to where the walls along the pit carry on into it.
      b.loosen('wallrun', vec(0, 3.5, s * 31), { id: `gate ${s}`, wait, seconds: 1.8, curve: 'slide', solid: 'both', to: { at: vec(s * first * -18, 0, s * 31) } });
    }

    for (const s of [1, -1]) {
      for (const x of [-12, 12]) b.way(vec(x, PIT, s * 13), 'Into the pit', 16);
      b.spawn('titan', vec(s * -23.8, PIT, s * first * 11));
      for (const [x, z] of [[9.5, 15], [17, 9.5], [24, 23.5], [18, 2.5]]) b.spawn('infantry', vec(s * -x, PIT, s * first * z));
    }
  },
});
