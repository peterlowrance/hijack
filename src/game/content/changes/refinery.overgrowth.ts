// The jungle burns away: no more roots to hide behind. The dead tree south of the tower falls against the highest terrace, so the
// road round the tower no longer ends up there: run up, down the trunk, and round again. Two branches fall off the roof of the tower.
import { change } from '../../core/define';
import { add, dist, scale, sub, vec, type Vec } from '../../core/vec';
import { lying, sloping } from '../../director/build';

const FOOT = vec(27, 0, 47), TOP = vec(16, 12.3, 14.5), THICK = 3, WIDE = 6;
/** The roots it was torn out with lie spread at its foot, twice as wide as the trunk: metres of it that they reach up. */
const SPREAD = { wide: 12.5, up: 9 };
/** Where the roots lie, in the order the fire gets to them. */
const ROOTS = [[32, 34], [2, 48], [40, 6], [24, -44], [-43, 32], [-20, -46], [-42, -14]];

export default change({
  name: 'Wildfire', shout: 'The jungle is burning!', advice: 'The tree is falling. Run up the trunk', warn: 3,
  build(b, rng) {
    b.look(vec(24, 12, 38));
    ROOTS.forEach(([x, z], i) => b.gone('root', vec(x, 0, z), 1, i * 0.45));

    const tree = lying(FOOT, TOP, THICK);
    b.piece({ id: 'tree', look: 'root', size: vec(WIDE, dist(FOOT, TOP), THICK), from: { ...tree, at: FOOT, pitch: 0 }, to: tree, wait: 0.6, seconds: 2, curve: 'fall', solid: 'both' });
    const spread = sloping(add(FOOT, vec(0, -0.05)), add(add(FOOT, sub(TOP, FOOT), SPREAD.up / dist(FOOT, TOP)), vec(0, -0.05)), 0.9);
    b.piece({ id: 'roots', look: 'root', size: vec(SPREAD.wide, 0.9, SPREAD.up), from: { ...spread, at: add(spread.at, vec(0, -4)) }, to: spread, wait: 2.5, seconds: 0.5, curve: 'slide', solid: 'after' });
    b.way(FOOT, 'Up the trunk', 8);

    // Both lie on the roof of the tower until then: one jams against its side and leads up to the best view in the place, the other
    // becomes a bridge from the north terrace to a roof in one corner or in the other.
    const branch = (id: string, near: Vec, far: Vec, wide: number, along: number, wait: number): void => {
      const to = lying(near, far, 1.4), half = scale(sub(far, near), -0.5);
      b.piece({ id, look: 'root', size: vec(wide, dist(near, far), 1.4), from: lying(vec(half.x, 28.4, half.z + along), vec(-half.x, 28.4, -half.z + along), 1.4), to, wait, seconds: 1.3, curve: 'fall', solid: 'after' });
    };
    const east = rng.next() < 0.5;
    branch('lookout', vec(10.6, 12.1, -14), vec(10.6, 19.6, 9.6), 2.6, 0, 1.6);
    branch('bridge', east ? vec(19.6, 8.3, -33) : vec(-19.6, 8.3, -33), east ? vec(42, 8.3, -38.5) : vec(-42, 7.3, -36), 3, -4, 2.2);

    b.spawn('titan', vec(38, 0, 34));
    b.spawn('titan', vec(-43, 0, 31));
    for (const at of [vec(10.6, 18.15, 5), vec(40, 0, 27), vec(-45, 0, 26), vec(-40, 0, -16), east ? vec(30, 8.3, -35.55) : vec(-30, 7.85, -34.35)]) b.spawn('infantry', at);
  },
});
