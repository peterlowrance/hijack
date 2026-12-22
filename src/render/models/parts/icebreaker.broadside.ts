import { coupling, targets } from '../common';
import { partLook } from '../define';

const GUNS = [-2, -1, 0, 1, 2];

/** One gun deck sawn out of a warship: five black muzzles in a row, their lids open. */
export default partLook({
  slot: 'arm',
  muzzle: [0, 0.68, 1.1],
  draw(b, base) {
    const { pen } = b, guns = b.node(`${base}Guns`, base, [0, 0.66, 0]);
    pen.on(base, false, () => {
      coupling(pen);
      // Curved ship's side with a pale strake above and below the ports
      pen.hull('frame', [{ y: 0.32, w: 1.5, d: 0.72, z: -0.1 }, { y: 0.66, w: 1.64, d: 0.92, z: -0.04 }, { y: 1.04, w: 1.5, d: 0.74, z: -0.12 }], 0.05);
      for (const [y, z] of [[0.4, 0.31], [1.0, 0.27]]) pen.box('armour', 1.58, 0.09, 0.12, [0, y, z], [0, 0, 0], 0.025);
      pen.hull('armour', [{ y: 1.02, w: 1.6, d: 0.84, z: -0.12 }, { y: 1.12, w: 1.52, d: 0.76, z: -0.12 }], 0.03);
      for (const i of GUNS) pen.at([i * 0.29, 0.86, 0.42], [-1.05, 0, 0], () => {
        pen.prism('signal', [[-0.12, 0], [0.12, 0], [0.12, 0.26], [-0.12, 0.26]], -0.02, 0.035, 0.012); // lid
      });
      pen.at([0, 0.7, -0.5], [0, Math.PI, 0], () => pen.vent(1.0, 0.36, 3, 'armour'));
      targets(pen, 0.78, [0, 0.68, -0.08], 0.26);
    });
    pen.on(guns, false, () => {
      for (const i of GUNS) pen.at([i * 0.27, 0, 0.2], [Math.PI / 2, 0, -i * 0.15], () => {
        pen.lathe('armourDark', [[0.135, 0], [0.13, 0.3], [0.1, 0.36], [0.095, 0.62], [0.14, 0.7], [0.14, 0.78], [0.115, 0.8]], 12, false, 'end');
        for (const [y, r] of [[0.34, 0.12], [0.75, 0.138]]) pen.lathe('armour', [[r, y - 0.05], [r + 0.022, y - 0.03], [r + 0.022, y + 0.03], [r, y + 0.05]], 12, false, 'end');
        pen.lathe('frame', [[0.075, 0.6], [0.115, 0.805]], 12, true);
      });
    });
  },
  move(node, { sinceFire: t }) {
    node('Guns').position.z = t < 0.7 ? -0.3 * Math.exp(-t * 7) * Math.min(1, t * 40) : 0;
  },
});
