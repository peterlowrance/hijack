// A ring of concrete round four pools of acid. The short way is across the
// middle, along two narrow causeways or over the acid on the walls.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, EAST, floorWithAcid, mirror, slope, spawns, walkway } from '../../director/build';

/** How deep the pit is: a titan fits under open sky down there, but not under the causeway. */
const PIT = 7;

export default arena({
  biome: 'refinery', name: 'Settling Basin', size: vec(112, 40, 112),
  build(b) {
    const pools = [1, -1].flatMap((sx) => [1, -1].map((sz) => ({ x: sx * 16, z: sz * 16, w: 22, d: 22 })));
    floorWithAcid(b, { x: 112, z: 112 }, pools);

    // The pit all four pools share. Nobody sees it until the acid drains away: see content/changes/refinery.basin.ts.
    b.floor(vec(0, -PIT, 0), vec(58, 2, 58));
    for (const s of [1, -1]) {
      b.block(vec(s * 28, -PIT, 0), vec(2, PIT - 2, 58), 'terrace');
      b.block(vec(0, -PIT, s * 28), vec(54, PIT - 2, 2), 'terrace');
      // Steps out of it, against the causeway that stays, and what holds that up.
      mirror('z', (_, sz) => {
        b.block(vec(s * 25.4, -PIT, sz * 6.6), vec(3, 4.8, 3), 'platform');
        b.block(vec(s * 22.3, -PIT, sz * 6.6), vec(3, 2.5, 3), 'platform');
      });
      b.block(vec(s * 13, -PIT, 0), vec(2, PIT - 2.3, 5), 'brick');
    }
    b.block(vec(0, -PIT, 0), vec(6, PIT - 2.3, 6), 'brick');
    // A floor is only drawn from above, so the causeway gets a ceiling.
    b.block(vec(0, -2.3, 0), vec(54, 0.4, 10), 'ramp');

    // Where the causeways meet: a low stage a titan can step onto.
    b.block(vec(), vec(10, 1.1, 10), 'platform');

    // A vat stands in every pool, with a wall leading to it from either bank.
    mirror('xz', (sx, sz) => {
      b.block(vec(sx * 17, -PIT, sz * 17), vec(8, PIT + 7.5, 8), 'vat');
      b.block(vec(sx * 17, 0, sz * (17 + 5.6)), vec(3, 4.2, 3), 'platform');
      b.wallrun(vec(sx * 7, 0, sz * 27), vec(sx * 7, 0, sz * 10), 6.5);
      for (const z of [11, 26]) b.block(vec(sx * 7, -PIT, sz * z), vec(0.8, PIT, 0.8), 'pillar');
      // Pump houses at the corners: titan-sized cover, with a way onto the gantry.
      b.block(vec(sx * 42, 0, sz * 42), vec(10, 8, 10), 'brick');
      b.block(vec(sx * 42, 0, sz * 34.5), vec(5, 4.6, 4), 'platform');
      b.block(vec(sx * 37.5, 0, sz * 30.5), vec(3, 2, 3), 'platform');
    });
    b.wallrun(vec(-10, 0, -31), vec(10, 0, -31), 7);
    b.wallrun(vec(10, 0, 31), vec(-10, 0, 31), 7);

    // The gantry joins the vats to the pump houses on two sides.
    for (const s of [1, -1]) {
      walkway(b, vec(s * 21, 7.5, s * 17), vec(s * 42, 7.5, s * 17));
      walkway(b, vec(s * 42, 7.5, s * 15.5), vec(s * 42, 7.5, s * 37));
      b.block(vec(s * 42, 0, s * 15), vec(0.9, 7, 0.9), 'pillar');
      walkway(b, vec(s * -13, 7.5, s * 17), vec(s * 13, 7.5, s * 17));
      slope(b, vec(s * -42, 0, s * 20), vec(s * -42, 8, s * 37), 3.2);
    }

    containers(b, [[-46, -12, 1, true], [-38, 12, 1], [40, -6, 1], [47, 10, 1, true], [8, -46, 1], [-8, 47, 1], [-8, 49.8, 1]], 'tank', vec(5, 2.8, 2.6), 60);
    for (const [x, z] of [[-34, -8], [34, 8], [-6, -38], [6, 38], [30, -46], [-30, 47], [-47, 26], [47, -26]]) b.breakable(vec(x, 0, z), vec(1.9, 1.05, 1.9), 20, 'drums');
    for (const [x, z, yaw] of [[-32, 3, 1.5], [32, -3, 1.5], [2, -35, 0.1], [-2, 35, 0.1], [22, 40, 0.4], [-22, -40, 0.4]]) b.breakable(vec(x, 0, z), vec(3.4, 1.2, 0.8), 40, 'barrier', yaw);

    b.prop('vines', vec(37, 8, -42), 1.57);
    b.prop('vines', vec(-37, 8, 42), -1.57);
    b.prop('roots', vec(-52, 0, -30), 0.7);
    b.prop('roots', vec(52, 0, 34), 3.6);
    b.prop('ferns', vec(-30, 0, 30), 0);
    b.prop('ferns', vec(29, 0, -31), 2);
    b.prop('valve', vec(0, 1.1, 0), 0.4);

    // You come in over the pools, on a ledge high enough to see all four.
    b.block(vec(-50, 0, 0), vec(9, 4, 11), 'terrace');
    slope(b, vec(-35.5, 0, 0), vec(-45.5, 4, 0), 7, 1);
    b.spawn('pilot', vec(-48.5, 4, 0));
    spawns(b, 'titan', [[0, 0, 1.1], [0, -37], [0, 40], [34, 0], [36, -22], [-34, 24], [51, 30], [-18, -28], [44, -10], [-6, 53], [-14, -42]]);
    spawns(b, 'infantry', [
      [50, -16], [50, 16], [22, -50], [-22, 50], [-50, -48], [50, -50], [-50, 50], [24, 46], [-24, -46], [30, 28], [-30, -28],
      [17, 17, 7.5], [-17, -17, 7.5], [17, -17, 7.5], [-17, 17, 7.5], [42, -42, 8], [42, 42, 8], [30, 17, 7.5],
    ]);
    spawns(b, 'air', [[24, 0, 11], [0, 24, 12], [0, -26, 12], [48, -46, 13]]);
    doors(b, EAST, [[55, -20], [55, 0], [55, 20]]);
  },
  waves: [{ budget: 14, titans: 1, when: 'start' }, { budget: 16, titans: 1, when: 'half' }, { budget: 18, titans: 1, when: 'clear' }],
});
