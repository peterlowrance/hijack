// The ribs fall one by one. Two jam against each other over the spine, the highest place in the middle of it all. The
// others lean on the scaffolding in the north or on the arm in the south, so the two long ways are now joined by ramps:
// up one rib, along, down the next. Armour that lay under the sand is knocked upright between them.
import { change } from '../../core/define';
import { vec } from '../../core/vec';
import { lying } from '../../director/build';
import { RIB } from '../arenas/graveyard.ribcage';

const THICK = 2.6, ROW = 15, PEAK = 9;
/** Which pair meets in the middle, which single ribs fall north and south, and where armour comes up beside the pair. Close to the way in, where it can be seen from; the way round the south of the pair stays open for titans. */
const VERSIONS = [{ pair: -24, north: [0, 24], south: 12, armour: [-30, -13] }, { pair: -12, north: [-36, 12], south: 24, armour: [-23, -1] }];
/** Metres along the ground that a rib covers when its top lies this high. */
const run = (high: number): number => Math.sqrt(RIB ** 2 - high ** 2);

export default change({
  name: 'Falling Ribs', shout: 'The ribs are coming down!', advice: 'Run up them and along the armour', warn: 3,
  build(b, rng) {
    const { pair, north, south, armour } = rng.pick(VERSIONS);
    let wait = 0;
    /** The rib at x on one side ends up with its top between two points along z. */
    const fall = (x: number, side: number, low: number, high: number, top: number): void => {
      const { at, pitch } = lying(vec(x, 0, low), vec(x, top, high), THICK);
      b.loosen('rib', vec(x, 0, side * ROW), { id: `rib.${x}.${side}`, wait, seconds: 1.3, curve: 'fall', solid: 'both', to: { at, pitch: high > low ? pitch : -pitch } });
      b.way(vec(x, 0, low), 'Climb up');
      wait += 0.7;
    };
    b.look(vec(pair, 10, 0));
    for (const s of [1, -1]) { fall(pair, s, s * run(PEAK), 0, PEAK); wait -= 0.5; }
    wait += 0.5;
    for (const x of north) fall(x, -1, run(8) - 16.5, -16.5, 8);
    fall(south, 1, 27 - run(4.5), 27, 4.5);

    armour.forEach((x, i) => {
      const at = vec(x, 0, -11), pose = { yaw: Math.PI / 2, pitch: 0, roll: 0 };
      b.piece({ id: `armour.${i}`, look: 'wallrun', size: vec(0.8, 8, 14), wait: 1.3 + i * 0.6, seconds: 1.4, curve: 'burst', solid: 'after', from: { ...pose, at: vec(at.x, -10, at.z) }, to: { ...pose, at } });
    });
    b.spawn('titan', vec(pair + 8, 0, -5.8));
    b.spawn('titan', vec(south - 7, 0, 21.5));
    b.spawn('titan', vec(-38, 0, 1));
    b.spawn('infantry', vec(pair, 8, -18));
    b.spawn('infantry', vec(south, 4.5, 30));
  },
});
