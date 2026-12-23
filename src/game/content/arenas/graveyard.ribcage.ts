// Something enormous died on its back. Its spine is the only cover down the
// middle, its ribs stand up on both sides, and you can run what is left of its armour.
import { arena } from '../../core/define';
import { vec } from '../../core/vec';
import { containers, doors, dune, EAST, slope, spawns, walkway } from '../../director/build';

/** How long every rib is. The sand hides the lower end, and it takes the whole of it to reach anything once they fall. As wide as a road, because then you run up them. */
export const RIB = 15.4, WIDE = 3.4;

export default arena({
  biome: 'graveyard', name: 'The Ribcage', size: vec(128, 44, 92),
  build(b) {
    b.floor(vec(), vec(128, 2, 92));
    for (let x = -36; x <= 36; x += 12) for (const s of [1, -1]) b.block(vec(x, 14 - Math.abs(x) / 9 - RIB, s * 15), vec(WIDE, RIB, 2.6), 'rib');
    for (let x = -30; x <= 30; x += 10) b.block(vec(x, 0, 0), vec(4.4, 2.6, 3.4), 'spine');

    // Armour still hanging between the southern ribs.
    b.wallrun(vec(-34.6, 0, 15), vec(-25.3, 0, 15), 8);
    b.wallrun(vec(-11.4, 0, 15), vec(-1.3, 0, 15), 8);
    b.wallrun(vec(12.6, 0, 15), vec(22.6, 0, 15), 8);
    b.wallrun(vec(34, 0, 8), vec(44, 0, -2), 8);
    b.wallrun(vec(28, 0, -29), vec(8, 0, -29), 7.5);

    // Scaffolding left by whoever was cutting it up, along the northern ribs.
    walkway(b, vec(-36, 8, -18), vec(36, 8, -18), 3);
    slope(b, vec(-51, 0, -18), vec(-36, 8, -18), 3);
    // An arm thrown out to the south, big enough to walk along.
    b.block(vec(4, 0, 30), vec(46, 4.5, 6), 'limb');
    slope(b, vec(-28, 0, 30), vec(-19, 4.5, 30), 5);
    b.block(vec(32, 0, 31), vec(8, 3, 8), 'hand', 0.3);
    b.block(vec(8, 4.5, 30), vec(6, 2.4, 4), 'plate');

    // The skull, and the hips it came apart from.
    b.block(vec(46, 0, -28), vec(12, 10, 12), 'skull', 0.25);
    b.block(vec(38, 0, -24.5), vec(4, 3.4, 5), 'plate', 0.25);
    b.block(vec(40.6, 0, -18.8), vec(5, 6.8, 4), 'plate', 0.25);
    b.block(vec(-46, 0, 14), vec(9, 7, 14), 'torso', -0.2);
    dune(b, vec(-24, 0, -36), 26, 3, 8, Math.PI / 2);
    dune(b, vec(52, 0, 30), 22, 3.4, 9, 0);

    containers(b, [[-8, -8, 1], [18, 7, 1, true], [-24, 8, 1], [30, -8, 1, true], [52, 6, 1, true]], 'scrap', vec(4.5, 2.4, 3), 70);
    for (const [x, z, yaw] of [[-40, -6, 1.4], [6, 8, 0.2], [-16, -9, 0.4], [44, 14, 1.2], [-12, 22, 0.1], [54, -10, 1.5], [20, -36, 0.2], [-44, 34, 0.7]]) b.breakable(vec(x, 0, z), vec(3.4, 1.2, 0.8), 40, 'plating', yaw);

    b.prop('bones', vec(-54, 0, -34), 0.5);
    b.prop('bones', vec(22, 0, 40), 2);
    b.prop('cables', vec(-46, 7, 14), 0.4);
    b.prop('banner', vec(46, 10, -28), 0);
    b.prop('sword', vec(-52, 0, 38), 0.6);

    b.spawn('pilot', vec(-59, 0, 0));
    spawns(b, 'titan', [[-14, 7], [14, -7], [40, -8], [-30, -26], [-28, 38], [32, 22], [2, -40], [52, 0], [-26, -4]]);
    spawns(b, 'infantry', [
      [-22, -8], [24, 6], [54, -4], [54, 14], [-10, -26], [40, 40], [0, 40], [-46, -38], [56, -40], [22, -24], [-36, 26], [-48, 2],
      [-20, -18, 8], [4, -18, 8], [28, -18, 8], [-6, 30, 4.5], [20, 30, 4.5], [46, -28, 10],
    ]);
    spawns(b, 'air', [[0, -11, 17], [24, 11, 16], [46, -28, 15], [-46, 14, 13]]);
    doors(b, EAST, [[63, -14], [63, 0], [63, 14]]);
  },
  waves: [{ budget: 12, titans: 1, when: 'start' }, { budget: 15, titans: 1, when: 'half' }, { budget: 16, titans: 2, when: 'clear' }],
});
