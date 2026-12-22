// Boats frozen into an open harbour. Hardly any walls and ice nearly
// everywhere: on foot you live by sliding, and by the bergs you can hide behind.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, EAST, slope, spawns, walkway } from '../../director/build';

export default arena({
  biome: 'shipyard', name: 'Frozen Harbour', size: vec(124, 40, 108),
  build(b) {
    b.floor(vec(), vec(124, 2, 108));
    b.block(vec(-12, 0, 0), vec(66, 0.06, 60), 'ice');

    // Two long piers with the exits between them.
    b.block(vec(36, 0, -30), vec(52, 4, 9), 'quay');
    b.block(vec(36, 0, 30), vec(52, 4, 9), 'quay');
    slope(b, vec(0, 0, -30), vec(10, 4, -30), 7);
    slope(b, vec(0, 0, 30), vec(10, 4, 30), 7);
    b.block(vec(44, 4, -31), vec(10, 6, 6), 'deckhouse');
    b.block(vec(28, 4, 31), vec(10, 6, 6), 'deckhouse');
    b.breakable(vec(36.5, 4, -31), vec(3, 2.6, 2.6), 30, 'crate');
    b.breakable(vec(20.5, 4, 31), vec(3, 2.6, 2.6), 30, 'crate');
    b.wallrun(vec(14, 4, -25.4), vec(36, 4, -25.4), 6);
    b.wallrun(vec(22, 4, 25.4), vec(46, 4, 25.4), 6);

    // A trawler in the middle, a tug and a barge further out, all lying as the ice left them.
    b.block(vec(-8, 0, 0), vec(28, 6, 8), 'hull', 0.5);
    b.block(vec(-15, 6, 3.8), vec(7, 4.5, 5), 'deckhouse', 0.5);
    b.block(vec(-10.8, 6, 1.5), vec(2.4, 2.2, 3), 'platform', 0.5);
    b.block(vec(5, 0, -11), vec(3.4, 3, 3.4), 'keelblock', 0.5);
    b.block(vec(-34, 0, -28), vec(18, 5, 7), 'hull', -0.4);
    b.block(vec(-36, 0, 30), vec(22, 3.4, 9), 'hull', 0.25);
    walkway(b, vec(-24, 7.5, 40), vec(6, 7.5, 40));
    b.block(vec(-25, 0, 40), vec(4, 7.5, 5), 'quay');
    b.block(vec(6.5, 0, 40), vec(4, 7.5, 5), 'quay');
    b.block(vec(-28.8, 0, 40), vec(3.6, 4.5, 4), 'platform');

    b.wallrun(vec(-37, 0, -14), vec(-20, 0, -19), 7);
    b.wallrun(vec(-12, 0, -21), vec(6, 0, -24), 7.5);
    b.wallrun(vec(-30, 0, 12), vec(-14, 0, 22), 7);

    // Bergs: big enough to hide a titan, until something hits them hard enough.
    for (const [x, z, w, h, d, yaw] of [[18, -8, 6, 7, 4, 0.4], [22, 10, 5, 6.5, 5, 1.1], [-28, 6, 5, 6.5, 4, 0.2], [4, 17, 6, 7, 4, 2.2], [36, 0, 5, 7, 5, 0.8], [-45, 17, 5, 6.5, 6, 0.6]]) {
      b.breakable(vec(x, 0, z), vec(w, h, d), 260, 'ice', yaw);
    }
    for (const [x, z, yaw] of [[-2, 10, 0.4], [12, -16, 1], [-40, -14, 0.3], [30, -12, 1.5], [30, 15, 0.2], [-18, -9, 0.9]]) b.breakable(vec(x, 0, z), vec(2.6, 1.8, 2.2), 60, 'ice', yaw);
    containers(b, [[-52, -34, 2, true], [-49, -35, 1, true], [50, 6, 1, true], [50, -8, 1, true]]);

    b.block(vec(12, 4, -27), vec(0.9, 1, 0.9), 'bollard');
    b.block(vec(12, 4, 27), vec(0.9, 1, 0.9), 'bollard');
    b.prop('snowdrift', vec(-52, 0, 18), 1);
    b.prop('anchor', vec(-20, 0, -40), 0.8);
    b.block(vec(56, 4, -33), vec(0.9, 10, 0.9), 'floodlight', -2);
    b.block(vec(56, 4, 33), vec(0.9, 10, 0.9), 'floodlight', -1);

    // On a landing stage, looking down on the ice and the boats stuck in it.
    b.block(vec(-57, 0, -2), vec(9, 3.2, 12), 'quay');
    slope(b, vec(-42.5, 0, -2), vec(-52.5, 3.2, -2), 6);
    b.spawn('pilot', vec(-54.5, 3.2, -4.5));
    spawns(b, 'titan', [[10, 2], [28, -2], [-24, -22], [-10, 32], [44, 14], [20, -44], [30, 44], [-40, -4], [58, -2]]);
    spawns(b, 'infantry', [
      [54, 0], [44, -20], [44, 20], [-10, -36], [48, -46], [48, 46], [10, 47], [-48, 40], [-48, -46], [14, 22], [-28, 22],
      [20, -30, 4], [54, -28, 4], [54, 28, 4], [-10, 40, 7.5], [44, -31, 10], [28, 31, 10], [-14, 3.4, 10.5],
    ]);
    spawns(b, 'air', [[40, -44, 14], [40, 44, 14], [-34, -40, 12], [-40, 42, 12]]);
    doors(b, EAST, [[61, -14], [61, 0], [61, 14]]);
  },
  waves: [{ budget: 11, titans: 1, when: 'start' }, { budget: 13, titans: 1, when: 'half' }, { budget: 18, titans: 1, when: 'clear' }],
});
