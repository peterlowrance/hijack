// The Colossus steps over the canyon and puts one foot down on the corner of the second bend. Where that was solid rock there
// is now a hollow open to the canyon on two sides: a shortcut, cliffs to run along, and a third way up for titans.
import { change } from '../../core/define';
import type { Pose } from '../../core/types';
import { dist, vec } from '../../core/vec';
import { sloping } from '../../director/build';
import { STAMP } from '../../sprint/pieces';
import { CORNER } from '../arenas/graveyard.canyon';

const RIM = 9, SKY = 70, STEP = 5.2, DOWN = STEP * STAMP.down, SLAB = 0.98;

export default change({
  name: 'The Footprint', shout: 'The Colossus is stepping over!', advice: 'Look up, then use its footprint', warn: 3,
  build(b, rng) {
    // The way up lies on one side of the print, the open ground with the cliffs on the other.
    const { x, z, w, d } = CORNER, side = rng.next() < 0.5 ? 1 : -1, south = z + d / 2, flat = { yaw: 0, pitch: 0, roll: 0 };
    // High over the rims, where its foot hangs: from the floor of the canyon the corner itself is behind rock.
    b.look(vec(x, 26, z));
    for (const [id, size, up] of [['foot', vec(w - 3, 7, d - 3), 0], ['shin', vec(8, 40, 9), 7]] as const) {
      b.piece({ id, look: 'block', size, wait: 0, seconds: STEP, curve: 'stamp', solid: 'never', from: { ...flat, at: vec(x - 14, SKY + up, z) }, to: { ...flat, at: vec(x, up, z) } });
    }
    b.loosen('mesa', vec(x, 0, z), { id: 'print', wait: DOWN - 0.1, seconds: 0.3, curve: 'fall', solid: 'before', to: { at: vec(x, -RIM - 0.1, z) } });
    b.gone('plating', vec(-10, 0, 20), 1, DOWN);

    // The armour on the canyon wall is torn in two, or two titans would stand nose to nose with it between them. One half stays, the other lands up on the rim.
    b.gone('wallrun', vec(-19, 0, -1.4), 1, DOWN);
    const wall = (at: number): Pose => ({ ...flat, yaw: Math.PI / 2, at: vec(at, 0.5, -1.4) }), half = { look: 'wallrun', wait: DOWN, curve: 'burst', solid: 'after' } as const;
    b.piece({ ...half, id: 'stays', size: vec(0.78, 6.98, 9.9), seconds: 0, from: wall(-25), to: wall(-25) });
    b.piece({ ...half, id: 'torn', size: vec(0.78, 6.98, 11.9), seconds: 1.4, from: wall(-14), to: { ...flat, at: vec(-25, RIM, 8.5) } });

    // Inside the rock all along: it is there the moment the rock is not.
    const ramp = x + side * 5.2, to = sloping(vec(ramp, 0, 1.6), vec(ramp, RIM, south - 0.2), SLAB);
    b.piece({ id: 'ramp', look: 'ramp', size: vec(7.4, SLAB, dist(vec(0, 0, 1.6), vec(0, RIM, south - 0.2))), wait: 0, seconds: 0, curve: 'slide', solid: 'both', from: to, to });
    // The plate that stood across the corner is trodden to bits, and some rock lands on the rim.
    b.gone('wallrun', vec(-5, 0, 14), 1, DOWN);
    b.piece({ id: 'rock', look: 'mesa', size: vec(6, 3.4, 4), wait: DOWN, seconds: 1.5, curve: 'burst', solid: 'after', from: { ...flat, at: vec(x - side * 5, 1, z) }, to: { ...flat, at: vec(x - side * 5, RIM, south + 2.2) } });

    b.way(vec(x - side * 3, 0, 2), 'The footprint');
    b.spawn('titan', vec(x - side * 4.6, 0, 13));
    b.spawn('titan', vec(-8, RIM, 37));
    b.spawn('infantry', vec(x - side * 5, RIM + 3.4, south + 2.2));
    b.spawn('infantry', vec(x - side * 5, 0, 5));
  },
});
