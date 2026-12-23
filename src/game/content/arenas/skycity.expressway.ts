// A flying road, long and narrow, with bites taken out of it. The fight only
// goes two ways, so everything here is about getting round the side.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, EAST, floorWith, kerbs, rail, slope, spawns, walkway } from '../../director/build';

export default arena({
  biome: 'skycity', name: 'The Expressway', size: vec(180, 44, 88),
  build(b) {
    for (const s of [1, -1]) {
      floorWith(b, vec(s * 45), { x: 62, z: 26 }, [{ x: s * 24, z: s * 8, w: 13, d: 10.02 }]);
      // The middle is laid in pieces, because some of it may fall: changes/skycity.expressway.ts.
      for (const x of [-10.5, -3.5, 3.5, 10.5]) b.floor(vec(x, 0, s * 9), vec(7, 2, 8));
      b.floor(vec(s * 10.5), vec(7, 2, 10));
    }
    b.floor(vec(), vec(14, 2, 10));
    // Landing pads hang off the sides, each on two short bridges.
    const pads = [{ x: -24, z: -28, s: -1 }, { x: 24, z: 28, s: 1 }, { x: -58, z: 27, s: 1 }, { x: 58, z: -27, s: -1 }];
    for (const { x, z, s } of pads) {
      b.floor(vec(x, 0, z), vec(36, 2, 16));
      const edge = Math.abs(z) - 8, long = edge - 13;
      for (const dx of [-13, 13]) {
        b.floor(vec(x + dx, 0, s * (13 + long / 2)), vec(8, 2, long));
        for (const side of [-1, 1]) if (dx * side < 0) rail(b, vec(x + dx + side * 3.8, 0, s * 13), vec(x + dx + side * 3.8, 0, s * edge));
      }
      rail(b, vec(x - 18, 0, z + s * 7.7), vec(x + 18, 0, z + s * 7.7), [[16.7, 19.3]]);
      rail(b, vec(x - 17.7, 0, z - 8), vec(x - 17.7, 0, z + 8));
      rail(b, vec(x + 17.7, 0, z - 8), vec(x + 17.7, 0, z + 8));
      rail(b, vec(x - 9, 0, s * (edge + 0.3)), vec(x + 9, 0, s * (edge + 0.3)), [[7.7, 10.3]]);
    }
    // The road's own rails, open at the bridges, the bites and where the signs hang.
    for (const s of [1, -1]) {
      const at = (x: number): number => x * s;
      rail(b, vec(at(-76), 0, s * 12.7), vec(at(76), 0, s * 12.7), [[0, 0.1], [1, 9], [27, 35], [48, 50.6], [83, 91], [93.5, 106.5], [109, 117], [130, 132.6]]);
    }

    b.wallrun(vec(-39, 0, 15.5), vec(-23, 0, 15.5), 7.5);
    b.wallrun(vec(-31, 0, -7), vec(-17, 0, -7), 8);
    b.wallrun(vec(-6, 0, -15.5), vec(12, 0, -15.5), 7.5);
    b.wallrun(vec(17, 0, 7), vec(31, 0, 7), 8);
    b.wallrun(vec(-10, 0, 15.5), vec(6.5, 0, 15.5), 7.5);
    b.wallrun(vec(42, 0, 15.5), vec(62, 0, 15.5), 7.5);

    // Overhead signs: legs outside the lanes, a walk along the top.
    for (const x of [-56, 0, 54]) {
      for (const z of [-11.4, 11.4]) b.block(vec(x, 0, z), vec(1.4, 8.5, 1.4), 'pillar');
      walkway(b, vec(x, 9, -13), vec(x, 9, 13), 2.4);
      b.block(vec(x + 5.5, 0, 11), vec(2.8, 3.2, 2.6), 'platform');
      b.block(vec(x + 2.7, 0, 11), vec(2.6, 6.2, 2.6), 'platform');
    }
    // Piers down the middle, as wide as a titan and no wider.
    for (const [x, z] of [[-42, -3], [-10, 2], [10, -2], [60, -2]]) b.block(vec(x, 0, z), vec(5, 7.5, 3.4), 'tower');
    b.block(vec(-24, 0, -31), vec(7, 7, 6), 'tower');
    b.block(vec(24, 0, 31), vec(7, 7, 6), 'tower');

    containers(b, [[-66, 8, 1], [-38, 8, 1], [-12, -8, 1], [14, 8, 1], [38, -7, 1], [68, 7, 1]], 'truck', vec(7, 3.2, 2.6), 90);
    for (const [x, z, yaw] of [[-48, -5, 0.3], [-34, 3, 1.2], [-18, 9, 0.1], [-4, 6, 0.6], [4, -6, 2.8], [18, -4, 0.2], [34, 4, 1.8], [46, 6, 0.4], [64, -6, 2.9], [-66, 24, 0.5], [66, -24, 0.4]]) b.breakable(vec(x, 0, z), vec(4.4, 1.5, 2), 40, 'car', yaw);

    b.prop('flag', vec(-74, 0, 11), 0);
    b.prop('flag', vec(74, 0, 11), 0);
    b.prop('antenna', vec(-24, 7, -31), 0);
    b.prop('antenna', vec(24, 7, 31), 1);

    // A landing off the end of the road and above it: the whole flyover ahead, the city it flies over beside it.
    b.floor(vec(-84.5, 5, -7.5), vec(8.6, 2, 8.6));
    kerbs(b, vec(-84.5, 5, -7.5), { x: 8.6, z: 8.6 }, 'east', 7);
    slope(b, vec(-62.5, 0, -6.5), vec(-80.4, 5, -7.5), 7);
    b.spawn('pilot', vec(-81.8, 5, -9.4));
    spawns(b, 'titan', [[-50, 6], [-26, 6], [-34, -26], [4, 3], [24, -6], [34, 25], [47, -5], [62, -28], [-54, 27], [50, 10], [-60, 1]]);
    spawns(b, 'infantry', [
      [-42, -8], [-14, 6], [14, -9], [40, 8], [70, -9], [72, 0], [-16, -30], [14, 30], [70, -30], [48, -30], [-70, 29], [-46, 30], [-38, -31], [36, 32],
      [-56, 0, 9], [0, 0, 9], [54, 0, 9],
    ]);
    spawns(b, 'air', [[-24, 22, 9], [26, -22, 9], [0, -30, 8], [0, 30, 8], [76, 24, 8]]);
    doors(b, EAST, [[74.5, -9], [74.5, 0], [74.5, 9]]);
  },
  waves: [{ budget: 10, titans: 1, when: 'start' }, { budget: 12, titans: 1, when: 'half' }, { budget: 9, titans: 1, when: 'half' }, { budget: 10, titans: 1, when: 'clear' }],
});
