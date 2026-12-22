import type { V2 } from '../../titan';
import { couplingZ } from '../common';
import { partLook } from '../define';
import { drip } from './distiller.kit/growth';

/** Lightning-shaped split in the leather, as [z, y] on the side of the boot. */
const SPLIT: V2[] = [[-0.56, 0.84], [-0.1, 0.66], [-0.22, 0.52], [0.3, 0.42], [0.18, 0.3], [0.6, 0.18], [0.02, 0.18], [0.08, 0.3], [-0.42, 0.42], [-0.28, 0.58], [-0.56, 0.66]];

/** A foundry worker's boots, coming apart from the heat, under a ladle that never stops pouring. */
export default partLook({
  slot: 'legs',
  draw(b, base, foot, mirror) {
    const { pen } = b, ladle = b.node(`${base}Ladle`, base, [0, 0.02, 0.56], [0.42, 0, 0]);
    pen.on(base, mirror, () => {
      couplingZ(pen, 0.32);
      pen.both(() => { pen.box('frame', 0.1, 0.3, 0.6, [0.5, 0.02, 0.34], [0, 0, 0], 0.03); pen.acrossX([0.52, 0.02, 0.56], () => pen.lathe('armour', [[0.13, -0.04], [0.13, 0.07], [0.06, 0.1]], 10)); });
    });
    pen.on(ladle, mirror, () => {
      pen.lathe('armourDark', [[0.2, -0.5], [0.34, -0.42], [0.46, 0.24], [0.5, 0.26], [0.5, 0.38], [0.45, 0.42]], 14, false, 'end');
      pen.lathe('armour', [[0.43, -0.06], [0.47, -0.04], [0.48, 0.06], [0.44, 0.08]], 14);
      pen.lathe('signal', [[0.42, 0.24], [0.42, 0.36], [0, 0.37]], 14);
      // Over the lip and down the front
      pen.sidePrism('signal', [[0.3, 0.4], [0.52, 0.4], [0.62, 0.22], [0.58, -0.3], [0.5, -0.42], [0.46, -0.2], [0.44, 0.24]], -0.14, 0.14, 0.05);
      drip(pen, [0.22, 0.34, 0.46], 0.08, 0.42, 'signal');
      drip(pen, [-0.24, 0.34, 0.44], 0.07, 0.3, 'signal');
    });
    pen.on(foot, mirror, () => {
      // Sole with a tread, upper, steel toe
      pen.sidePrism('frame', [[-0.72, 0], [-0.28, 0], [-0.24, 0.08], [0.0, 0.08], [0.04, 0], [1.06, 0], [1.18, 0.16], [-0.76, 0.16]], -0.52, 0.52, 0.03);
      pen.sidePrism('armourDark', [[-0.68, 0.14], [1.08, 0.14], [1.12, 0.36], [0.88, 0.58], [0.4, 0.66], [0.28, 0.92], [-0.62, 0.92]], -0.47, 0.47, 0.09);
      pen.sidePrism('armour', [[0.62, 0.14], [1.14, 0.14], [1.2, 0.38], [0.94, 0.62], [0.64, 0.66]], -0.5, 0.5, 0.1);
      pen.sidePrism('armour', [[-0.68, 0.84], [0.34, 0.84], [0.32, 1.0], [-0.66, 1.0]], -0.52, 0.52, 0.04);
      pen.both(() => {
        pen.sidePrism('signal', SPLIT, 0.44, 0.5, 0.01);
        pen.sidePrism('signal', [[-0.74, 0.13], [1.12, 0.13], [1.14, 0.2], [-0.74, 0.2]], 0.48, 0.545, 0.01);
      });
      pen.box('signal', 0.96, 0.08, 0.06, [0, 0.17, 1.17], [0, 0, 0], 0.02);
    });
  },
  move(node, { time, sinceFire: t }) {
    node('Ladle').rotation.x = 0.42 + Math.sin(time * 1.3) * 0.05 + (t < 1 ? Math.sin(t * Math.PI) * 0.5 : 0);
  },
});
