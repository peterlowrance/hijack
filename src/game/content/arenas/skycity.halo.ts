// A ring round a hole, and an island in the hole that sees all of it. Hold the
// island and everybody comes to you; stay on the ring and you can always run.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, EAST, floorWith, mirror, rail, slope, spawns } from '../../director/build';

export default arena({
  biome: 'skycity', name: 'Halo', size: vec(124, 46, 124),
  build(b) {
    floorWith(b, vec(), { x: 104, z: 104 }, [{ x: 0, z: 0, w: 58, d: 58 }]);
    b.floor(vec(0, 5, 0), vec(26, 2, 26));
    slope(b, vec(-29, 0, 0), vec(-13, 5, 0), 9, 1);
    slope(b, vec(29, 0, 0), vec(13, 5, 0), 9, 1);

    for (const s of [1, -1]) {
      rail(b, vec(-51.7, 0, s * 51.7), vec(51.7, 0, s * 51.7), [[24, 26.6], [77, 79.6]]);
      rail(b, vec(s * 51.7, 0, -51.4), vec(s * 51.7, 0, 51.4), [[24, 26.6], [76, 78.6]]);
      // Round the hole: open where the ramps are, and wherever a wall begins.
      rail(b, vec(-29, 0, s * 29.3), vec(29, 0, s * 29.3), [[8, 10.6], [27.7, 30.3], [47, 49.6]]);
      rail(b, vec(s * 29.3, 0, -29.5), vec(s * 29.3, 0, 29.5), [[8, 10.6], [24.8, 34.2], [48, 50.6]]);
      rail(b, vec(-13, 5, s * 12.7), vec(13, 5, s * 12.7), [[11.7, 14.3]]);
      for (const t of [1, -1]) rail(b, vec(s * 12.7, 5, t * 12.4), vec(s * 12.7, 5, t * 4.7));
    }

    // Eight signs hang in the hole: four in to the island, four round it.
    b.wallrun(vec(2.5, 1, -27), vec(2.5, 1, -14), 8);
    b.wallrun(vec(-2.5, 1, 27), vec(-2.5, 1, 14), 8);
    mirror('xz', (sx, sz) => b.wallrun(vec(sx * 21, 0, sz * 9), vec(sx * 9, 0, sz * 21), 8));

    // Gatehouses on the corners and halfway along.
    mirror('xz', (sx, sz) => {
      b.block(vec(sx * 40, 0, sz * 40), vec(9, 8, 9), 'tower', Math.PI / 4);
      b.block(vec(sx * 40, 0, sz * 47.8), vec(5, 4.6, 4), 'platform');
      b.block(vec(sx * 35.6, 0, sz * 47.8), vec(3, 2.2, 3), 'platform');
    });
    for (const s of [1, -1]) {
      b.block(vec(0, 0, s * 42), vec(12, 6, 5), 'tower');
      b.block(vec(8, 0, s * 42), vec(3, 3, 4), 'platform');
    }
    b.block(vec(0, 5, 0), vec(6, 3.2, 6), 'platform');

    containers(b, [[-46, 18, 1, true], [46, -20, 1, true], [20, 46, 1], [-20, -46, 1], [-33, 12, 1, true], [34, -12, 1, true]], 'cooler', vec(4, 2.4, 3), 60);
    for (const [x, z, yaw] of [[-34, -8, 1.4], [40, 8, 1.4], [-14, 35, 0.2], [14, -35, 0.2], [34, 24, 0.8], [-34, -24, 0.8], [44, -4, 0.1], [-46, 2, 1.5]]) b.breakable(vec(x, 0, z), vec(3.4, 1.2, 0.8), 40, 'planter', yaw);
    b.breakable(vec(7, 5, -8), vec(3.4, 1.2, 0.8), 40, 'planter', 0.3);
    b.breakable(vec(-7, 5, 8), vec(3.4, 1.2, 0.8), 40, 'planter', 0.3);

    b.prop('antenna', vec(-40, 8, -40), 0);
    b.prop('antenna', vec(40, 8, 40), 1);
    b.prop('antenna', vec(0, 6, -42), 2);
    b.prop('flag', vec(-50, 0, 50), 0);
    b.prop('flag', vec(50, 0, -50), 0);

    // Up on a landing, because the ring only shows its hole from above.
    b.floor(vec(-42, 4.6, 0), vec(8.6, 2, 8.6));
    slope(b, vec(-42, 0, -17), vec(-42, 4.6, -4.3), 4);
    b.spawn('pilot', vec(-40, 4.6, 0));
    spawns(b, 'titan', [[-6, 0, 5], [36, 0], [18, 40], [-20, 40], [20, -40], [-22, -36], [-36, 20], [46, 30], [42, -16], [-4, -48]]);
    spawns(b, 'infantry', [
      [48, -14], [48, 14], [10, -48], [-10, 48], [48, -48], [-48, 48], [48, 47], [-48, -48], [-10, -33], [12, 33], [33, -30], [-33, 31],
      [0, 0, 8.2], [0, 42, 6], [0, -42, 6], [40, -40, 8], [-40, 40, 8], [9, 9, 5], [-9, -9, 5],
    ]);
    spawns(b, 'air', [[20, 20, 11], [-20, -20, 11], [20, -20, 11], [58, 0, 9], [0, 58, 9]]);
    doors(b, EAST, [[50.5, -30], [50.5, 0], [50.5, 24]]);
  },
  waves: [{ budget: 12, titans: 1, when: 'start' }, { budget: 14, titans: 1, when: 'half' }, { budget: 10, titans: 1, when: 'half' }, { budget: 10, titans: 0, when: 'half' }],
});
