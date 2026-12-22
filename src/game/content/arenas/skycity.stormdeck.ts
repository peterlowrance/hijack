// Stormcaller's arena: a landing deck shaped like a cross, four wells in the
// floor, and lightning rods to stand behind. It hovers over holes. You do not.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, EAST, floorWith, mirror, rail, slope, spawns } from '../../director/build';

export default arena({
  biome: 'skycity', name: 'Storm Deck', size: vec(128, 50, 128),
  build(b) {
    floorWith(b, vec(), { x: 108, z: 68 }, [1, -1].flatMap((sx) => [1, -1].map((sz) => ({ x: sx * 29, z: sz * 23, w: 11, d: 11 }))));
    for (const s of [1, -1]) {
      b.floor(vec(0, 0, s * 44), vec(68, 2, 20));
      rail(b, vec(-33.7, 0, s * 53.7), vec(33.7, 0, s * 53.7), [[20, 22.6], [45, 47.6]]);
      rail(b, vec(s * 53.7, 0, -33.7), vec(s * 53.7, 0, 33.7), [[20, 22.6], [45, 47.6]]);
      for (const t of [1, -1]) {
        rail(b, vec(s * 34.3, 0, t * 53.4), vec(s * 34.3, 0, t * 36));
        rail(b, vec(s * 53.4, 0, t * 34.3), vec(s * 36, 0, t * 34.3));
      }
    }

    mirror('xz', (sx, sz) => {
      // Over a well, then out round the corner of the cross.
      b.wallrun(vec(sx * 29, 0, sz * 14), vec(sx * 29, 0, sz * 32), 8);
      b.wallrun(vec(sx * 37, 0, sz * 42.5), vec(sx * 46, 0, sz * 36.3), 8);
      b.block(vec(sx * 12, 0, sz * 44), vec(3, 15, 3), 'rod');
      b.block(vec(sx * 44, 0, sz * 12), vec(3, 15, 3), 'rod');
      b.block(vec(sx * 22, 0, sz * 46), vec(8, 7, 6), 'tower');
    });
    for (const s of [1, -1]) b.wallrun(vec(s * 36, 0, -7), vec(s * 36, 0, 7), 7);
    // Low control decks north and south: height, and somewhere to find health.
    for (const s of [1, -1]) {
      b.block(vec(0, 0, s * 47), vec(14, 4, 8), 'platform');
      slope(b, vec(s * -16, 0, s * 39.5), vec(s * -5, 4, s * 44.5), 3);
      b.breakable(vec(s * 46, 0, s * -26), vec(4, 2.4, 3), 60, 'cooler', 0.2);
    }
    containers(b, [[-15, -14, 1], [15, 14, 1], [16, -15, 1, true], [-16, 15, 1, true]], 'cooler', vec(4, 2.4, 3), 90);
    for (const [x, z, yaw] of [[-46, 5, 1.5], [46, -5, 1.5], [0, -30, 0.1], [0, 30, 0.1], [-21, -8, 1.2], [20, 2, 1.5]]) b.breakable(vec(x, 0, z), vec(3.4, 1.2, 0.8), 40, 'planter', yaw);

    b.prop('antenna', vec(-22, 7, -46), 0);
    b.prop('antenna', vec(22, 7, 46), 1);
    b.prop('flag', vec(-51, 0, 31), 0);
    b.prop('flag', vec(51, 0, -31), 0);

    // Between the first two wells, with the open deck ahead.
    b.spawn('pilot', vec(-32, 0, 0));
    // The first one is where the boss belongs.
    spawns(b, 'titan', [[8, 0], [-38, -12], [-38, 14], [38, -14], [38, 14], [0, -36], [0, 36], [38, -30], [-18, 8], [-8, 18], [24, -16]]);
    spawns(b, 'infantry', [
      [50, 6], [50, -20], [50, 24], [-50, -26], [-50, 26], [30, -50], [-30, 50], [30, 50], [-30, -50], [12, -36], [-12, 36],
      [4, 47, 4], [-4, -47, 4], [-4, 47, 4], [4, -47, 4],
    ]);
    spawns(b, 'air', [[46, 46, 10], [-46, -46, 10], [46, -46, 10], [-46, 46, 10]]);
    doors(b, EAST, [[52.5, -8], [52.5, 2], [52.5, 16]]);
  },
  waves: [],
});
