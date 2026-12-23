// The crane lets go of its load. One half lands upright, the other half jams between it and the crane's own
// walkway, and two towers of containers topple against them from either side: a bridge you can run up, over and
// down again without stopping, wide enough for titans, with the crane's walkway leading off the top of it.
import { change } from '../../core/define';
import { dist, vec, type Vec } from '../../core/vec';
import { lying } from '../../director/build';

/** Where the load lands, how big it is, and how high it hangs before that. */
const LOAD = { along: 13, out: -24, size: vec(6, 5.4, 6), from: 25 };
const TOWER = 2.6, BEAM = 1.4;

export default change({
  name: 'Falling Towers', shout: 'The crane is dropping its load!', advice: 'Stay clear, then run up the ramp', warn: 3,
  build(b, rng) {
    // The two walkways are the same but for a quarter turn, so it can happen beside either.
    const north = rng.next() < 0.5, at = (along: number, y: number, out: number): Vec => (north ? vec(along, y, out) : vec(out, y, along));
    const { along, out, size, from } = LOAD, half = size.x / 2;
    // Between the load and the tower that comes down first.
    b.look(at(along + 5, 12, out));

    const load = { yaw: 0, pitch: 0, roll: 0 };
    b.piece({ id: 'load', look: 'container', size, from: { ...load, at: at(along, from, out) }, to: { ...load, at: at(along, 0, out) }, wait: 0, seconds: 1.3, curve: 'fall', solid: 'after' });

    const low = at(along - half, size.y, out), high = at(1.3, 9, out), beam = lying(low, high, BEAM);
    b.piece({
      id: 'beam', look: 'container', size: vec(4, dist(low, high), BEAM), wait: 0.3, seconds: 1.5, curve: 'fall', solid: 'after',
      from: { ...beam, at: vec(beam.at.x, from + 5, beam.at.z), pitch: Math.PI / 2 }, to: beam,
    });

    const foot = at(along + half + 9.6, 0, out), top = at(along + half, size.y, out), tower = lying(foot, top, TOWER);
    b.piece({
      id: 'tower', look: 'container', size: vec(5.6, dist(foot, top), TOWER), wait: 1.6, seconds: 1.5, curve: 'fall', solid: 'both',
      from: { ...tower, at: at(along + half + 10.9, 0, out), pitch: 0 }, to: tower,
    });

    // The second one falls against the walkway from the other side.
    const far = at(-21.5, 0, out), crest = at(-1.3, 9, out), second = lying(far, crest, TOWER);
    b.piece({
      id: 'second', look: 'container', size: vec(5.6, dist(far, crest), TOWER), wait: 2.4, seconds: 1.6, curve: 'fall', solid: 'both',
      from: { ...second, at: at(-22.8, 0, out), pitch: 0 }, to: second,
    });

    b.way(foot, 'Up the ramp'); b.way(far, 'Up the ramp');

    b.spawn('titan', at(20, 0, -18.4));
    b.spawn('titan', north ? vec(5.5, 0, -18.8) : vec(-33, 0, 22.6));
    b.spawn('titan', at(-13, 0, -18.4));
    if (north) b.spawn('titan', vec(-29, 0, -21));
    b.spawn('infantry', at(along, size.y, out));
    b.spawn('infantry', north ? vec(18, 0, -29.4) : vec(-30, 0, 9));
  },
});
