import { couplingZ } from '../common';
import { partLook } from '../define';

/** Ice skates sharpened into scythes: a runner either side of the foot, curling up as high as the knee. */
export default partLook({
  slot: 'legs',
  draw(b, base, foot, mirror) {
    const { pen } = b;
    pen.on(base, mirror, () => {
      couplingZ(pen, 0.32);
      // Shin blade
      pen.prism('armourDark', [[0, 0.74], [0.27, 0.3], [0.24, -0.36], [0, -0.66], [-0.24, -0.36], [-0.27, 0.3]], 0.16, 0.38, 0.06, { scale: [0.7, 0.86] });
      pen.at([0, 0, 0.38], [0, 0, 0], () => pen.prism('signal', [[0, 0.42], [0.1, 0.1], [0, -0.4], [-0.1, 0.1]], -0.02, 0.06, 0.03));
      pen.sidePrism('armour', [[0.3, 0.5], [0.62, 0.92], [0.98, 1.12], [0.72, 0.6], [0.6, 0.12], [0.46, -0.44], [0.3, -0.58]], -0.045, 0.045, 0.03);
    });
    pen.on(foot, mirror, () => {
      pen.both(() => {
        pen.sidePrism('armour', [[-0.8, 0.0], [0.9, 0.0], [1.4, 0.16], [1.74, 0.54], [1.82, 1.02], [1.62, 1.42], [1.66, 0.98], [1.5, 0.62], [1.2, 0.36], [0.85, 0.24], [-0.9, 0.2], [-1.24, 0.5], [-1.1, 0.14]], 0.44, 0.52, 0.03);
        for (const z of [-0.45, 0.45]) pen.box('armourDark', 0.12, 0.42, 0.18, [0.44, 0.34, z], [0, 0, 0.25], 0.03);
        pen.acrossX([0.55, 0.42, 0.0], () => pen.lathe('signal', [[0.16, -0.1], [0.16, 0.02], [0.1, 0.05]], 10));
      });
    });
  },
});
