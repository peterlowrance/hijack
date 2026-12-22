// Icebreaker's arena: a ring of bergs it can smash one by one, four walls of
// old ice it cannot, and a running track of walls round the outside.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, EAST, mirror, slope, spawns, walkway } from '../../director/build';

export default arena({
  biome: 'shipyard', name: "Breaker's Berth", size: vec(124, 44, 108),
  build(b) {
    b.floor(vec(), vec(124, 2, 108));
    b.block(vec(0, 0, 0), vec(54, 0.06, 40), 'ice');

    mirror('xz', (sx, sz) => {
      b.block(vec(sx * 36, 0, sz * 30), vec(9, 11, 9), 'icewall', sx * sz * 0.3);
      b.wallrun(vec(sx * 44, 0, sz * 22), vec(sx * 44, 0, sz * 4), 8);
      b.wallrun(vec(sx * 30, 0, sz * 23.4), vec(sx * 41, 0, sz * 23.4), 8);
      b.breakable(vec(sx * 18, 0, sz * 22), vec(5, 7.5, 5), 420, 'ice', 0.4 * sx);
      b.breakable(vec(sx * 27, 0, sz * 10), vec(3.4, 4, 3.4), 200, 'ice', 0.9 * sz);
    });
    // Galleries north and south, with walls beneath them that lead up.
    for (const s of [1, -1]) {
      walkway(b, vec(-24, 8, s * 40), vec(24, 8, s * 40), 4);
      for (const x of [-22, 0, 22]) b.block(vec(x, 0, s * 41), vec(1, 7.5, 1), 'pillar');
      slope(b, vec(s * 40, 0, s * 40), vec(s * 24, 8, s * 40), 3.4);
      b.wallrun(vec(-22, 0, s * 33), vec(22, 0, s * 33), 9);
      containers(b, [[s * -27, s * 46, 1, true]]);
    }
    for (const [x, z, yaw] of [[-8, 14, 0.2], [9, -14, 0.1], [-34, 8, 1.2], [34, -2, 1.5]]) b.breakable(vec(x, 0, z), vec(3.4, 1.15, 0.8), 40, 'barrier', yaw);

    b.prop('propeller', vec(-56, 0, -40), 0.6);
    b.prop('anchor', vec(-54, 0, 40), 0.8);
    b.prop('snowdrift', vec(52, 0, -44), 0.2);
    b.block(vec(-57, 0, -28), vec(0.9, 10, 0.9), 'floodlight', 1);
    b.block(vec(54, 0, 28), vec(0.9, 10, 0.9), 'floodlight', -2);

    // Past the last walls, with nothing between you and the ice it comes out of.
    b.spawn('pilot', vec(-41, 0, 0));
    // The first one is where the boss starts from.
    spawns(b, 'titan', [[14, 0], [-46, -36], [-46, 37], [48, -36], [48, 36], [0, -26], [0, 26], [33, 16], [33, -16], [-33, 16], [-33, -16], [-54, -20], [-54, 20], [56, -22], [56, 20]]);
    spawns(b, 'infantry', [
      [0, -47], [0, 47], [54, 8], [54, -12], [-52, -46], [-52, 46], [46, -46], [46, 46],
      [-16, -40, 8], [16, -40, 8], [-16, 40, 8], [16, 40, 8],
    ]);
    spawns(b, 'air', [[-40, -44, 14], [40, 44, 14], [44, -40, 14]]);
    doors(b, EAST, [[61, -14], [61, 0], [61, 14]]);
  },
  waves: [],
});
