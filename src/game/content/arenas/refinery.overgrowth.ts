// One tower with the jungle growing up it. A road wide enough for a titan winds
// round it over three terraces, and whoever holds the top sees the whole place.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, EAST, floorWithAcid, slope, spawns } from '../../director/build';

export default arena({
  biome: 'refinery', name: 'The Overgrowth', size: vec(112, 48, 108),
  build(b) {
    floorWithAcid(b, { x: 112, z: 108 }, [{ x: -36, z: 14, w: 10, d: 22 }, { x: 34, z: -20, w: 9, d: 20 }, { x: 6, z: 36, w: 20, d: 8 }]);

    // The tower, and its terraces: west at 4 m, north at 8 m, east at 12 m.
    b.block(vec(0, 0, 0), vec(16, 27, 16), 'column');
    b.block(vec(-15, 0, 0), vec(14, 4, 32), 'terrace');
    b.block(vec(0, 0, -26.5), vec(44, 8, 21), 'terrace');
    b.block(vec(0, 0, -12), vec(16, 8, 8), 'terrace');
    b.block(vec(15, 0, 0), vec(14, 12, 32), 'terrace');
    slope(b, vec(-15, 0, 34), vec(-15, 4, 16), 9, 1);
    slope(b, vec(-15, 4, -1), vec(-15, 8, -16), 9, 1);
    slope(b, vec(15, 8, -32), vec(15, 12, -16), 9, 1);

    // The pilot's way up goes round the other way, wall to wall.
    b.wallrun(vec(-6, 0, 24), vec(15, 0, 24), 7);
    b.wallrun(vec(27, 1, 18), vec(27, 1, -2), 8);
    b.wallrun(vec(26, 5, -12), vec(26, 5, -30), 8);
    b.wallrun(vec(-27, 0, -10), vec(-27, 0, -30), 8);
    b.wallrun(vec(-26, 4, 12), vec(-26, 4, -4), 7);
    b.block(vec(19, 8, -20), vec(3, 2, 3), 'platform');

    // Roots thick enough to hide behind, lying where they grew.
    for (const [x, z, long, yaw] of [[-43, 32, 15, 0.5], [-42, -14, 13, -0.4], [32, 34, 16, 2.1], [40, 6, 12, 0.2], [2, 48, 12, 1.4], [24, -44, 13, 1.2], [-20, -46, 12, 1.9]]) b.block(vec(x, 0, z), vec(2.2, 2.3, long), 'root', yaw);
    b.block(vec(-49, 0, 46), vec(8, 8, 8), 'vat');
    b.block(vec(44, 0, -40), vec(8, 8, 8), 'vat');
    b.block(vec(44, 0, 42), vec(7, 7, 9), 'brick');
    b.block(vec(-44, 0, -36), vec(9, 7, 7), 'brick');

    containers(b, [[-10, 38, 1], [36, 22, 2, true], [38.8, 22, 1, true], [-46, 0, 1, true], [6, -45, 1]], 'tank', vec(5, 2.8, 2.6), 60);
    for (const [x, z] of [[-34, -4], [32, -4], [20, 40], [-14, 47], [46, -14]]) b.breakable(vec(x, 0, z), vec(1.9, 1.05, 1.9), 20, 'drums');
    for (const [x, y, z, yaw] of [[-18, 4, 13, 0.1], [-6, 8, -20, 0.2], [2, 8, -34, 1.5], [15, 12, 0, 0.1], [12, 12, 13, 0.3], [30, 0, 8, 1.3]]) b.breakable(vec(x, y, z), vec(3.4, 1.2, 0.8), 40, 'barrier', yaw);

    b.prop('vines', vec(0, 27, 8), 0);
    b.prop('vines', vec(0, 27, -8), Math.PI);
    b.prop('vines', vec(22, 12, 4), 1.57);
    b.prop('vines', vec(-6, 8, -37), Math.PI);
    b.prop('roots', vec(-24, 0, 24), 0.7);
    b.prop('roots', vec(24, 0, -8), 3.4);
    b.prop('ferns', vec(-12, 4, 4), 0);
    b.prop('ferns', vec(-10, 8, -30), 2);
    b.prop('ferns', vec(18, 12, 10), 1);

    // On a ledge to the south-west: the foot of the road, and the tower it winds round.
    b.block(vec(-35, 0, 48), vec(10, 3.4, 9), 'terrace');
    slope(b, vec(-20.5, 0, 48), vec(-30, 3.4, 48), 6, 1);
    b.spawn('pilot', vec(-32.5, 3.4, 47));
    spawns(b, 'titan', [[-15, 8, 4], [-2, -27, 8], [15, 6, 12], [36, 12], [24, 34], [-36, -24], [0, 44], [32, -46], [-30, -8]]);
    spawns(b, 'infantry', [
      [50, 26], [50, -26], [-50, -48], [50, 50], [-26, 38], [-34, -46], [38, -8], [-6, 30], [14, 28], [52, -4], [-50, -12],
      [-20, 10, 4], [-10, 3, 4], [-18, -34, 8], [4, -20, 8], [-12, -24, 8], [18, 12, 12], [12, -6, 12],
    ]);
    spawns(b, 'air', [[0, 12, 16], [-14, 0, 14], [30, -34, 15], [0, -44, 14]]);
    doors(b, EAST, [[55, -14], [55, 6], [55, 20]]);
  },
  waves: [{ budget: 9, titans: 1, when: 'start' }, { budget: 14, titans: 1, when: 'half' }, { budget: 18, titans: 2, when: 'clear' }],
});
