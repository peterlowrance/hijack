// A town of containers round a ring of four walls you can run for ever.
// Everything in the piles breaks, so the fight opens up as it goes on.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, EAST, spawns, walkway } from '../../director/build';

/** How high each of the six containers in a pile is: two across, three deep. They read as steps. */
const PILES: [number, number, number[]][] = [
  [-32, -32, [1, 2, 3, 0, 1, 2]], [0, -34, [2, 1, 1, 3, 2, 0]], [32, -32, [3, 2, 1, 2, 0, 1]],
  [-34, 0, [1, 0, 2, 2, 3, 1]], [34, 2, [0, 2, 3, 1, 1, 2]],
  [-32, 32, [2, 3, 1, 1, 2, 0]], [2, 34, [1, 2, 3, 2, 1, 0]], [32, 33, [1, 1, 2, 0, 3, 2]],
];

export default arena({
  biome: 'shipyard', name: 'The Stacks', size: vec(104, 40, 104),
  build(b) {
    b.floor(vec(), vec(104, 2, 104));
    for (const [x, z, high] of PILES) containers(b, high.map((h, i) => [x + (i % 2 ? 3.05 : -3.05), z + (Math.floor(i / 2) - 1) * 2.7, h] as const));

    // The carousel: four walls round the crane, each ending where the next begins.
    b.wallrun(vec(-15, 0, -15), vec(8, 0, -15), 8);
    b.wallrun(vec(15, 0, -15), vec(15, 0, 8), 8);
    b.wallrun(vec(15, 0, 15), vec(-8, 0, 15), 8);
    b.wallrun(vec(-15, 0, 15), vec(-15, 0, -8), 8);

    // The crane's foot: the best view in the place, and the easiest spot to be shot in.
    b.block(vec(0, 0, 0), vec(7, 9, 7), 'block');
    b.block(vec(0, 0, 5), vec(7, 3, 3), 'platform');
    b.block(vec(5, 0, 2), vec(3, 6, 5), 'platform');
    walkway(b, vec(-3.5, 9, 0), vec(-28, 9, 0), 2.6);
    b.block(vec(-27, 0, 0), vec(1, 8.5, 1), 'pillar');
    walkway(b, vec(0, 9, -3.5), vec(0, 9, -29), 2.6);
    b.block(vec(0, 0, -28), vec(1, 8.5, 1), 'pillar');

    // Titan-sized cover that stays when the piles are gone.
    b.block(vec(-18, 0, -34), vec(5, 7, 9), 'bulkhead');
    b.block(vec(18, 0, 34), vec(5, 7, 9), 'bulkhead');
    b.block(vec(33, 0, -15), vec(9, 7, 4), 'bulkhead');
    b.block(vec(-33, 0, 16), vec(9, 7, 4), 'bulkhead');

    containers(b, [[39.2, -15, 2, true], [42, -15, 1, true], [-39.2, 16, 2, true], [-42, 16, 1, true]]);

    for (const [x, z, yaw] of [[-22, -6, 1.5], [22, 9, 1.4], [-9, 24, 0.2], [10, -24, 0], [24, -22, 0.8], [-24, 24, 0.7]]) b.breakable(vec(x, 0, z), vec(3.4, 1.15, 0.8), 40, 'barrier', yaw);
    for (const [x, z] of [[20, -4], [-20, 6], [-24, -42], [8, 23], [44, 14], [-44, -14]]) b.breakable(vec(x, 0, z), vec(1.9, 1.05, 1.9), 20, 'drums');
    b.breakable(vec(45, 0, -25), vec(5, 3, 3.4), 90, 'cabin', 1.5);
    b.breakable(vec(-44, 0, 22), vec(3, 2, 1.8), 60, 'machine', 0.4);
    b.block(vec(22, 0, 20), vec(12, 0.06, 12), 'ice');
    b.block(vec(-22, 0, -20), vec(12, 0.06, 12), 'ice');

    b.prop('crane', vec(0, 9, 0), 0.6);
    b.block(vec(-46, 0, -44), vec(0.9, 10, 0.9), 'floodlight', 0.8);
    b.block(vec(46, 0, 44), vec(0.9, 10, 0.9), 'floodlight', -2.4);
    b.prop('reel', vec(-18, 0, 43), 0.5);
    b.prop('reel', vec(18, 0, -43), 1.2);

    b.spawn('pilot', vec(-48, 0, -20));
    spawns(b, 'titan', [[23, -5], [-22, 10], [5, 24], [-6, -23], [44, 28], [44, -40], [-44, 44], [20, 24], [24, 40], [-20, -20]]);
    spawns(b, 'infantry', [
      [10, 10], [-10, -10], [46, -6], [46, 16], [20, -46], [-18, 47], [-46, 6], [16, 47], [-45, -40], [-19, -22],
      [44, 40], [0, 0, 9], [0, -20, 9], [-20, 0, 9], [18, 34, 7], [33, -15, 7], [-33, 16, 7],
    ]);
    spawns(b, 'air', [[-32, -32, 15], [32, 33, 15], [34, -30, 14], [-32, 34, 14]]);
    doors(b, EAST, [[51, -28], [51, 4], [51, 34]]);
  },
  waves: [{ budget: 12, titans: 1, when: 'start' }, { budget: 12, titans: 1, when: 'half' }, { budget: 10, titans: 1, when: 'half' }, { budget: 13, titans: 0, when: 'clear' }],
});
