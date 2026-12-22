// The Colossus' arena and the end of the run. The biggest floor in the game,
// ringed with the titans that tried before you: the only cover it cannot break.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, dune, EAST, mirror, spawns } from '../../director/build';

export default arena({
  biome: 'graveyard', name: 'Last Stand', size: vec(152, 60, 136),
  build(b) {
    b.floor(vec(), vec(152, 2, 136));

    mirror('xz', (sx, sz) => {
      // The fallen, each with a way up its back.
      b.block(vec(sx * 38, 0, sz * 34), vec(15, 9, 11), 'torso');
      b.block(vec(sx * 48, 0, sz * 34), vec(4, 6.2, 6), 'limb');
      b.block(vec(sx * 52, 0, sz * 34), vec(3.4, 3, 6), 'limb');
      // Their armour stands in a ring you can run all the way round.
      b.wallrun(vec(sx * 30, 0, sz * 42), vec(sx * 45, 0, sz * 42), 9);
      b.wallrun(vec(sx * 56, 0, sz * 38), vec(sx * 56, 0, sz * 14), 9);
      b.breakable(vec(sx * 24, 0, sz * 14), vec(5, 7, 5), 420, 'wreck', 0.5 * sx * sz);
    });
    for (const s of [1, -1]) {
      b.wallrun(vec(-20, 0, s * 42), vec(20, 0, s * 42), 9);
      // Swords the size of masts, planted where their owners stopped.
      // Out of reach of the Colossus, which circles 20 m from the middle and lies down over another 21,
      // and clear of the way it comes in.
      b.block(vec(s * 64, 0, s * -24), vec(3, 19, 5), 'blade');
      b.block(vec(s * 64, 19, s * -24), vec(1.2, 6, 1.2), 'grip');
      b.block(vec(0, 0, s * 57), vec(5, 19, 3), 'blade');
      b.block(vec(0, 19, s * 57), vec(1.2, 6, 1.2), 'grip');
      dune(b, vec(0, 0, s * 57), 60, 4, 10, Math.PI / 2);
    }

    containers(b, [[-30, 6, 1, true], [30, -6, 1, true], [-10, 22, 1], [10, -22, 1]], 'scrap', vec(4.5, 2.4, 3), 90);
    for (const [x, z, yaw] of [[-20, -4, 1.5], [20, 4, 1.5], [6, 16, 0.2], [-6, -16, 0.2], [-62, 10, 1.4], [62, -10, 1.4], [-34, 20, 0.6], [34, -20, 0.6]]) b.breakable(vec(x, 0, z), vec(3.4, 1.2, 0.8), 40, 'plating', yaw);

    b.prop('bones', vec(-66, 0, -56), 0.5);
    b.prop('bones', vec(66, 0, 56), 2);
    b.prop('banner', vec(-38, 9, -34), 0);
    b.prop('banner', vec(38, 9, 34), 1);
    b.prop('cables', vec(38, 9, -34), 1);
    b.prop('sword', vec(-66, 0, 50), 0.6);

    b.spawn('pilot', vec(-70, 0, 0));
    // The first one is where the boss belongs.
    spawns(b, 'titan', [[10, 0], [-46, -12], [-46, 12], [50, -8], [50, 8], [-14, -36], [14, 37], [64, -46], [64, 46], [-30, 18], [-32, -18], [72, -22], [-20, 28]]);
    spawns(b, 'infantry', [
      [70, -26], [70, 26], [-66, -40], [-66, 40], [46, -58], [46, 60], [-46, -60], [-46, 60], [26, -36], [-26, 36], [68, 0], [-24, -48],
      [-38, -34, 9], [38, -34, 9], [-38, 34, 9], [38, 34, 9],
    ]);
    spawns(b, 'air', [[60, 60, 15], [-60, -60, 15], [60, -60, 15], [20, 60, 14]]);
    doors(b, EAST, [[75, -14], [75, 0], [75, 14]]);
  },
  waves: [],
});
