// The biggest dune runs away like an hourglass, and the titan under it comes up: its chest is a wide new hill with two of its
// limbs for ramps and its shoulders for steps, its head and its raised hand were there all along. The plate that stood on the
// crest now stands on its chest, so you can go from the head along the plate and down a limb without touching the sand.
import { change } from '../../core/define';
import { add, vec, type Vec } from '../../core/vec';
import { sloping } from '../../director/build';
import { DUNE } from '../arenas/graveyard.dunes';

export const CHEST = vec(16, 7, 18), SLAB = 0.98, WIDE = 7;

export default change({
  name: 'The Buried Titan', shout: 'The sand is draining away!', advice: 'Climb the titan underneath', warn: 3,
  build(b, rng) {
    // One arm always lies towards the way in, so the first side anybody sees is one to run up. The other way up is a leg or the other arm.
    const { at, yaw, run } = DUNE, leg = rng.next() < 0.5, across = vec(Math.cos(yaw), 0, -Math.sin(yaw)), along = vec(Math.sin(yaw), 0, Math.cos(yaw));
    const by = (a: number, l: number, y = 0): Vec => add(add(vec(at.x, y, at.z), across, a), along, l);
    b.look(by(0, 6, 9));
    for (const s of [1, -1]) b.drop('ramp', by((s * run) / 2, 0));
    b.drop('dune', at);
    b.drop('footing', at);
    // It stood between the way in and the arm. The hole takes it as well.
    b.drop('wallrun', vec(-23, 0, 16), 0.2);

    const flat = { yaw, pitch: 0, roll: 0 }, rises = { seconds: 2.2, curve: 'slide', solid: 'after' } as const, top = CHEST.y, deep = vec(0, -10, 0);
    b.piece({ id: 'chest', look: 'torso', size: CHEST, wait: 0.3, ...rises, from: { ...flat, at: by(0, 6, -9) }, to: { ...flat, at: by(0, 6) } });
    // High enough to jump on from the sand, and on from there: whoever stands under the chest is never two jumps from the top.
    for (const s of [1, -1]) b.piece({ id: `shoulder.${s}`, look: 'limb', size: vec(7.5, 3.4, 5), wait: 0.6, ...rises, from: { ...flat, at: by(s * 9.4, -2.9, -6) }, to: { ...flat, at: by(s * 9.4, -2.9) } });
    const limb = (id: string, low: Vec, high: Vec, wait: number): void => {
      const to = sloping(low, high, SLAB), dir = add(high, low, -1);
      b.piece({ id, look: 'ramp', size: vec(WIDE, SLAB, Math.hypot(dir.x, dir.y, dir.z)), wait, ...rises, from: { ...to, at: add(to.at, deep) }, to });
      b.way(add(low, dir, 0.06), 'Climb up');
    };
    limb('arm', by(-23, 3), by(-7.9, 3, top), 0.8);
    if (leg) limb('leg', by(4, 30.5), by(4, 14.9, top), 1.2); else limb('other', vec(26.3, 0, 27.5), by(7.9, 10, top), 1.2);
    b.loosen('wallrun', vec(1.5, 3, 25), { id: 'plate', wait: 0.3, seconds: 2.2, curve: 'slide', solid: 'both', to: leg ? { at: by(7.4, 5.5, top), yaw } : { at: by(0, 14.4, top), yaw: yaw + Math.PI / 2 } });

    b.spawn('titan', by(-1.5, 6, top));
    b.spawn('titan', by(15, 4));
    for (const [a, l] of [[-6, -1], [-2, 11]]) b.spawn('infantry', by(a, l, top));
  },
});
