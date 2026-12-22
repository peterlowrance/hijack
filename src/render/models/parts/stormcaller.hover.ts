import { insulator, zigzagHem } from '../bosses/stormcaller/shapes';
import { couplingZ } from '../common';
import { partLook } from '../define';

/** A hovercraft's skirt round the foot, hemmed with lightning, and the fan that fills it. */
export default partLook({
  slot: 'legs',
  hold: { turn: [0.6, Math.PI, 0] },
  draw(b, base, foot, mirror) {
    const { pen } = b, fan = b.node(`${base}Fan`, base, [0, 0.16, 0.5], [0.5, 0, 0]);
    pen.on(base, mirror, () => {
      couplingZ(pen, 0.32);
      // Fan drum, blowing down
      pen.at([0, 0.16, 0.5], [0.5, 0, 0], () => {
        pen.lathe('armourDark', [[0.34, -0.3], [0.4, -0.2], [0.4, 0.12], [0.36, 0.16]], 16, false, 'end');
        pen.lathe('signal', [[0.39, -0.16], [0.46, -0.12], [0.46, 0.04], [0.39, 0.08]], 16);
        pen.lathe('armour', [[0.35, 0.14], [0.44, 0.17], [0.44, 0.24], [0.34, 0.26]], 16, false, 'end');
        pen.lathe('frame', [[0.24, -0.04], [0.34, 0.255]], 16, true);
      });
      pen.both(() => pen.hose('frame', [[0.3, 0.0, 0.44], [0.44, -0.16, 0.36], [0.36, -0.4, 0.24]], 0.06, 6, 6));
    });
    pen.on(fan, mirror, () => {
      pen.lathe('armour', [[0.09, 0.02], [0.09, 0.18], [0, 0.26]], 8);
      for (let i = 0; i < 5; i++) pen.at([0, 0.14, 0], [0, (i / 5) * Math.PI * 2, 0], () => pen.box('armour', 0.13, 0.02, 0.27, [0, 0, 0.19], [0, 0, 0.55], 0.005));
    });
    pen.on(foot, mirror, () => pen.at([0, 0, 0.08], [0, 0, 0], () => {
      pen.lathe('armourDark', [[0.84, 0.16], [0.8, 0.26], [0.52, 0.44], [0.36, 0.48]], 18, false, 'start');
      pen.lathe('armour', [[0.83, 0.1], [0.89, 0.12], [0.89, 0.19], [0.81, 0.22]], 18, false, 'start');
      zigzagHem(pen, 'signal', 0.84, 0.13, 9, 0.24, 0.1);
      for (const t of [0.52, 2.62, 3.66, 5.76]) pen.at([Math.sin(t) * 0.62, 0.36, Math.cos(t) * 0.62], [0, 0, 0], () => insulator(pen, 0, 0.22, 0.12, 0.08, 2, 'frame', 8));
    }));
  },
  move(node, { time, sinceFire: t }) {
    node('Fan').rotation.set(0.5, time * 5 + (t < 3 ? Math.min(t, 2) * 16 : 0), 0);
  },
});
