// The airship that hangs over the end of the street comes down between the roofs and breaks its back. Its hull is a third
// bridge, wide enough for titans, its sides are walls to run along, and its tail fins lead up to the stairhouse and the tightrope.
import { change } from '../../core/define';
import { add, dist, vec, type Vec } from '../../core/vec';
import { lying } from '../../director/build';

/** Where its middle comes to rest: over the drop, with both ends on a roof. `half` is how far the straight part reaches. */
const Z = -28, HIGH = 5, HALF = 13, FOOT = 27, WIDE = 8;
/** Where it hangs until then, seen from where it lands: just outside the north edge, so nobody is launched into it. */
const UP = vec(0, 28, -16);
const FALL = { wait: 0, seconds: 2.6, curve: 'fall', solid: 'after' } as const, FLAT = { yaw: 0, pitch: 0, roll: 0 };

export default change({
  name: 'Crash Landing', shout: 'An airship is crashing!', advice: 'Run over it, or along its sides', warn: 3,
  build(b, rng) {
    // Its tail comes down on one roof or the other.
    const s = rng.next() < 0.5 ? 1 : -1, at = (x: number, y: number, z = Z): Vec => vec(x * s, y, z);
    // Between where it hangs and where it lands.
    b.look(vec(0, 20, -36));

    b.piece({ ...FALL, id: 'hull', look: 'block', size: vec(HALF * 2, 8, WIDE), from: { ...FLAT, at: add(at(0, HIGH - 8), UP) }, to: { ...FLAT, at: at(0, HIGH - 8) } });
    // In the air both ends are in line with the hull; when it hits they bend down on to the roofs.
    for (const [id, end] of [['tail', -1], ['nose', 1]] as const) {
      const low = at(end * FOOT, 0), high = at(end * HALF, HIGH), long = dist(low, high), air = lying(at(end * (HALF + long), HIGH), high, 3);
      b.piece({ ...FALL, id, look: 'block', size: vec(WIDE, long, 3), from: { ...air, at: add(air.at, UP) }, to: lying(low, high, 3) });
    }
    for (const [id, z, high] of [['fin.south', Z + 3.8, 13], ['fin.north', Z - 3.8, 11]] as const) {
      const to = { ...FLAT, yaw: Math.PI / 2, at: at(-21, 0, z) };
      b.piece({ ...FALL, id, look: 'wallrun', size: vec(0.8, high, 12), from: { ...to, at: add(add(to.at, UP), vec(0, 2)) }, to });
    }
    // Engines on its flanks: a step up from the bridge, and one on the far side.
    for (const [id, x, z] of [['engine.south', 7, Z + 5.7], ['engine.north', -5, Z - 5.7]] as const) {
      const to = { ...FLAT, at: at(x, 0.5, z) };
      b.piece({ ...FALL, id, look: 'platform', size: vec(5, 2, 3.4), from: { ...to, at: add(to.at, UP) }, to });
    }

    for (const end of [-1, 1]) b.way(at(end * FOOT, 0), 'Climb up');
    b.spawn('titan', at(0, HIGH));
    b.spawn('titan', s > 0 ? vec(-21, 0, -18) : vec(-20, 0, -34.7));
    b.spawn('infantry', at(9, HIGH));
    b.spawn('infantry', at(-9, HIGH));
  },
});
