// A crooked canyon with a second battlefield on its rims. Dead titans bridge
// it. Below you cannot see round the next bend; above there is nowhere to hide.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, EAST, slope, spawns } from '../../director/build';

/** The canyon as [from x, to x, north edge, south edge]. Everything outside it is rock, nine metres up. */
const BENDS = [[-70, -34, -10, 9], [-34, -2, -25, -1], [-2, 30, -10, 13], [30, 70, 1, 24]];
/** The corner of the second bend is a block of its own: see changes/graveyard.canyon.ts. */
export const CORNER = { x: -11, z: 11, w: 18, d: 24 };

export default arena({
  biome: 'graveyard', name: 'Scrap Canyon', size: vec(140, 48, 100),
  build(b) {
    b.floor(vec(), vec(140, 2, 100));
    for (const [from, to, north, south] of BENDS) {
      const x = (from + to) / 2, w = to - from;
      b.block(vec(x, 0, (north - 50) / 2), vec(w, 9, north + 50), 'mesa');
      if (from === -34) continue;
      b.block(vec(x, 0, (south + 50) / 2), vec(w, 9, 50 - south), 'mesa');
    }
    b.block(vec(-27, 0, 24.5), vec(14, 9, 51), 'mesa');
    b.block(vec(CORNER.x, 0, 36.5), vec(CORNER.w, 9, 27), 'mesa');
    b.block(vec(CORNER.x, 0, CORNER.z), vec(CORNER.w, 9, CORNER.d), 'mesa');
    // A titan can climb out on either side.
    slope(b, vec(-32, 0, -21), vec(-2, 9, -21), 7.5, 1);
    slope(b, vec(61, 0, 20), vec(30, 9, 20), 7.5, 1);

    // Two bodies and a spine lie across the gap.
    b.block(vec(-50, 7.6, -0.5), vec(6, 1.4, 21), 'limb');
    b.block(vec(16, 7.6, 1.5), vec(6, 1.4, 25), 'limb');
    b.block(vec(-22, 7.6, -9), vec(4, 1.4, 17.6), 'spine');

    // Down in the canyon the armour on the walls goes all the way round every bend.
    b.wallrun(vec(-60, 0.5, 8.6), vec(-39, 0.5, 8.6), 7);
    b.wallrun(vec(-30, 0.5, -1.4), vec(-8, 0.5, -1.4), 7);
    b.wallrun(vec(2, 0.5, -9.6), vec(26, 0.5, -9.6), 7);
    b.wallrun(vec(34, 0.5, 1.4), vec(54, 0.5, 1.4), 7);
    b.wallrun(vec(-14, 9, 10), vec(4, 9, 18), 6);

    // Down there: wrecks in the lane. Up here: what little cover the wind has left.
    b.block(vec(-52, 0, -6.6), vec(6, 6.4, 5), 'skull', 0.4);
    b.block(vec(10, 0, 6), vec(5, 6.4, 6), 'skull', -0.3);
    b.block(vec(-46, 9, -30), vec(12, 6, 9), 'torso', 0.3);
    b.block(vec(-38.6, 9, -27), vec(3.4, 3, 4), 'plate', 0.3);
    b.block(vec(10, 9, -32), vec(9, 6, 12), 'torso', -0.2);
    b.block(vec(16.4, 9, -30), vec(3, 3, 4), 'plate', -0.2);
    b.block(vec(-24, 9, 30), vec(13, 6, 8), 'torso', 0.15);
    b.block(vec(-15, 9, 30), vec(3.4, 3, 4), 'plate', 0.15);
    b.block(vec(48, 9, -24), vec(8, 7, 8), 'skull', 0.6);
    b.block(vec(48, 9, 38), vec(10, 6, 7), 'torso', 0);
    for (const [x, y, z] of [[-8, 0, -6], [40, 0, 10], [-64, 9, 13], [36, 9, 28], [34, 9, -8]]) b.block(vec(x, y, z), vec(3, 2.6, 3), 'plate', 0.3);
    // The way up on foot, in case the ramps are busy.
    for (const [x, z] of [[-66, -7.6], [-36, 6.5], [4, 10.6], [66, 21.6]]) {
      b.block(vec(x, 0, z), vec(3.4, 3.2, 3), 'plate');
      b.block(vec(x + (x > 60 ? -3.4 : 3.4), 0, z), vec(3.4, 6.2, 3), 'plate');
    }

    containers(b, [[-20, -12, 1], [22, 4, 1, true], [48, 12, 1], [-57.8, -7.4, 1, true]], 'scrap', vec(4.5, 2.4, 3), 70);
    for (const [x, y, z, yaw] of [[-34, 0, -8, 1.4], [28, 0, 7, 1.5], [54, 0, 9, 1.5], [-56, 9, 24, 0.3], [-10, 9, 20, 0.2], [20, 9, 24, 0.4], [30, 9, -20, 1.5], [-24, 9, -34, 0.1], [58, 9, -10, 0.2], [58, 9, 32, 1.5]]) b.breakable(vec(x, y, z), vec(3.4, 1.2, 0.8), 40, 'plating', yaw);

    b.prop('sword', vec(-60, 9, -34), 0.6);
    b.prop('sword', vec(60, 9, -40), 2.6);
    b.prop('bones', vec(-6, 9, 42), 0.5);
    b.prop('banner', vec(48, 16, -24), 0);
    b.prop('cables', vec(16, 9, -8), 1);

    b.spawn('pilot', vec(-67, 0, 0));
    spawns(b, 'titan', [[-38, -4], [-12, -8], [20, -4], [44, 7], [-30, -36, 9], [28, -28, 9], [6, 32, 9], [-46, 26, 9], [30, 20, 9], [-16, 46, 9]]);
    spawns(b, 'infantry', [
      [-28, -10], [-4, -13], [8, -6], [34, 11], [62, 8], [28, 11], [-40, 5], [64, 4],
      [-50, 0, 9], [16, 0, 9], [-22, -8, 9], [-60, -20, 9], [-20, -44, 9], [38, -14, 9], [62, -30, 9], [-60, 40, 9], [22, 40, 9], [62, 40, 9], [-34, 14, 9],
    ]);
    spawns(b, 'air', [[-34, 0, 14], [0, 0, 14], [40, 12, 14], [60, -44, 16]]);
    doors(b, EAST, [[69, 6], [69, 14], [69, -16, 9]]);
  },
  waves: [{ budget: 10, titans: 1, when: 'start' }, { budget: 14, titans: 2, when: 'half' }, { budget: 14, titans: 1, when: 'clear' }],
});
