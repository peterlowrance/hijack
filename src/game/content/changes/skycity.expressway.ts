// The middle of the road breaks off and falls into the clouds. One lane holds, and the road beside it folds down into a bank that
// titans can walk back up. Across the rest there is a slab that jams, a sign to run along, and the overhead sign, which comes
// down as a way up to the pier left standing in the gap.
import { change } from '../../core/define';
import { dist, scale, add, sub, vec, yawOf, type Vec } from '../../core/vec';

/** How steeply the bank hangs. */
const BANK = 0.36;
const BEAM = 0.5, PIER = { x: -10, z: 2, high: 7.5 };

export default change({
  name: 'Road Closed', shout: 'The road is falling down!', advice: 'Jump the gap, or climb the fallen sign', warn: 3.5,
  build(b, rng) {
    // The arena is the same turned half way round, so either side of the road can go.
    const s = rng.next() < 0.5 ? 1 : -1, at = (x: number, y: number, z: number): Vec => vec(x * s, y, z * s);
    // The pylon the road hangs from, which only the picture knows about: it goes first, and it is the one thing that can be seen from both ends.
    b.look(at(-3.5, 24, 22));

    b.gone('car', at(-4, 0, 6), 1);
    b.gone('car', at(4, 0, -6), 1);
    b.drop('floor', at(-10.5, 0, 9), 0);
    b.drop('floor', at(-10.5, 0, 0), 0.2);
    b.drop('floor', at(3.5, 0, 9), 0.9);
    // Both quicker than a fall, so whoever is on them lands on them.
    b.loosen('floor', vec(), { id: s > 0 ? 'bank.north' : 'bank.south', wait: 0.6, seconds: 0.4, curve: 'fall', solid: 'both', to: { at: at(0, -5 * Math.sin(BANK) - 2 * Math.cos(BANK), 5 * Math.cos(BANK) - 5 - 2 * Math.sin(BANK)), pitch: BANK * s } });
    b.loosen('floor', at(-3.5, 0, 9), { id: 'slab', wait: 0.4, seconds: 0.3, curve: 'fall', solid: 'both', to: { at: at(-3.5, -3.4, 9), pitch: 0.12 * s } });

    // Both legs of the overhead sign go over the side, and it swings round on to the pier.
    for (const z of [11.4, -11.4]) b.loosen('pillar', at(0, 0, z), { id: `leg.${z}`, wait: 0.3, seconds: 2.4, curve: 'fall', solid: 'never', to: { at: at(0, -45, z * 1.5), pitch: 2.2 * Math.sign(z * s) } });
    const low = at(17, 0.15, PIER.z), high = at(-8.3, PIER.high + 0.12, PIER.z), dir = sub(high, low), yaw = yawOf(dir), pitch = Math.asin(dir.y / dist(low, high));
    const up = vec(Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch));
    b.loosen('walkway', vec(0, 9, 0), { id: 'sign', wait: 0.3, seconds: 1.6, curve: 'fall', solid: 'both', to: { at: add(scale(add(low, high), 0.5), up, -BEAM), yaw, pitch } });
    // What the pier stands on. It was there all along, under the road.
    const foot = { at: at(PIER.x, -40, PIER.z), yaw: 0, pitch: 0, roll: 0 };
    b.piece({ id: 'footing', look: 'tower', size: vec(5, 40, 3.4), from: foot, to: foot, wait: 0, seconds: 0.1, curve: 'slide', solid: 'both' });

    b.way(low, 'Climb up');
    b.way(at(-16, 0, 6), 'Jump the gap');
    b.spawn('titan', at(5, 0, -8.6));
    b.spawn('infantry', at(PIER.x, PIER.high, PIER.z));
    b.spawn('infantry', at(10, 0, -7));
  },
});
