import type { V2 } from '../../titan';
import { couplingZ } from '../common';
import { partLook } from '../define';

/** A ship in a bottle, and the ship is lit from inside. */
export default partLook({
  slot: 'core',
  draw(b, base) {
    const { pen } = b, ship = b.node(`${base}Ship`, base, [0, -0.02, 0.56]);
    pen.on(base, false, () => {
      couplingZ(pen);
      pen.hull('armourDark', [{ y: -0.62, w: 0.9, d: 0.5, z: 0.5 }, { y: -0.48, w: 0.7, d: 0.4, z: 0.5 }], 0.04);
      pen.both(() => {
        // Cradle: a yoke under each end of the glass
        pen.at([0.42, 0, 0.56], [0, Math.PI / 2, 0], () => {
          const arc = (r: number): V2[] => [-2.45, -2.0, -1.57, -1.14, -0.69].map((t) => [Math.cos(t) * r, Math.sin(t) * r]);
          pen.prism('signal', [...arc(0.6), ...arc(0.46).reverse()], -0.07, 0.07, 0.025);
        });
        pen.box('frame', 0.16, 0.5, 0.3, [0.34, -0.42, 0.24], [0.4, 0, 0], 0.03);
      });
      // Only the ends and the outline of the bottle are solid: a real pane would hide the ship behind dots
      for (const [y, z] of [[1, 0], [-0.94, 0.34]]) pen.hose('armour', [[-0.62, y * 0.48, 0.56 + z * 0.48], [0.3, y * 0.49, 0.56 + z * 0.49], [0.52, y * 0.44, 0.56 + z * 0.44], [0.66, y * 0.3, 0.56 + z * 0.3]], 0.02, 6, 4);
      pen.at([0, 0, 0.56], [0, 0, -Math.PI / 2], () => {
        pen.lathe('armour', [[0.2, -0.8], [0.38, -0.78], [0.46, -0.7], [0.48, -0.62]], 16);
        pen.lathe('armour', [[0.3, 0.64], [0.19, 0.72], [0.14, 0.8], [0.14, 0.88], [0.19, 0.9], [0.19, 0.98], [0.15, 1.0]], 14);
        pen.lathe('signal', [[0.12, 0.98], [0.15, 1.16], [0.1, 1.2]], 10); // cork
      });
      // Glints on the glass
      pen.at([0, 0.33, 0.93], [-0.72, 0, 0], () => { pen.seam([[-0.42, 0], [0.1, 0]], 0.05, 0, 'glass'); pen.seam([[0.18, 0], [0.3, 0]], 0.05, 0, 'glass'); });
    });
    pen.on(ship, false, () => {
      pen.prism('armourDark', [[-0.56, 0.0], [-0.48, -0.36], [0.36, -0.36], [0.56, -0.08], [0.26, -0.16], [-0.26, -0.16], [-0.32, 0.0]], -0.15, 0.15, 0.03);
      for (const [x, h] of [[-0.18, 0.62], [0.2, 0.54]]) {
        pen.at([x, -0.18, 0], [0, 0, 0], () => pen.cyl('frame', 0.022, 0, h, 5, 0.004));
        // Sails with a belly of wind
        for (const [y0, y1, w] of [[0.1, 0.6, 0.17], [0.66, 0.99, 0.12]]) pen.prism('armour', [[x - w, -0.18 + y0 * h], [x + w * 0.8, -0.18 + y0 * h], [x + w * 1.2, -0.18 + (y0 + y1) * 0.5 * h], [x + w * 0.7, -0.18 + y1 * h], [x - w * 0.8, -0.18 + y1 * h]], -0.05, 0.07, 0.015);
      }
      pen.box('glow', 0.1, 0.1, 0.2, [-0.46, 0.05, 0], [0, 0, 0], 0.02); // stern lantern
    });
  },
  move(node, { time, sinceFire }) {
    const storm = sinceFire < 3 ? 3 : 1, ship = node('Ship');
    ship.rotation.z = Math.sin(time * 1.3 * storm) * 0.09 * storm ** 0.5;
    ship.position.y = -0.02 + Math.sin(time * 1.9 * storm) * 0.02;
  },
});
