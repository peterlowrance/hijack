import type { V2 } from '../../titan';
import { coupling } from '../common';
import { partLook } from '../define';

/** Seen from above, nozzle forward: x across, y ahead. */
const PADDLE: V2[] = [[0.12, 0.62], [0.42, 0.3], [0.62, -0.14], [0.6, -0.5], [0.36, -0.78], [-0.36, -0.78], [-0.6, -0.5], [-0.62, -0.14], [-0.42, 0.3], [-0.12, 0.62]];
const FOLDS = 4, OPEN = 0.8;

/** A blacksmith's bellows big enough to blow soldiers over, with a horn on the end. */
export default partLook({
  slot: 'arm',
  muzzle: [0, 0.62, 1.5],
  // Side on, one fist round the horn: from behind it is only a board.
  hold: { turn: [-0.2, -1.3, 0], scale: 3, at: [0, -1.5, 0] },
  draw(b, base) {
    const { pen } = b, hinge = [0, 0.56, 0.6] as [number, number, number];
    pen.on(base, false, () => {
      coupling(pen);
      pen.at([0, 0.42, 0], [Math.PI / 2, 0, 0], () => pen.prism('armourDark', PADDLE.map(([x, y]) => [x, y]), -0.08, 0.06, 0.03));
      // Horn
      pen.at([0, 0.6, 0.5], [Math.PI / 2, 0, 0], () => {
        pen.lathe('frame', [[0.24, -0.02], [0.24, 0.12], [0.15, 0.2]], 12);
        pen.lathe('armour', [[0.14, 0.14], [0.13, 0.46], [0.2, 0.7], [0.42, 0.92], [0.46, 1.0]], 16, false, 'end');
        pen.lathe('frame', [[0.09, 0.4], [0.17, 0.72], [0.38, 0.93], [0.455, 1.0]], 16, true);
        pen.lathe('frame', [[0.13, 0.4], [0.21, 0.44], [0.21, 0.54], [0.15, 0.58]], 14);
      });
    });
    // Leather between the boards: every fold turns by its own share of the opening
    for (let i = 0; i < FOLDS; i++) pen.on(b.node(`${base}Fold${i}`, base, hinge), false, () => pen.at([0, 0, -0.6], [Math.PI / 2, 0, 0], () => {
      for (const [k, z, role] of [[0.95, 0, 'frame'], [0.78, -0.06, 'armourDark']] as const) pen.prism(role, PADDLE.map(([x, y]) => [x * k, y * k - 0.02]), z - 0.03, z + 0.03, 0.02);
    }));
    pen.on(b.node(`${base}Top`, base, hinge), false, () => pen.at([0, 0, -0.6], [Math.PI / 2, 0, 0], () => {
      pen.prism('signal', PADDLE, -0.12, 0.02, 0.04);
      pen.at([0, 0, -0.12], [Math.PI, 0, 0], () => {
        pen.prism('armour', PADDLE.map(([x, y]) => [x * 0.62, -y * 0.62]), 0, 0.05, 0.02);
        // Curl of wind cut into it, and the handle that drives it
        pen.seam([[-0.24, 0.0], [0.12, 0.0], [0.2, -0.08], [0.12, -0.16], [0.02, -0.12]], 0.05, 0.06);
        pen.seam([[-0.24, 0.12], [0.02, 0.12]], 0.05, 0.06);
      });
      pen.box('armourDark', 0.16, 0.42, 0.1, [0, -0.92, -0.06], [0, 0, 0], 0.03);
    }));
  },
  move(node, { time, sinceFire: t }) {
    // Shut in a tenth of a second, then a long breath in
    const shut = t < 0.1 ? t / 0.1 : t < 0.35 ? 1 : Math.max(0, 1 - (t - 0.35) / 1.2), open = OPEN * (1 - shut * 0.82) + Math.sin(time * 1.5) * 0.03;
    for (let i = 0; i < FOLDS; i++) node(`Fold${i}`).rotation.x = open * ((i + 0.75) / (FOLDS + 0.5));
    node('Top').rotation.x = open;
  },
});
