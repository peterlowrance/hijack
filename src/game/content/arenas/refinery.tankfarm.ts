// Six storage tanks and the crooked streets between them. You never see far on
// the ground; on the roofs you see everything, and everything sees you.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, floorWithAcid, SOUTH, spawns, walkway } from '../../director/build';

const TANKS: [number, number, number][] = [[-30, -24, 10], [2, -30, 10], [33, -22, 10], [-33, 18, 10], [0, 12, 12], [31, 20, 10]];

export default arena({
  biome: 'refinery', name: 'Tank Farm', size: vec(108, 44, 108),
  build(b) {
    floorWithAcid(b, { x: 108, z: 108 }, [{ x: -16, z: -5, w: 11, d: 9 }, { x: 17, z: -5, w: 9, d: 11 }, { x: 0, z: 34, w: 14, d: 9 }]);
    for (const [x, z, h] of TANKS) b.block(vec(x, 0, z), vec(14, h, 14), 'vat');

    // Two storeys of steps against three of the tanks.
    for (const [x, z, s] of [[-30, -14, 1], [33, -12, -1], [-33, 28, 1], [31, 10, -1]]) {
      b.block(vec(x + s * 4.4, 0, z), vec(3.6, 3.2, 4), 'platform');
      b.block(vec(x, 0, z), vec(4, 6.6, 4), 'platform');
    }

    b.block(vec(8.6, 0, 7.5), vec(3, 3.2, 4), 'platform');
    b.block(vec(8.6, 0, 11.6), vec(3, 6.3, 4), 'platform');
    b.block(vec(8.6, 0, 15.7), vec(3, 9.4, 4), 'platform');

    // Roof to roof: an outer loop of catwalks, and the tall tank in the middle on its own.
    walkway(b, vec(-23, 10, -26), vec(-5, 10, -29));
    walkway(b, vec(9, 10, -29), vec(26, 10, -24));
    walkway(b, vec(-32, 10, -17), vec(-33, 10, 11));
    walkway(b, vec(33, 10, -15), vec(32, 10, 13));

    // The streets have their own fast lane.
    b.wallrun(vec(-19, 0, -19), vec(-9, 0, -14), 7);
    b.wallrun(vec(-6, 0, -12), vec(8, 0, -12), 7.5);
    b.wallrun(vec(11, 0, -15), vec(21, 0, -20), 7);
    b.wallrun(vec(-20, 0, 4), vec(-20, 0, 22), 7.5);
    b.wallrun(vec(-14, 0, 26), vec(8, 0, 26), 7);
    b.wallrun(vec(18, 0, 24), vec(18, 0, 6), 7.5);

    containers(b, [[-46, -8, 2, true], [-46, 6, 1, true], [46, 2, 1, true], [46, -34, 2, true], [16, -46, 1], [-25, -46, 1], [-16, 42, 1], [22, 44, 1, true], [46, 36, 1, true]], 'tank', vec(5, 2.8, 2.6), 60);
    for (const [x, z] of [[-12, -22], [14, -34], [-23, -12], [10, 1], [-10, 2], [22, 34], [-24, 36], [44, 12]]) b.breakable(vec(x, 0, z), vec(1.9, 1.05, 1.9), 20, 'drums');
    for (const [x, z, yaw] of [[-40, -4, 0.3], [40, 0, 0.2], [0, -42, 1.4], [12, 40, 0.5], [-42, 34, 0.9], [0, -4, 0.1]]) b.breakable(vec(x, 0, z), vec(3.4, 1.2, 0.8), 40, 'barrier', yaw);
    b.breakable(vec(-46, 0, -44), vec(5, 3, 3.4), 90, 'cabin', 0.7);

    b.prop('vines', vec(-23, 10, -20), 1.57);
    b.prop('vines', vec(24, 10, 20), -1.57);
    b.prop('vines', vec(0, 12, 19), 0);
    b.prop('roots', vec(-48, 0, 44), 1);
    b.prop('roots', vec(48, 0, -46), 4);
    b.prop('ferns', vec(-6, 0, 42), 0);
    b.prop('valve', vec(-26, 0, 26), 0.4);

    // In line with the gap between the first two tanks.
    b.spawn('pilot', vec(-13, 0, -50));
    spawns(b, 'titan', [[-14, -36], [25, -4], [-43, 8], [43, -4], [-8, 38], [16, 38], [0, -18], [28, 50]]);
    spawns(b, 'infantry', [
      [-48, -30], [48, -20], [-24, 0], [22, 2], [-44, 26], [44, 26], [-30, 44], [34, 44], [0, 46], [12, 22], [-10, 22], [42, 46],
      [-30, -24, 10], [2, -30, 10], [33, -22, 10], [-33, 18, 10], [0, 12, 12], [31, 20, 10], [33, 0, 10], [-32.5, -2, 10],
    ]);
    spawns(b, 'air', [[-16, -6, 14], [17, -6, 14], [0, 36, 14], [44, 40, 14]]);
    doors(b, SOUTH, [[-20, 53], [0, 53], [20, 53]]);
  },
  waves: [{ budget: 16, titans: 1, when: 'start' }, { budget: 16, titans: 1, when: 'half' }, { budget: 20, titans: 1, when: 'half' }],
});
