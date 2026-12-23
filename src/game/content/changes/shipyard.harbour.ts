// An icebreaker rams through the sea gate and stops with its bow in the ice. Its deck is new high ground,
// both its sides are walls to run along, and the ice it pushed up is a ramp that titans can climb as well.
import { change } from '../../core/define';
import type { Pose } from '../../core/types';
import { add, dist, vec, type Vec } from '../../core/vec';
import { lying } from '../../director/build';

/** The deck, and where the flat of the ship ends and its bow begins. */
const DECK = 6.5, WIDE = 11, BOW = -22, STERN = -70;
const COMES = vec(-60), SECONDS = 2.4;
/** How far along x the gangway is. */
const GANG = -36;

export default change({
  name: 'Icebreaker', shout: 'A ship is coming through the gate!', advice: 'Get out of its way, then take its deck', warn: 3,
  build(b, rng) {
    // Either side of where you came in. `s` points from the ship to the middle of the harbour.
    const south = rng.next() < 0.5, mid = south ? 16.6 : -13.6, s = south ? -1 : 1;
    b.look(vec(-62, 7, mid));

    const part = (id: string, look: string, at: Vec, size: Vec, yaw = 0): void => {
      const to: Pose = { at, yaw, pitch: 0, roll: 0 };
      b.piece({ id, look, size, from: { ...to, at: add(at, COMES) }, to, wait: 0, seconds: SECONDS, curve: 'fall', solid: 'after' });
    };
    part('ship', 'hull', vec((STERN + BOW) / 2, 0, mid), vec(BOW - STERN, DECK, WIDE));
    part('bow', 'hull', vec(BOW, 0, mid), vec(WIDE * Math.SQRT1_2, DECK - 0.03, WIDE * Math.SQRT1_2), Math.PI / 4);
    part('bridge', 'deckhouse', vec(-57, DECK, mid), vec(7, 6, 7));
    part('step', 'platform', vec(-52, DECK, mid + s * 2), vec(3, 3, 3));
    part('plate', 'wallrun', vec(-40, DECK, mid - s * 4.6), vec(0.8, 5, 18), Math.PI / 2);

    // What stands in its way goes when the bow gets there.
    b.gone('wallrun', south ? vec(-22, 0, 17) : vec(-28.5, 0, -16.5), 2, SECONDS * 0.7);

    // The berg at the foot of the ramp breaks as the ice under it heaves up.
    if (south) b.gone('ice', vec(4, 0, 17), 1, SECONDS);
    const low = vec(1, 0, mid + s / 2), high = vec(BOW + 6.5, DECK - 0.05, mid + s / 2), ice = lying(low, high, 1.4);
    b.piece({ id: 'ice', look: 'ice', size: vec(7, dist(low, high), 1.4), from: { ...ice, at: add(ice.at, vec(0, -2.5)), pitch: Math.PI / 2 }, to: ice, wait: SECONDS - 0.4, seconds: 0.7, curve: 'slide', solid: 'after' });

    // A gangway drops off its side like a drawbridge, so that nobody has to go round to the bow.
    const rail = vec(GANG, DECK, mid + (s * WIDE) / 2), shore = vec(GANG, 0, rail.z + s * 12), down = lying(rail, shore, 0.8);
    b.piece({ id: 'gangway', look: 'platform', size: vec(4.6, dist(rail, shore), 0.8), from: { ...down, at: rail, pitch: 0 }, to: down, wait: SECONDS + 0.2, seconds: 1, curve: 'fall', solid: 'after' });
    b.way(shore, 'Up the gangway'); b.way(low, 'Up the ice');

    b.spawn('titan', vec(-26, DECK, mid + s));
    b.spawn('titan', vec(-44, DECK, mid + s));
    for (const at of [vec(-34, DECK, mid + s * 3), vec(-48, DECK, mid - s * 3)]) b.spawn('infantry', at);
  },
});
