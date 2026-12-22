import { couplingZ } from '../common';
import { partLook } from '../define';
import { hoop, root } from './distiller.kit/growth';

/** A whistling kettle on each shin and steam jets under each heel. */
export default partLook({
  slot: 'legs',
  draw(b, base, foot, mirror) {
    const { pen } = b, lid = b.node(`${base}Lid`, base, [0, 0.26, 0.58]);
    pen.on(base, mirror, () => {
      couplingZ(pen, 0.32);
      pen.at([0, 0, 0.58], [0, 0, 0], () => {
        pen.lathe('armour', [[0.42, -0.44], [0.5, -0.38], [0.5, -0.22]], 16);
        pen.lathe('signal', [[0.5, -0.22], [0.49, -0.04], [0.4, 0.14]], 16);
        pen.lathe('armour', [[0.42, 0.12], [0.3, 0.24], [0.22, 0.26]], 16);
        // Spout to the outside, handle over the top
        root(pen, [[0.4, -0.24, 0.1], [0.68, -0.12, 0.16], [0.76, 0.14, 0.18], [0.94, 0.34, 0.22]], 0.17, 0.09, 6, 'armour', 8);
        pen.at([0.95, 0.35, 0.22], [0.1, 0, -0.75], () => { hoop(pen, 'armourDark', 0.08, 0, 0.1, 0.05, 10); pen.lathe('frame', [[0.08, 0.04], [0, 0.03]], 8); });
        pen.hose('frame', [[-0.42, 0.12, 0], [-0.44, 0.5, 0], [0, 0.76, 0], [0.44, 0.5, 0], [0.42, 0.12, 0]], 0.065, 12, 6);
      });
    });
    pen.on(lid, mirror, () => { pen.lathe('armourDark', [[0.25, -0.03], [0.25, 0.03], [0.1, 0.1]], 12); pen.at([0, 0.16, 0], [0, 0, 0], () => pen.ball('signal', 0.085, 8)); });
    pen.on(foot, mirror, () => {
      pen.hull('armourDark', [{ y: 0.12, w: 1.24, d: 1.5, z: 0.1, c: 0.4 }, { y: 0.34, w: 1.08, d: 1.32, z: 0.1, c: 0.36 }], 0.05);
      // Four bells, blowing down and out
      for (const [x, z] of [[0.62, 0.62], [-0.62, 0.62], [0.62, -0.5], [-0.62, -0.5]]) pen.at([x, 0.32, z], [z > 0 ? -0.3 : 0.3, 0, x > 0 ? 0.4 : -0.4], () => {
        pen.lathe('armour', [[0.27, -0.3], [0.2, -0.1], [0.14, 0.04], [0.16, 0.2], [0.08, 0.27]], 12, false, 'start');
        pen.lathe('signal', [[0.25, -0.3], [0.3, -0.28], [0.27, -0.19], [0.22, -0.17]], 12, false, 'start');
        pen.lathe('frame', [[0.08, -0.05], [0.25, -0.3]].reverse() as [number, number][], 10, true);
      });
    });
  },
  move(node, { time, sinceFire: t }) {
    const boil = t < 1.2 ? 1 - t / 1.2 : 0, lid = node('Lid');
    lid.position.y = 0.26 + Math.max(0, Math.sin(time * 19)) * 0.03 + boil * 0.3;
    lid.rotation.z = Math.sin(time * 13) * 0.05 + boil * 0.5;
  },
});
