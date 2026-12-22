// Three decks, each six metres above the last. Going up you fight for every
// ramp; the signs across the gaps let you skip the queue.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, EAST, kerbs, rail, slope, spawns } from '../../director/build';

export default arena({
  biome: 'skycity', name: 'Sky Terraces', size: vec(144, 50, 98),
  build(b) {
    b.floor(vec(-46, 0, 0), vec(44, 2, 76));
    b.floor(vec(5, 6, 0), vec(34, 2, 76));
    b.floor(vec(50, 12, 0), vec(32, 2, 76));
    for (const z of [-25, 25]) slope(b, vec(-24, 0, z), vec(-12, 6, z), 9, 1);
    slope(b, vec(22, 6, 0), vec(34, 12, 0), 9, 1);
    slope(b, vec(22, 6, -31), vec(34, 12, -31), 8, 1);

    for (const s of [1, -1]) {
      rail(b, vec(-67.7, 0, s * 37.7), vec(-24, 0, s * 37.7), [[30, 32.6]]);
      rail(b, vec(-12, 6, s * 37.7), vec(22, 6, s * 37.7), [[16, 18.6]]);
      rail(b, vec(34, 12, s * 37.7), vec(65.7, 12, s * 37.7));
    }
    rail(b, vec(-67.7, 0, -37.4), vec(-67.7, 0, 37.4));
    rail(b, vec(65.7, 12, -37.4), vec(65.7, 12, 37.4));
    rail(b, vec(-24.3, 0, -37.4), vec(-24.3, 0, 37.4), [[7.7, 17.1], [36, 38.8], [57.7, 67.1]]);
    rail(b, vec(-11.7, 6, -37.4), vec(-11.7, 6, 37.4), [[7.7, 17.1], [36, 38.8], [57.7, 67.1]]);
    rail(b, vec(21.7, 6, -37.4), vec(21.7, 6, 37.4), [[2.2, 10.6], [32.7, 42.1], [51, 53.6]]);
    rail(b, vec(34.3, 12, -37.4), vec(34.3, 12, 37.4), [[2.2, 10.6], [32.7, 42.1], [51, 53.6]]);

    // Sign to sign, from the bottom deck to the top.
    b.wallrun(vec(-48, 0, 4), vec(-31, 0, 4), 7);
    b.wallrun(vec(-25, 2, -2), vec(-11, 2, -2), 9);
    b.wallrun(vec(-6, 6, 6), vec(12, 6, 10), 7.5);
    b.wallrun(vec(21, 7, 17), vec(35, 7, 17), 10);
    b.wallrun(vec(42, 12, 12), vec(58, 12, 12), 7);

    b.block(vec(-48, 0, -18), vec(12, 9, 10), 'tower');
    b.block(vec(-43, 0, -11.2), vec(3, 3.2, 3.4), 'platform');
    b.block(vec(-48, 0, -11.2), vec(5, 6.2, 3.4), 'platform');
    b.block(vec(-59, 0, 17), vec(10, 7, 8), 'tower');
    b.block(vec(-52.2, 0, 17), vec(3.6, 3.6, 5), 'platform');
    b.block(vec(6, 6, -14), vec(9, 8, 9), 'tower');
    b.block(vec(6, 6, -7.6), vec(5, 4.8, 3.4), 'platform');
    b.block(vec(1, 6, -7.2), vec(3, 2, 3), 'platform');
    b.block(vec(6, 6, 26), vec(12, 6.5, 6), 'tower');
    b.block(vec(14, 6, 26), vec(3.4, 3.2, 4), 'platform');
    b.block(vec(52, 12, -16), vec(10, 8, 10), 'tower');
    b.block(vec(52, 12, -9), vec(5, 4.8, 3.6), 'platform');
    b.block(vec(47.5, 12, -9), vec(3, 2, 3), 'platform');
    b.block(vec(54, 12, 26), vec(9, 6.5, 6), 'tower');

    containers(b, [[-34, -30, 1], [-46, 24, 1, true], [-34, 14, 1, true]], 'cooler', vec(4, 2.4, 3), 60);
    for (const [x, y, z, yaw] of [[14, 6, -26, 0.1], [-6, 6, 18, 1.5], [44, 12, -28, 0.2], [42, 12, 22, 1.5]]) b.breakable(vec(x, y, z), vec(4, 2.4, 3), 60, 'cooler', yaw);
    for (const [x, y, z, yaw] of [[-30, 0, -8, 1.5], [-56, 0, -4, 1.4], [-32, 0, 33, 0.2], [-4, 6, -26, 1.5], [16, 6, 2, 1.5], [0, 6, 33, 0.1], [40, 12, 4, 1.5], [40, 12, -6, 1.5], [60, 12, 2, 1.5]]) b.breakable(vec(x, y, z), vec(3.4, 1.2, 0.8), 40, 'planter', yaw);

    b.prop('antenna', vec(-48, 9, -18), 0);
    b.prop('antenna', vec(6, 14, -14), 1);
    b.prop('antenna', vec(52, 20, -16), 2);
    b.prop('flag', vec(-65, 0, 35), 0);
    b.prop('flag', vec(63, 12, -35), 0);

    // You land on a balcony over the edge: three decks climbing away on one side of the rail, the city far below on the other.
    b.floor(vec(-62, 5, 42.8), vec(9, 2, 8.6));
    kerbs(b, vec(-62, 5, 42.8), { x: 9, z: 8.6 }, 'east', 6);
    slope(b, vec(-44, 0, 32), vec(-58.4, 5, 42), 6);
    b.spawn('pilot', vec(-58.4, 5, 44.2));
    spawns(b, 'titan', [[-36, -20], [-32, 24], [-4, 0, 6], [14, 18, 6], [-6, -32, 6], [42, 0, 12], [58, 20, 12], [42, -20, 12], [-30, 0], [-40, 31]]);
    spawns(b, 'infantry', [
      [-30, 6], [-28, 35], [-60, -32], [-30, -34], [-46, 14],
      [18, 32, 6], [-8, 12, 6], [18, -12, 6], [0, -34, 6], [62, -30, 12], [62, 34, 12], [38, 32, 12], [62, -4, 12], [40, -34, 12],
      [-48, -18, 9], [6, -14, 14], [6, 26, 12.5], [52, -16, 20],
    ]);
    spawns(b, 'air', [[-18, 0, 13], [28, 10, 20], [28, -16, 20], [-18, -40, 10], [4, 43, 13]]);
    doors(b, EAST, [[64.5, -20, 12], [64.5, 4, 12], [64.5, 16, 12]]);
  },
  waves: [{ budget: 11, titans: 1, when: 'start' }, { budget: 18, titans: 1, when: 'half' }, { budget: 20, titans: 2, when: 'half' }],
});
