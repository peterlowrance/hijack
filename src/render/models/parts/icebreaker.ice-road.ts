import { couplingZ, icicles } from '../common';
import { partLook } from '../define';

/** A road layer: two tanks and a pair of jets above a sledge runner that pushes its own ice in front of it. */
export default partLook({
  slot: 'legs',
  draw(b, base, foot, mirror) {
    const { pen } = b;
    pen.on(base, mirror, () => {
      couplingZ(pen, 0.32);
      pen.box('armourDark', 0.62, 0.5, 0.22, [0, 0.06, 0.3], [0, 0, 0], 0.05);
      pen.both(() => {
        pen.at([0.2, 0.1, 0.52], [0, 0, 0], () => {
          pen.lathe('armour', [[0, -0.42], [0.13, -0.36], [0.18, -0.22], [0.18, 0.34], [0.12, 0.46], [0, 0.5]], 12);
          pen.lathe('signal', [[0.18, -0.02], [0.205, 0.01], [0.205, 0.17], [0.18, 0.2]], 12);
        });
        // Jet, pointing down the road
        pen.hose('frame', [[0.2, -0.3, 0.5], [0.22, -0.5, 0.42], [0.24, -0.62, 0.5]], 0.07, 6, 6);
        pen.at([0.24, -0.62, 0.48], [Math.PI / 2 + 0.55, 0, 0], () => {
          pen.lathe('armourDark', [[0.09, 0], [0.12, 0.12], [0.2, 0.36]], 10, false, 'end');
          pen.lathe('glow', [[0.05, 0.16], [0.185, 0.355]], 10, true);
        });
      });
    });
    pen.on(foot, mirror, () => {
      // Curled like a toboggan
      pen.sidePrism('armourDark', [[-0.7, 0.0], [0.9, 0.0], [1.34, 0.12], [1.62, 0.4], [1.64, 0.76], [1.44, 0.98], [1.22, 0.92], [1.4, 0.84], [1.5, 0.66], [1.46, 0.46], [1.24, 0.26], [0.86, 0.14], [-0.7, 0.12]], -0.56, 0.56, 0.03);
      pen.both(() => pen.sidePrism('signal', [[0.0, 0.03], [0.86, 0.04], [1.26, 0.16], [1.52, 0.42], [1.54, 0.64], [1.46, 0.46], [1.22, 0.24], [0.84, 0.11], [0.0, 0.1]], 0.55, 0.6, 0.01));
      // Broken floes riding up the front
      for (const [x, y, z, r, w] of [[0.26, 0.3, 1.5, 0.9, 0.5], [-0.24, 0.5, 1.6, 1.15, 0.46], [0.08, 0.82, 1.56, 1.5, 0.42]]) pen.box('armour', w, 0.1, 0.42, [x, y, z], [-r, x * 1.4, x], 0.03);
      icicles(pen, [-0.44, 0.92, 1.42], [0.44, 0.92, 1.42], 4, 0.3);
    });
  },
});
