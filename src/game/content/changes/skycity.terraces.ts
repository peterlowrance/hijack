// The decks pull out like drawers and fill both gaps half way up: from the lowest to the highest it is now one staircase, forty
// metres wide. Signs as tall as houses come up out of the clouds beside it, to run along from one deck to the next, and a
// lookout rises out of the lowest step and sees all of it.
import { change } from '../../core/define';
import { vec, type Vec } from '../../core/vec';

const FLAT = { yaw: 0, pitch: 0, roll: 0 };
/** How far a drawer slides. Until then it lies under the deck it belongs to. */
const OUT = 12, THICK = 3, DEEP = -60;
/** The signs: how high and how long, and where the one on the low step stands. They are seen over everything from anywhere. */
const SAIL = { high: 22, long: 18, z: 19.4 };
const LOW = { x: -18, y: 3 }, HIGH = { x: 28, y: 9 };

export default change({
  name: 'Grand Staircase', shout: 'The terraces are sliding out!', advice: 'Jump up the giant steps', warn: 3,
  build(b, rng) {
    // The lookout comes up on one side of the low step, and the titan lands on the other.
    const s = rng.next() < 0.5 ? 1 : -1;
    b.look(vec(LOW.x, 14, SAIL.z * s));

    // No rails where the steps are. Those by the ramps stay.
    for (const x of [-24.3, -11.7]) for (const z of [-10.85, 10.85]) b.gone('parapet', vec(x, 0, z), 1, 0.4);
    for (const x of [21.7, 34.3]) for (const z of [-15.75, 9.15, 26.8]) b.gone('parapet', vec(x, 0, z), 1, 1.2);

    const drawer = (id: string, { x, y }: { x: number; y: number }, from: number, to: number, wait: number): void => {
      const at = vec(x, y - THICK, (from + to) / 2);
      b.piece({ id, look: 'platform', size: vec(OUT, THICK, to - from), from: { ...FLAT, at: { ...at, x: x + OUT } }, to: { ...FLAT, at }, wait, seconds: 1.8, curve: 'slide', solid: 'after' });
    };
    // Each meets the ramps beside it half way up, where a titan can step across.
    drawer('low', LOW, -20.4, 20.4, 1);
    drawer('high.north', HIGH, -26.9, -4.6, 1.8);
    drawer('high.south', HIGH, 4.6, 32, 2.2);

    const rise = (id: string, look: string, at: Vec, size: Vec, wait: number, yaw = 0): void =>
      b.piece({ id, look, size, from: { ...FLAT, yaw, at: { ...at, y: DEEP } }, to: { ...FLAT, yaw, at }, wait, seconds: 2, curve: 'slide', solid: 'after' });
    rise('lookout', 'tower', vec(LOW.x, LOW.y, 13 * s), vec(7, 9, 7), 0);
    rise('step', 'platform', vec(-15, LOW.y, 7.2 * s), vec(4, 6, 4), 0.2);
    // Beside the ramp the titans do not need: they step across to the low step from the other one.
    for (const [id, at, wait] of [['sail.low', vec(LOW.x, LOW.y, SAIL.z * s), 0], ['sail.north', vec(HIGH.x, HIGH.y, -16), 0.5], ['sail.south', vec(HIGH.x, HIGH.y, 28.5), 0.9]] as const) rise(id, 'wallrun', at, vec(0.8, SAIL.high, SAIL.long), wait, Math.PI / 2);

    b.way(vec(LOW.x - 8, 0, 4 * s), 'Climb up');
    b.spawn('titan', vec(LOW.x, LOW.y, -11 * s));
    b.spawn('titan', vec(HIGH.x, HIGH.y, 10.6));
    b.spawn('infantry', vec(LOW.x, LOW.y + 9, 13 * s));
    b.spawn('infantry', vec(HIGH.x, HIGH.y, -10));
    b.spawn('infantry', vec(HIGH.x, HIGH.y, 24));
  },
});
