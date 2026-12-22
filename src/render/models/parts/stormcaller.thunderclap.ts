import { couplingZ } from '../common';
import { partLook } from '../define';

const APART = 0.3;

/** A pair of cymbals on a hinge. They clash when it dashes. */
export default partLook({
  slot: 'legs',
  draw(b, base, foot, mirror) {
    const { pen } = b;
    pen.on(base, mirror, () => {
      couplingZ(pen, 0.32);
      pen.box('armourDark', 0.36, 0.34, 0.26, [0, 0, 0.32], [0, 0, 0], 0.05);
      pen.acrossX([0, 0, 0.5], () => pen.cyl('frame', 0.07, -0.62, 0.62, 8, 0.01));
    });
    for (const [name, s] of [['ClapA', 1], ['ClapB', -1]] as const) pen.on(b.node(`${base}${name}`, base, [s * APART, 0, 0.5]), s < 0, () => pen.acrossX([0, 0, 0], () => {
      // Seen from outside: a wide brass dish, a glowing bell in the middle, a strap to hold it by
      pen.lathe('armour', [[0.62, -0.13], [0.64, -0.1], [0.4, 0.02], [0.24, 0.05]], 20, false, 'start');
      pen.lathe('armour', [[0.62, -0.13], [0.4, -0.02], [0.1, 0.03]], 20, true);
      pen.lathe('frame', [[0.47, -0.02], [0.48, 0.0], [0.45, 0.012]], 20, false, 'start');
      pen.lathe('signal', [[0.29, 0.03], [0.28, 0.1], [0.18, 0.21], [0, 0.25]], 14, false, 'start');
      pen.lathe('frame', [[0.09, 0.2], [0.09, 0.3], [0.13, 0.32], [0.13, 0.38]], 8);
    }));
    pen.on(foot, mirror, () => pen.at([0, 0, 0.08], [0, 0, 0], () => {
      // A drum to land on
      pen.stretch([0.86, 1, 1.1], () => {
        pen.lathe('armourDark', [[0.66, 0.0], [0.7, 0.04], [0.64, 0.3], [0.5, 0.36]], 16);
        pen.lathe('signal', [[0.69, 0.05], [0.76, 0.07], [0.75, 0.17], [0.67, 0.19]], 16);
        pen.lathe('armour', [[0.64, 0.27], [0.68, 0.29], [0.66, 0.36], [0.58, 0.38]], 16);
      });
      for (let i = 0; i < 6; i++) pen.at([0, 0, 0], [0, 0.52 + i * 1.047, 0], () => pen.box('frame', 0.06, 0.14, 0.05, [0, 0.24, 0.7], [-0.25, 0, 0], 0.01));
    }));
  },
  move(node, { time, sinceFire: t }) {
    // Wide, then together, then ringing
    const clap = t < 0.08 ? 1 + (t / 0.08) * 0.5 : t < 0.14 ? 1.5 - ((t - 0.08) / 0.06) * 1.08 : t < 0.7 ? 0.42 + ((t - 0.14) / 0.56) * 0.58 : 1;
    const ring = t > 0.14 && t < 1.4 ? Math.sin(t * 90) * Math.exp(-t * 4) * 0.09 : Math.sin(time * 1.8) * 0.015;
    node('ClapA').position.x = APART * clap;
    node('ClapB').position.x = -APART * clap;
    node('ClapA').rotation.set(0, -0.1 + ring, ring);
    node('ClapB').rotation.set(0, 0.1 - ring, ring);
  },
});
