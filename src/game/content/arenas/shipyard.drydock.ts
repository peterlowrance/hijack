// Two ships on the blocks with one wide lane between them. The first arena most
// people see, so it is the plainest: a lane for titans, a high road above it.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, EAST, slope, spawns, walkway } from '../../director/build';

export default arena({
  biome: 'shipyard', name: 'Dry Dock', size: vec(116, 40, 84),
  build(b) {
    b.floor(vec(), vec(116, 2, 84));
    b.block(vec(-8, 0, -24), vec(56, 13, 10), 'hull');
    b.block(vec(12, 0, 24), vec(52, 10, 10), 'hull');

    // The high road: a walkway along each ship and a bridge between them.
    walkway(b, vec(-36, 7.5, -17.5), vec(20, 7.5, -17.5));
    walkway(b, vec(-14, 7.5, 17.5), vec(38, 7.5, 17.5));
    walkway(b, vec(3, 7.5, -16), vec(3, 7.5, 16));
    for (const [x, z] of [[-30, -16.6], [-10, -16.6], [18, -16.6], [-12, 16.6], [16, 16.6], [36, 16.6], [3, -8], [3, 8]]) b.block(vec(x, 0, z), vec(0.8, 7, 0.8), 'pillar');
    slope(b, vec(-50, 0, -17.5), vec(-36, 7.5, -17.5), 3);
    slope(b, vec(52, 0, 17.5), vec(38, 7.5, 17.5), 3);
    b.block(vec(-31, 7.5, -17.6), vec(2.4, 2.8, 2.2), 'platform');
    b.block(vec(4, 10, 24), vec(12, 5, 6), 'deckhouse');

    // Four walls that zigzag up the lane from the way in to the exits.
    b.wallrun(vec(-46, 0, 14), vec(-26, 0, 14), 7);
    b.wallrun(vec(-18, 0, 3), vec(-2, 0, 3), 8.5);
    b.wallrun(vec(10, 0, -4), vec(31, 0, -4), 8);
    b.wallrun(vec(37, 0, -10), vec(53, 0, -10), 7);

    containers(b, [[-32, -7, 2], [-31, -10, 1], [-15, 11, 1, true], [16, 8, 2], [16, 10.8, 1], [40, -14, 2, true], [43, -14, 1, true], [38, 6, 1], [-50, 24, 2], [-44, 27, 1, true]]);
    containers(b, [[-24, -37, 1], [6, -34, 2, true], [34, 34, 1], [-4, 37, 1, true]]);
    for (const [x, z, yaw] of [[-10, -8, 0.2], [22, 0, 1.5], [46, 3, 1.4], [-38, 2, 1.2]]) b.breakable(vec(x, 0, z), vec(3.4, 1.15, 0.8), 40, 'barrier', yaw);
    b.breakable(vec(-22, 0, -13), vec(1.9, 1.05, 1.9), 20, 'drums');
    b.breakable(vec(45, 0, 24), vec(5, 3, 3.4), 90, 'cabin', 0.3);
    b.block(vec(30, 0, 3), vec(22, 0.06, 11), 'ice');
    b.block(vec(-6, 0, -36), vec(44, 0.06, 8), 'ice');

    b.block(vec(-52, 0, -10), vec(0.9, 10, 0.9), 'floodlight', 0.9);
    b.block(vec(50, 0, -22), vec(0.9, 10, 0.9), 'floodlight', -2.2);
    b.prop('chain', vec(3, 7, 4), 0.4);
    b.prop('snowdrift', vec(-44, 0, 17), 0.2);
    b.prop('anchor', vec(28, 0, -20), 0.8);
    b.prop('propeller', vec(24, 0, -24), 1.57);

    b.spawn('pilot', vec(-54, 0, 0));
    spawns(b, 'titan', [[-6, -7], [28, 8], [45, -6], [-12, -36], [18, 36], [-34, -1], [42, 10], [-38, 9]]);
    spawns(b, 'infantry', [
      [-20, -12], [18, -12], [34, -20], [50, 8], [-34, -34], [14, -35], [30, 36], [-14, 36], [48, -34], [48, 32], [-24, 16],
      [-20, -17.5, 7.5], [10, -17.5, 7.5], [3, 0, 7.5], [28, 17.5, 7.5], [-14, -24, 13], [24, 24, 10],
    ]);
    spawns(b, 'air', [[-20, -32, 17], [30, -30, 15], [10, 32, 14], [48, 0, 13]]);
    doors(b, EAST, [[57, -14], [57, 0], [57, 14]]);
  },
  waves: [{ budget: 11, titans: 1, when: 'start' }, { budget: 15, titans: 1, when: 'half' }, { budget: 18, titans: 1, when: 'clear' }],
});
