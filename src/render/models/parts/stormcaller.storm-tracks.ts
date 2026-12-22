import type { V2 } from '../../titan';
import { couplingZ } from '../common';
import { partLook } from '../define';

/** A wing that is also a bolt, side view: [back, up]. */
const WING: V2[] = [[0.3, -0.16], [0.24, 0.14], [-0.14, 0.3], [-0.02, 0.4], [-0.5, 0.66], [-0.36, 0.72], [-1.0, 1.12], [-0.54, 0.58], [-0.68, 0.52], [-0.24, 0.24], [-0.38, 0.18], [0.0, -0.2]];

/** Winged heels, but the wings are lightning, over a caterpillar track that leaves scorch marks. */
export default partLook({
  slot: 'legs',
  // Toes to the player, or the wings sweep back past both sides of the view.
  hold: { turn: [-0.2, 0.25, 0], scale: 3.1, at: [0, 0.2, 0] },
  draw(b, base, foot, mirror) {
    const { pen } = b;
    pen.on(base, mirror, () => {
      couplingZ(pen, 0.32);
      pen.prism('armourDark', [[0, 0.46], [0.3, 0.24], [0.3, -0.16], [0, -0.42], [-0.3, -0.16], [-0.3, 0.24]], 0.18, 0.42, 0.06, { scale: [0.72, 0.8] });
      pen.at([0, 0.02, 0.42], [0, 0, 0], () => { pen.seam([[-0.13, 0.1], [0, 0.2], [0.13, 0.1]], 0.045, 0.012, 'armour'); pen.seam([[-0.13, -0.06], [0, 0.04], [0.13, -0.06]], 0.045, 0.012, 'armour'); });
      pen.both(() => pen.acrossX([0.36, 0.02, 0.24], () => pen.lathe('armour', [[0.17, -0.1], [0.17, 0.08], [0.1, 0.12]], 10)));
    });
    for (const [name, s] of [['WingA', 1], ['WingB', -1]] as const) pen.on(b.node(`${base}${name}`, base, [s * 0.44, 0.02, 0.24], [0, s * 0.3, 0]), false, () => pen.sidePrism('signal', WING, -0.05, 0.05, 0.02));
    pen.on(foot, mirror, () => {
      // One belt over four wheels, cleats all round
      const top = 0.36, belt: V2[] = [[-0.62, 0.03], [0.66, 0.03], [0.98, 0.2], [1.02, 0.34], [0.9, 0.44], [0.3, top], [-0.5, top], [-0.8, 0.26], [-0.8, 0.12]];
      pen.both(() => {
        pen.sidePrism('frame', belt, 0.2, 0.48, 0.03);
        for (const [z, y, r] of [[-0.56, 0.2, 0.13], [-0.14, 0.17, 0.11], [0.26, 0.17, 0.11], [0.74, 0.27, 0.13]]) pen.acrossX([0.48, y, z], () => pen.lathe('armour', [[r, -0.04], [r, 0.04], [r * 0.6, 0.07]], 10));
        for (let i = 0; i < 6; i++) pen.box('armourDark', 0.34, 0.06, 0.09, [0.34, 0.01, -0.58 + i * 0.24], [0, 0, 0], 0.015);
        pen.box('armourDark', 0.34, 0.06, 0.09, [0.34, 0.12, 0.86], [-0.5, 0, 0], 0.015);
        pen.sidePrism('signal', [[-0.72, 0.4], [0.24, 0.42], [0.92, 0.5], [0.96, 0.57], [0.2, 0.5], [-0.78, 0.47]], 0.18, 0.52, 0.02);
      });
      pen.box('armourDark', 0.5, 0.18, 0.7, [0, 0.32, 0], [0, 0, 0], 0.03);
    });
  },
  move(node, { time, sinceFire: t }) {
    const beat = t < 0.8 ? Math.sin(t * 26) * Math.exp(-t * 3.5) * 0.5 : Math.sin(time * 2) * 0.03;
    node('WingA').rotation.set(beat, 0.3, 0);
    node('WingB').rotation.set(beat, -0.3, 0);
  },
});
