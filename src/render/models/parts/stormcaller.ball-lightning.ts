import { corona } from '../bosses/stormcaller/shapes';
import { couplingZ } from '../common';
import { partLook } from '../define';

const BALLS = 8;

/** A ring of eight balls about to be let go, like a bearing without its race. */
export default partLook({
  slot: 'core',
  draw(b, base) {
    const { pen } = b, ringNode = b.node(`${base}Ring`, base, [0, 0, 0.46]);
    pen.on(base, false, () => {
      couplingZ(pen);
      pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => {
        pen.lathe('armourDark', [[0.3, 0.26], [0.42, 0.32], [0.42, 0.42], [0.3, 0.52]], 14);
        pen.lathe('armour', [[0.22, 0.5], [0.27, 0.56], [0.2, 0.72], [0, 0.8]], 12);
      });
    });
    pen.on(ringNode, false, () => {
      corona(pen, 'armour', 0.36, 0.045, 24, 5);
      for (let i = 0; i < BALLS; i++) pen.at([0, 0, 0], [0, 0, (i / BALLS) * Math.PI * 2], () => {
        pen.box('frame', 0.07, 0.16, 0.09, [0, 0.41, 0], [0, 0, 0], 0.015);
      });
    });
    for (let i = 0; i < BALLS; i++) pen.on(b.node(`${base}Ball${i}`, ringNode, [0, 0, 0], [0, 0, (i / BALLS) * Math.PI * 2]), false, () => pen.at([0, 0.57, 0], [0, 0, 0], () => {
      pen.ball('signal', 0.15, 10);
      pen.lathe('frame', [[0.15, -0.03], [0.17, -0.015], [0.17, 0.015], [0.15, 0.03]], 10);
    }));
  },
  move(node, { time, sinceFire: t }) {
    // Out they go, and the next eight grow in their place
    const out = t < 0.25 ? 1 + (t / 0.25) * 1.2 : 1, size = t < 0.25 ? 1 : t < 0.9 ? 0.001 : Math.min(1, (t - 0.9) / 0.7);
    node('Ring').rotation.z = time * 0.8 + (t < 2 ? -((2 - t) ** 2) * 2.5 : 0);
    for (let i = 0; i < BALLS; i++) node(`Ball${i}`).scale.setScalar(Math.max(0.001, size * out * (1 + 0.05 * Math.sin(time * 9 + i * 2.4))));
  },
});
