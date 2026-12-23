// The mains burst. Steam shoots out of every gap and out of the crowns of the pipes, and throws up whoever stands there. A thick
// main is torn out, which leaves a wide field, and ends up leaning on a roof; a thin one lands across the top, higher than the bridges.
import { change } from '../../core/define';
import { dist, vec, type Vec } from '../../core/vec';
import { lying } from '../../director/build';

/** Two versions. `torn`: the middle of the main that goes, and its length. `leans` and `across`: from where to where the two end up. `from`: the main the thin one shot out of. */
const NORTH = {
  torn: vec(39.5, 0, -22), long: 21, leans: [vec(22.5, 0.2, -36.6), vec(41.3, 9.5, -36)], from: [vec(-8.8, 4, -22), vec(15.8, 4, -22)], across: [vec(-4, 10.45, -36), vec(12, 10.45, -17.4)],
  field: [[37, -25], [45, -23.5]], crowns: [[-40, -22], [-20, 0], [21, 0], [2, 22]], posts: [[33, -20, 0], [46, -27, 0], [38, -36.2, 7.9], [4, -26.8, 10.45]],
};
const SOUTH = {
  torn: vec(-0.5, 0, 22), long: 25, leans: [vec(-21, 0.2, 38), vec(2.4, 8.5, 38)], from: [vec(25.2, 4, 22), vec(49.8, 4, 22)], across: [vec(13, 10.45, 37), vec(32.4, 10.45, 21.8)],
  field: [[-4, 26], [5, 22]], crowns: [[-40, 22], [-20, 0], [21, 0], [2, -22]], posts: [[-9, 27, 0], [9, 29, 0], [-8, 38, 5], [22, 30, 10.45]],
};
/** In the gaps between the ends of the mains, clear of the wall that hangs over each. */
const GAPS = [[-15.5, -21.4], [22.5, -22.6], [0.5, -0.6], [-19.5, 22.6], [18.5, 21.4]];

export default change({
  name: 'Burst Pipes', shout: 'The pipes are bursting!', advice: 'Stand on the steam to fly up high', warn: 3,
  build(b, rng) {
    const { torn, long, leans, from, across, field, crowns, posts } = rng.next() < 0.5 ? NORTH : SOUTH, middle = (p: readonly Vec[]): Vec => vec((p[0].x + p[1].x) / 2, 6, (p[0].z + p[1].z) / 2);
    b.look(middle(leans));

    b.gone('pipe', torn);
    const flat = lying(vec(torn.x - long / 2, 4.95, torn.z), vec(torn.x + long / 2, 4.95, torn.z), 4.9);
    b.piece({ id: 'main', look: 'pipe', size: vec(4.9, dist(leans[0], leans[1]), 4.9), from: flat, to: lying(leans[0], leans[1], 4.9), wait: 0, seconds: 1.8, curve: 'burst', solid: 'after' });
    b.piece({ id: 'high', look: 'pipe', size: vec(3.4, dist(across[0], across[1]), 2.4), from: lying(from[0], from[1], 2.4), to: lying(across[0], across[1], 2.4), wait: 1, seconds: 1.8, curve: 'burst', solid: 'after' });

    for (const [x, z] of GAPS) { b.vent(vec(x, 0, z), 2.2, 12); b.way(vec(x, 0, z), 'Ride the steam'); }
    for (const [x, z] of crowns) b.vent(vec(x, 5, z), 2, 9);

    for (const [x, z] of field) b.spawn('titan', vec(x, 0, z));
    for (const [x, z, y] of posts) b.spawn('infantry', vec(x, y, z));
  },
});
