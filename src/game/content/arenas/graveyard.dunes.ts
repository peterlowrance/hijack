// Rolling sand with titans sticking out of it. No straight sight line is longer
// than the next crest, for you or for them, and every downhill is a slide.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, dune, EAST, spawns } from '../../director/build';

/** The biggest one, with a titan under it: see changes/graveyard.dunes.ts. */
export const DUNE = { at: vec(2, 0, 16), long: 50, high: 6, run: 15, yaw: 0.2 };

export default arena({
  biome: 'graveyard', name: 'Shifting Dunes', size: vec(132, 44, 112),
  build(b) {
    b.floor(vec(), vec(132, 2, 112));
    dune(b, vec(-32, 0, -14), 44, 5, 13, 0.35);
    dune(b, DUNE.at, DUNE.long, DUNE.high, DUNE.run, DUNE.yaw);
    dune(b, vec(34, 0, -16), 46, 5.5, 14, 0.45);
    dune(b, vec(0, 0, -42), 34, 3.6, 10, 1.45);
    dune(b, vec(44, 0, 36), 30, 4, 11, 1.2);

    // Sunk to the chest, face down, and one with only its arms left above ground.
    b.block(vec(-14, 0, 38), vec(12, 8, 10), 'torso', 0.3);
    b.block(vec(-18.6, 0, 32), vec(3.4, 3.2, 3.4), 'limb', 0.3);
    b.block(vec(-14, 0, 30.6), vec(5, 5.4, 3.4), 'plate', 0.3);
    b.block(vec(14, 0, -28), vec(10, 8, 10), 'torso', -0.4);
    b.block(vec(6.4, 0, -25), vec(4, 4.8, 4.6), 'plate', -0.4);
    b.block(vec(2.6, 0, -22), vec(3, 2, 3), 'plate', -0.4);
    // In the middle of it all one is still going under: an arm reaching out of the highest crest, and the head beside it.
    b.block(vec(3, 0, 0), vec(5, 17, 5), 'limb', 0.15);
    b.block(vec(-6, 0, 9), vec(9, 10, 9), 'skull', -0.15);
    b.block(vec(-46, 0, 26), vec(4, 10, 4), 'limb', 0.5);
    b.block(vec(54, 0, 8), vec(7, 7, 7), 'skull', 0.6);
    b.block(vec(-50, 0, -40), vec(9, 6.6, 9), 'torso', 0.8);
    b.block(vec(52, 0, -44), vec(8, 7, 8), 'skull', 0.3);

    // Plates standing on edge where they fell, a line of them from the way in to the exits.
    b.wallrun(vec(-54, 0, 6), vec(-40, 0, 14), 7.5);
    b.wallrun(vec(-30, 0, 18), vec(-16, 0, 14), 8);
    b.wallrun(vec(-6, 3, 26), vec(9, 3, 24), 8);
    b.wallrun(vec(19, 0, 21), vec(29, 0, 11), 8);
    b.wallrun(vec(34, 1, 12), vec(46, 1, 20), 9);
    b.wallrun(vec(-20, 0, -30), vec(-8, 0, -24), 8);

    containers(b, [[-14, -8, 1], [22, 34, 1, true], [52, -12, 1, true], [-46, -8, 1, true], [23, -50, 1], [0, 48, 1]], 'scrap', vec(4.5, 2.4, 3), 70);
    for (const [x, z, yaw] of [[-18, 6, 1.2], [18, 12, 1.5], [54, 24, 1.4], [-34, 44, 0.3], [16, -14, 0.8], [-56, -20, 1.5], [56, -4, 1.5], [-32, -46, 0.1]]) b.breakable(vec(x, 0, z), vec(3.4, 1.2, 0.8), 40, 'plating', yaw);

    b.prop('sword', vec(-17, 1.2, -17), 0.6);
    b.prop('sword', vec(34, 5.3, -16), 2.6);
    b.prop('bones', vec(-54, 0, 44), 0.5);
    b.prop('bones', vec(24, 0, 48), 2);
    b.prop('banner', vec(-14, 8, 38), 0);
    b.prop('cables', vec(14, 8, -28), 1);

    // On a crest already, with the rest of them rolling away in front.
    b.spawn('pilot', vec(-30.3, 4.75, -8));
    spawns(b, 'titan', [[-14, -18], [20, 2], [-46, 42], [-30, 26], [20, 44], [52, -24], [30, -44], [60, 19], [-18, 10], [62, -12], [20, -54]]);
    spawns(b, 'infantry', [
      [58, 14], [58, -14], [10, -16], [26, 26], [-40, 46], [-24, -46], [56, 50], [40, -50], [-58, 30], [22, -40], [24, 4], [-48, -20],
      [5.6, 34, 5.5], [2.1, 16.5, 5.6], [32, -20, 5], [-34, -20, 4.5], [-14, 38, 8], [14, -28, 8],
    ]);
    spawns(b, 'air', [[-32, -14, 12], [34, -16, 13], [2, 16, 14], [54, 8, 13]]);
    doors(b, EAST, [[65, -16], [65, 0], [65, 16]]);
  },
  waves: [{ budget: 9, titans: 2, when: 'start' }, { budget: 11, titans: 1, when: 'half' }, { budget: 8, titans: 1, when: 'half' }, { budget: 9, titans: 1, when: 'clear' }],
});
