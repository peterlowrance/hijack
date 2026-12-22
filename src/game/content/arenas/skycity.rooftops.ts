// Two roofs with a street's worth of nothing between them. Titans have to use
// the two bridges; you have a stepping stone, two signs and a tightrope.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, EAST, kerbs, mirror, rail, slope, spawns, walkway } from '../../director/build';

export default arena({
  biome: 'skycity', name: 'Twin Roofs', size: vec(136, 46, 104),
  build(b) {
    b.floor(vec(-36, 0, 0), vec(50, 2, 76));
    b.floor(vec(36, 0, 0), vec(50, 2, 76));
    b.floor(vec(0, 0, 0), vec(9, 2, 9));
    for (const z of [-14, 14]) {
      b.floor(vec(0, 0, z), vec(22, 2, 9));
      for (const s of [1, -1]) rail(b, vec(-11, 0, z + s * 4.2), vec(11, 0, z + s * 4.2), z * s === 14 ? [[10.6, 15.4]] : []);
    }

    // Rails round both roofs. The narrow openings are for people.
    for (const s of [1, -1]) {
      rail(b, vec(s * 60.7, 0, -37.7), vec(s * 60.7, 0, 37.7));
      rail(b, vec(s * 60.4, 0, -37.7), vec(s * 11.3, 0, -37.7), [[20, 22.6]]);
      rail(b, vec(s * 60.4, 0, 37.7), vec(s * 11.3, 0, 37.7), [[30, 32.6]]);
      rail(b, vec(s * 11.3, 0, s * -37.7), vec(s * 11.3, 0, s * 37.7), [[19.2, 28.2], [29.5, 32.1], [36.4, 39], [47.2, 56.2]]);
    }

    // Signs to run along over the drop.
    b.wallrun(vec(-15, 0, -6), vec(-1, 0, -6), 7.5);
    b.wallrun(vec(1, 0, 6), vec(15, 0, 6), 7.5);
    b.wallrun(vec(-34, 0, 2), vec(-20, 0, -5), 7);
    b.wallrun(vec(34, 0, -2), vec(20, 0, 5), 7);

    // A tall and a short stairhouse on each roof, turned half way round from each other.
    for (const s of [1, -1]) {
      b.block(vec(s * 36, 0, s * 17), vec(14, 10, 12), 'tower');
      b.block(vec(s * 45, 0, s * 17), vec(4, 3.3, 5), 'platform');
      b.block(vec(s * 41, 0, s * 25), vec(4, 6.7, 4), 'platform');
      b.block(vec(s * 45, 0, s * 23), vec(4, 5, 4), 'platform');
      b.block(vec(s * 34, 0, s * -20), vec(11, 6.8, 10), 'tower');
      b.block(vec(s * 34, 0, s * -27), vec(5, 3.4, 4), 'platform');
      b.block(vec(s * 54, 0, s * -8), vec(4, 6, 10), 'tower');
    }
    // The tightrope: roof to roof, straight over the stepping stone.
    walkway(b, vec(-29, 10, -13), vec(29, 10, 13), 1.8);

    containers(b, [[-20, 20, 1], [20, -20, 1], [-52, 26, 1, true], [52, -28, 1, true]], 'cooler', vec(4, 2.4, 3), 60);
    mirror('x', (s) => {
      for (const [x, z, yaw] of [[18, 3, 1.5], [26, -5, 0.4], [50, 6, 1.4], [44, -32, 0.1]]) b.breakable(vec(s * x, 0, s * z), vec(3.4, 1.2, 0.8), 40, 'planter', yaw);
      b.breakable(vec(s * 22, 0, s * 30), vec(2.4, 1.5, 2.4), 30, 'dish', 0.3);
    });

    b.prop('antenna', vec(-36, 10, -17), 0);
    b.prop('antenna', vec(36, 10, 17), 1);
    b.prop('antenna', vec(34, 6.8, -20), 2);
    b.prop('antenna', vec(-34, 6.8, 20), 3);
    b.prop('flag', vec(-58, 0, 34), 0);
    b.prop('flag', vec(58, 0, -34), 0);

    // You land at the open end of the street: a roof on either hand, and nothing in between.
    b.floor(vec(3.5, 5, 45.5), vec(10, 2, 8.6));
    slope(b, vec(2, 0, 18), vec(3.5, 5, 41.4), 4.6);
    kerbs(b, vec(3.5, 5, 45.5), { x: 10, z: 8.6 }, 'north', 4.6);
    b.spawn('pilot', vec(3.3, 5, 42.2));
    spawns(b, 'titan', [[-20, 11], [-17, -31], [22, -8], [17, 32], [48, -18], [-45, 25], [0, 14], [36, -4], [-14, -16]]);
    spawns(b, 'infantry', [
      [-14, -34], [-52, -32], [-26, 34], [14, 34], [57, 4], [24, -34], [56, 32], [30, 5], [56, -34], [-57, -4], [16, 14], [44, 34],
      [36, 17, 10], [-36, -17, 10], [34, -20, 6.8], [-34, 20, 6.8], [0, 0, 10],
    ]);
    spawns(b, 'air', [[0, -12, 9], [0, 14, 9], [64, 20, 8], [-64, -24, 8], [20, 44, 6]]);
    doors(b, EAST, [[59, -16], [59, 12], [59, 24]]);
  },
  waves: [{ budget: 11, titans: 1, when: 'start' }, { budget: 14, titans: 1, when: 'half' }, { budget: 17, titans: 1, when: 'clear' }],
});
