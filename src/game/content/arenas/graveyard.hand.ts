// A giant's open hand, palm up in the sand. The four trenches between the
// fingers are the only roads for titans. The fingers themselves are yours: they lie
// flat as far as the last joint, and there they rise.
import { arena } from '../../core/define';
import { add, vec, yawOf } from '../../core/vec';
import { containers, doors, dune, EAST, slope, spawns } from '../../director/build';

/** Each finger as the point on the palm it grows from, the angle it lies at, and how high its tip stands. */
export const FINGERS = [[-15, -0.66, 17], [-5.2, -0.22, 21], [5.2, 0.22, 20], [15, 0.66, 16]];

export default arena({
  biome: 'graveyard', name: 'The Open Hand', size: vec(128, 44, 112),
  build(b) {
    b.floor(vec(), vec(128, 2, 112));
    b.block(vec(-22, 0, 0), vec(28, 5, 38), 'palm');
    slope(b, vec(-52, 0, 0), vec(-36, 5, 0), 12, 1);

    // Two bones to a finger. A titan fits through the joint; a pilot jumps it.
    for (const [z, angle, tall] of FINGERS) {
      const dir = vec(Math.cos(angle), 0, Math.sin(angle)), root = vec(-10, 0, z);
      b.block(add(root, dir, 7), vec(6, 5, 15), 'limb', yawOf(dir));
      b.block(add(root, dir, 23), vec(5.4, 4.6, 5), 'limb', yawOf(dir));
      b.block(add(root, dir, 28.5), vec(7.4, tall, 6), 'fingertip', yawOf(dir));
    }
    // The thumb, out to one side.
    b.block(vec(-26, 0, 26), vec(6, 5, 11), 'limb', 0.35);
    b.block(vec(-22.6, 0, 34.6), vec(7, 13, 5.4), 'fingertip', 0.35 + Math.PI);

    // From fingertip to fingertip.
    b.wallrun(vec(25, 0, -33), vec(31, 0, -20), 8.5);
    b.wallrun(vec(34, 0, -8), vec(34, 0, 8), 8.5);
    b.wallrun(vec(31, 0, 20), vec(25, 0, 33), 8.5);
    b.wallrun(vec(-35, 5, -16.5), vec(-24, 5, -16.5), 6);
    b.wallrun(vec(-46, 0, -20), vec(-46, 0, -38), 7.5);

    // What it was holding, and what was thrown away around it.
    b.block(vec(-27, 5, 14.5), vec(7, 6, 7), 'skull', 0.4);
    b.block(vec(-22, 5, 10.5), vec(3, 2.8, 3), 'plate', 0.4);
    b.block(vec(48, 0, -36), vec(10, 8, 9), 'torso', 0.4);
    b.block(vec(46, 0, 36), vec(9, 8, 11), 'torso', -0.3);
    b.block(vec(39.6, 0, -32), vec(3.6, 4.6, 5), 'plate', 0.4);
    b.block(vec(39, 0, 34), vec(3.6, 4.6, 5), 'plate', -0.3);
    b.block(vec(35.6, 0, -30), vec(3.4, 2.2, 4), 'plate', 0.4);
    b.block(vec(35, 0, 33.4), vec(3.4, 2.2, 4), 'plate', -0.3);
    b.block(vec(-6, 0, -44), vec(9, 7, 7), 'torso', 0.2);
    dune(b, vec(-30, 0, -40), 24, 3.2, 8, Math.PI / 2);
    dune(b, vec(8, 0, 46), 30, 3, 8, Math.PI / 2);

    containers(b, [[10, 0, 1, true], [16, -22, 1], [16, 24, 1], [44, -14, 1, true], [44, 16, 1, true], [-50, 20, 1, true]], 'scrap', vec(4.5, 2.4, 3), 70);
    for (const [x, y, z, yaw] of [[-31, 5, 8, 1.2], [-14, 5, -13, 0.3], [24, 0, -10, 0.4], [24, 0, 10, 2.8], [50, 0, 4, 1.5], [50, 0, -6, 1.5], [-54, 0, 12, 1.4], [-56, 0, -14, 1.6], [4, 0, -34, 0.2]]) b.breakable(vec(x, y, z), vec(3.4, 1.2, 0.8), 40, 'plating', yaw);

    b.prop('bones', vec(-52, 0, 44), 0.5);
    b.prop('bones', vec(20, 0, -46), 2);
    b.prop('sword', vec(54, 0, 50), 0.6);
    b.prop('banner', vec(-27, 11, 14.5), 0);
    b.prop('cables', vec(-35, 5, 14), 0.4);

    // In the hollow of the palm: all five fingers stand up round you.
    b.spawn('pilot', vec(-25, 5, 0));
    spawns(b, 'titan', [[-22, -4, 5], [8, -19], [8, 19], [42, 2], [14, -45], [-4, 31], [-44, -44], [-46, 34], [28, -14], [56, 6], [62, 20]]);
    spawns(b, 'infantry', [
      [54, -20], [54, 20], [30, 0], [36, -48], [34, 48], [-14, -34], [-14, 32], [56, -48], [56, 50], [-52, -28], [8, 0], [22, -28], [22, 28],
      [-26, -8, 5], [-14, 14, 5], [-3, -6.6, 5], [-4, 19.6, 5], [13, 10.3, 4.6], [48, -36, 8], [46, 36, 8],
    ]);
    spawns(b, 'air', [[0, 0, 12], [48, -36, 14], [46, 36, 14], [-28, 31, 12]]);
    doors(b, EAST, [[63, -14], [63, 0], [63, 14]]);
  },
  waves: [{ budget: 10, titans: 1, when: 'start' }, { budget: 13, titans: 2, when: 'half' }, { budget: 15, titans: 1, when: 'half' }],
});
