import type { V2 } from '../../titan';
import { coupling, targets } from '../common';
import { partLook } from '../define';
import { drip, hoop, root } from './distiller.kit/growth';

/** A fat-mouthed mortar cocked at the sky, brim-full and running over. */
export default partLook({
  slot: 'arm',
  muzzle: [0, 1.55, 0.75],
  draw(b, base) {
    const { pen } = b, tube = b.node(`${base}Tube`, base, [0, 0.8, -0.08], [-0.85, 0, 0]), kick = b.node(`${base}Kick`, tube, [0, 0, 0]);
    pen.on(base, false, () => {
      coupling(pen);
      pen.hull('frame', [{ y: 0.28, w: 0.7, d: 0.7 }, { y: 0.42, w: 0.9, d: 0.6 }], 0.04);
      pen.both(() => pen.sidePrism('armourDark', [[-0.42, 0.34], [0.42, 0.34], [0.3, 0.92], [0.12, 1.08], [-0.24, 1.08], [-0.38, 0.92]], 0.5, 0.64, 0.03));
      targets(pen, 0.66, [0, 0.8, -0.05], 0.3);
      root(pen, [[-0.3, 0.3, 0.4], [-0.66, 0.6, 0.44], [-0.72, 1.0, 0.1], [-0.4, 1.3, -0.1]], 0.07, 0.02, 6);
    });
    // Lies along +z of its own node, so tipping it up is one rotation
    pen.on(kick, false, () => pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => {
      pen.lathe('armourDark', [[0.16, -0.62], [0.36, -0.54], [0.46, -0.34], [0.46, 0.4]], 16);
      pen.lathe('armour', [[0.46, 0.3], [0.5, 0.36], [0.54, 0.76], [0.7, 1.0], [0.72, 1.12], [0.62, 1.16]], 16, false, 'end');
      pen.lathe('frame', [[0.4, 0.5], [0.62, 1.16]], 16, true);
      pen.lathe('glow', [[0.56, 0.9], [0.54, 0.98], [0, 1.0]], 16);
      pen.lathe('signal', [[0.46, 0.0], [0.56, 0.04], [0.56, 0.24], [0.46, 0.28]], 16);
      hoop(pen, 'frame', 0.46, -0.22, 0.1, 0.04);
      for (const [x, z, r] of [[0.2, 0.1, 0.13], [-0.24, 0.18, 0.1], [0.02, -0.24, 0.16], [-0.2, -0.2, 0.08]]) pen.at([x, 1.0, z], [0, 0, 0], () => pen.ball('glow', r, 7));
      // Over the lower lip: three runs of acid
      for (const [x, l] of [[-0.24, 0.2], [0.05, 0.36], [0.28, 0.16]] as V2[]) pen.at([x, 1.12, Math.sqrt(0.5 - x * x)], [-Math.PI / 2 + 0.85, 0, 0], () => drip(pen, [0, 0.06, 0], 0.09, l + 0.12));
    }));
  },
  move(node, { sinceFire: t, level }) {
    node('Tube').rotation.x = level ? -0.3 : -0.85;
    node('Kick').position.z = t < 1 ? -0.34 * Math.exp(-t * 5) * Math.min(1, t * 40) : 0;
  },
});
