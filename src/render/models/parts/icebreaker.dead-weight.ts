import { couplingZ } from '../common';
import { partLook } from '../define';

/** A cast-iron weight with a ring on top, sitting on the spring that throws you back up. */
export default partLook({
  slot: 'legs',
  draw(b, base, foot, mirror) {
    const { pen } = b, weight = b.node(`${base}Weight`, base, [0, 0.12, 0.44]);
    pen.on(base, mirror, () => {
      couplingZ(pen, 0.32);
      pen.box('frame', 0.3, 0.8, 0.14, [0, -0.1, 0.26], [0, 0, 0], 0.03);
      // Coil spring under the weight
      for (let i = 0; i < 4; i++) pen.at([0, -0.4 - i * 0.11, 0.44], [0.12, 0, 0], () => pen.lathe('armour', [[0.23, -0.035], [0.28, 0], [0.23, 0.035]], 12));
      pen.at([0, -0.88, 0.44], [0, 0, 0], () => pen.cyl('armourDark', 0.34, -0.06, 0.06, 12, 0.02));
    });
    pen.on(weight, mirror, () => {
      pen.lathe('armourDark', [[0.4, -0.42], [0.46, -0.36], [0.46, -0.24], [0.42, -0.2], [0.34, 0.26], [0.24, 0.34], [0.12, 0.36]], 12);
      pen.lathe('signal', [[0.425, -0.17], [0.45, -0.13], [0.42, 0.06], [0.385, 0.08]], 12);
      pen.at([0, 0.52, 0], [0, 0, 0], () => pen.frame('armour', [[0.24, 0], [0.17, 0.17], [0, 0.24], [-0.17, 0.17], [-0.24, 0], [-0.17, -0.17], [0, -0.24], [0.17, -0.17]], [[0.13, 0], [0.09, 0.09], [0, 0.13], [-0.09, 0.09], [-0.13, 0], [-0.09, -0.09], [0, -0.13], [0.09, -0.09]], -0.07, 0.07, 0.03));
      // Stamped with an arrow: down
      pen.at([0, 0.13, 0.36], [-0.18, 0, 0], () => pen.prism('armour', [[-0.05, 0.1], [0.05, 0.1], [0.05, 0], [0.13, 0], [0, -0.14], [-0.13, 0], [-0.05, 0]], -0.03, 0.03, 0.01));
    });
    pen.on(foot, mirror, () => {
      // A slab to land on
      pen.hull('armourDark', [{ y: 0, w: 1.28, d: 1.5, z: 0.1, c: 0.3 }, { y: 0.16, w: 1.16, d: 1.38, z: 0.1, c: 0.28 }], 0.04);
      pen.both(() => pen.sidePrism('signal', [[-0.42, 0.05], [0.6, 0.05], [0.5, 0.13], [-0.34, 0.13]], 0.6, 0.66, 0.01));
    });
  },
  move(node, { time, sinceFire: t }) {
    node('Weight').position.y = 0.12 + (t < 0.9 ? -0.26 * Math.exp(-t * 4) * Math.cos(t * 26) : Math.sin(time * 1.6) * 0.012);
  },
});
