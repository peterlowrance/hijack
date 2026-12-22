// Three pipes as thick as houses cut the place into four long lanes. Titans
// can only change lane where a pipe has burst; pilots run along the top.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, EAST, floorWithAcid, slope, spawns, walkway } from '../../director/build';

/** Pipe runs as [z, from x, to x]. The gaps between them are the bursts. */
const PIPES = [[-22, -48, -22], [-22, -9, 16], [-22, 29, 50], [0, -34, -6], [0, 7, 36], [22, -48, -26], [22, -13, 12], [22, 25, 50]];

export default arena({
  biome: 'refinery', name: 'Pipeworks', size: vec(128, 40, 92),
  build(b) {
    // Every burst has leaked into the lane beside it.
    floorWithAcid(b, { x: 128, z: 92 }, [
      { x: -15.5, z: -15, w: 9, d: 6 }, { x: 22.5, z: -30, w: 9, d: 7 }, { x: 0.5, z: 8, w: 9, d: 6 }, { x: -19.5, z: 30.5, w: 9, d: 7 }, { x: 18.5, z: 15, w: 9, d: 6 },
    ]);
    for (const [z, from, to] of PIPES) b.block(vec((from + to) / 2, 0, z), vec(to - from, 5, 5), 'pipe');

    // Over each burst a wall carries you from one end of the pipe to the other,
    // and one crosses the lane between the first two pipes.
    b.wallrun(vec(-23, 5, -24.2), vec(-8, 5, -24.2), 5);
    b.wallrun(vec(15, 5, -19.8), vec(30, 5, -19.8), 5);
    b.wallrun(vec(-7, 5, 2.2), vec(8, 5, 2.2), 5);
    b.wallrun(vec(-7, 7, -18), vec(-7, 7, -3), 4.5);
    b.wallrun(vec(-27, 5, 19.8), vec(-12, 5, 19.8), 5);
    b.wallrun(vec(11, 5, 24.2), vec(26, 5, 24.2), 5);

    // Steps up at the ends, and bridges across the lanes high enough for a titan to pass under.
    slope(b, vec(-60, 0, -22), vec(-48, 5, -22), 4);
    slope(b, vec(-60, 0, 22), vec(-48, 5, 22), 4);
    slope(b, vec(50, 0, 0), vec(36, 5, 0), 4);
    for (const [x, from, to] of [[-30, -22, 0], [12, -22, 0], [32, 0, 22]]) {
      walkway(b, vec(x, 8, from - 1.5), vec(x, 8, to + 1.5), 3);
      for (const z of [from, to]) b.block(vec(x, 5, z), vec(1.2, 2.5, 1.2), 'pillar');
      b.block(vec(x + 3, 5, from), vec(2, 1.6, 3), 'platform');
    }
    for (const [x, z] of [[46, -18.2], [0, 18.2], [-14, -3.8], [-36, 25.8]]) b.block(vec(x, 0, z), vec(3, 2.5, 2.6), 'platform');
    b.block(vec(-54, 0, -39), vec(5, 12, 5), 'column');
    b.block(vec(58, 0, -42), vec(5, 12, 5), 'column');

    b.block(vec(-8, 0, -38), vec(12, 8, 7), 'brick');
    b.block(vec(8, 0, 38), vec(12, 8, 7), 'brick');
    b.block(vec(0.5, 0, -38), vec(4, 4.8, 5), 'platform');
    b.block(vec(-0.5, 0, 38), vec(4, 4.8, 5), 'platform');
    b.block(vec(4, 0, -38), vec(2.6, 2, 5), 'platform');
    b.block(vec(-4, 0, 38), vec(2.6, 2, 5), 'platform');
    b.block(vec(44, 0, -36), vec(7, 9, 7), 'vat');
    b.block(vec(-44, 0, 37), vec(7, 9, 7), 'vat');

    containers(b, [[-36, -11, 1], [16, -11, 2], [40, -12, 1, true], [-24, 11, 1], [44, 12, 1, true], [26, 38, 1], [-28, -37, 1], [-54, 4, 1, true]], 'tank', vec(5, 2.8, 2.6), 60);
    for (const [x, z] of [[-8, -11], [30, -9], [-38, 12], [14, 11], [-6, 32], [28, -40]]) b.breakable(vec(x, 0, z), vec(1.9, 1.05, 1.9), 20, 'drums');
    for (const [x, z, yaw] of [[6, -7, 0.2], [-16, 11, 1.4], [38, 34, 1.5], [-34, -31, 1.5], [54, -10, 1.5], [54, 8, 1.5]]) b.breakable(vec(x, 0, z), vec(3.4, 1.2, 0.8), 40, 'barrier', yaw);

    b.prop('vines', vec(-35, 5, -19.4), 0);
    b.prop('vines', vec(20, 5, 2.6), 0);
    b.prop('roots', vec(-58, 0, 40), 0.7);
    b.prop('roots', vec(58, 0, -40), 3.8);
    b.prop('ferns', vec(-20, 0, -40), 0);
    b.prop('ferns', vec(20, 0, 42), 2);
    b.prop('valve', vec(-20, 5, 0), 0);
    b.prop('valve', vec(40, 5, 22), 0);

    b.spawn('pilot', vec(-60, 0, -8));
    spawns(b, 'titan', [[-2, -10], [24, -11], [-34, 11], [28, 11], [52, 0], [22, -40], [-22, 40], [54, 38], [-38, -4], [-24, -8]]);
    spawns(b, 'infantry', [
      [-44, -10], [46, -13], [-16, 14], [40, -42], [-40, -42], [-2, -44], [2, 44], [44, 43], [-52, 34], [56, -16], [56, 18], [-24, -31],
      [-34, -22, 5], [2, -22, 5], [40, -22, 5], [24, 0, 5], [2, 22, 5], [44, 22, 5], [-30, -11, 8], [32, 11, 8], [-8, -38, 8], [8, 38, 8],
    ]);
    spawns(b, 'air', [[-24, -40, 13], [40, 0, 13], [30, 40, 13], [-40, 38, 14]]);
    doors(b, EAST, [[63, -30], [63, 0], [63, 30]]);
  },
  waves: [{ budget: 10, titans: 1, when: 'start' }, { budget: 10, titans: 1, when: 'half' }, { budget: 10, titans: 0, when: 'half' }, { budget: 12, titans: 1, when: 'clear' }],
});
