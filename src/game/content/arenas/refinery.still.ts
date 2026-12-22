// Distiller's arena: a dry middle with acid on all four sides. Its mortar wants
// you to run, and the pools decide where you can.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, EAST, floorWithAcid, mirror, slope, spawns } from '../../director/build';

export default arena({
  biome: 'refinery', name: 'The Still', size: vec(120, 48, 112),
  build(b) {
    floorWithAcid(b, { x: 120, z: 112 }, [{ x: 0, z: -26, w: 34, d: 9 }, { x: 0, z: 26, w: 34, d: 9 }, { x: -33, z: 0, w: 9, d: 28 }, { x: 33, z: 0, w: 9, d: 28 }]);

    // A wall over every pool, and a column between each two: a loop you can run without touching the floor.
    for (const s of [1, -1]) {
      b.wallrun(vec(-21, 0, s * 26), vec(21, 0, s * 26), 9);
      b.wallrun(vec(s * 33, 0, -20), vec(s * 33, 0, 20), 9);
      // Big pipes along the long sides, one storey up.
      b.block(vec(0, 0, s * 42), vec(56, 5, 5), 'pipe');
      slope(b, vec(s * 41, 0, s * 42), vec(s * 28, 5, s * 42), 4);
      b.block(vec(s * -14, 5, s * 42), vec(6, 3, 4), 'platform');
    }
    mirror('xz', (sx, sz) => {
      b.block(vec(sx * 32, 0, sz * 30), vec(8, 14, 8), 'column');
      // The near pair stands wide, clear of the first look at the Distiller.
      b.breakable(sx > 0 ? vec(15, 0, sz * 12) : vec(-6, 0, sz * 18), vec(4, 6.5, 4), 380, 'tank', 0.4 * sx * sz);
      b.block(vec(sx * 50, 0, sz * 30), vec(6, 7, 9), 'brick');
    });

    // The row of tanks the Distiller is part of, until it tears itself out of it.
    for (const z of [-6.4, 6.4]) b.breakable(vec(4.5, 0, z), vec(4.4, 10, 4.4), 300, 'tank');
    b.breakable(vec(8.8, 0, 0), vec(5, 13.5, 5), 300, 'tank');

    containers(b, [[-46, -6, 1, true], [46, 8, 1, true], [-20, 36, 1], [20, -36, 1]], 'tank', vec(5, 2.8, 2.6), 60);
    for (const [x, z] of [[-24, 15], [24, -15], [-8, -34], [8, 34], [-52, 14], [52, -14]]) b.breakable(vec(x, 0, z), vec(1.9, 1.05, 1.9), 20, 'drums');
    for (const [x, z, yaw] of [[-19, -9, 1.2], [22, 4, 1.4], [2, 17, 0.1], [-2, -17, 0.1]]) b.breakable(vec(x, 0, z), vec(3.4, 1.2, 0.8), 40, 'barrier', yaw);

    b.prop('vines', vec(28, 14, -30), -1.57);
    b.prop('vines', vec(-28, 14, 30), 1.57);
    b.prop('roots', vec(-54, 0, -44), 0.7);
    b.prop('roots', vec(54, 0, 46), 3.8);
    b.prop('ferns', vec(-42, 0, 36), 0);
    b.prop('ferns', vec(42, 0, -36), 2);

    // On the dry side of the first pool, looking straight at it.
    b.spawn('pilot', vec(-26, 0, 0));
    // The first one is where the boss stands.
    spawns(b, 'titan', [[2, 0], [-42, -22], [-42, 22], [44, -22], [44, 22], [0, -49], [0, 49], [-38, -8], [-38, 6], [56, -6], [54, 12]]);
    spawns(b, 'infantry', [
      [55, -8], [55, 10], [-52, -46], [-52, 46], [50, -46], [50, 46], [-24, -50], [24, 50], [-40, 42], [40, -42],
      [-22, -42, 5], [18, -42, 5], [22, 42, 5], [-18, 42, 5],
    ]);
    spawns(b, 'air', [[-44, -44, 14], [44, 44, 14], [44, -46, 14]]);
    doors(b, EAST, [[59, -16], [59, 0], [59, 16]]);
  },
  waves: [],
});
