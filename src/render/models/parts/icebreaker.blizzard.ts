import { coupling, icicles } from '../common';
import { partLook } from '../define';

/** A snow blower the size of a van: a fan in a flared horn, ice hanging off its lip. */
export default partLook({
  slot: 'arm',
  muzzle: [0, 0.8, 1.2],
  /** Nose down, so you look over the horn instead of into the side of it. */
  hold: { turn: [-2.6, 0, 0], scale: 4.2 },
  draw(b, base) {
    const { pen } = b, fan = b.node(`${base}Fan`, base, [0, 0.8, 0.42]);
    pen.on(base, false, () => {
      coupling(pen);
      pen.hull('armourDark', [{ y: 0.28, w: 0.5, d: 0.6, z: -0.05 }, { y: 0.5, w: 0.7, d: 0.8, z: -0.05 }], 0.04);
      pen.at([0, 0.8, 0], [Math.PI / 2, 0, 0], () => {
        pen.lathe('armourDark', [[0.3, -0.66], [0.42, -0.6], [0.5, -0.3], [0.5, 0.36]], 18);
        pen.lathe('armour', [[0.5, 0.34], [0.55, 0.5], [0.78, 0.96], [0.8, 1.06], [0.72, 1.1]], 18, false, 'end');
        pen.lathe('frame', [[0.44, 0.3], [0.48, 0.55], [0.72, 1.1]], 18, true);
        // The ring that glows, and two hoops
        pen.lathe('signal', [[0.5, 0.0], [0.58, 0.03], [0.58, 0.24], [0.5, 0.27]], 18);
        for (const y of [-0.32, -0.12]) pen.lathe('frame', [[0.5, y - 0.05], [0.55, y - 0.03], [0.55, y + 0.03], [0.5, y + 0.05]], 18);
      });
      // Two bottles of cold on top, piped into the drum
      pen.both(() => {
        pen.at([0.2, 1.42, -0.2], [Math.PI / 2, 0, 0], () => pen.lathe('armour', [[0, -0.46], [0.13, -0.4], [0.17, -0.28], [0.17, 0.26], [0.1, 0.38], [0.07, 0.46]], 12));
        pen.hose('frame', [[0.2, 1.42, 0.24], [0.24, 1.5, 0.42], [0.26, 1.3, 0.4]], 0.045, 6, 5);
      });
      pen.box('frame', 0.7, 0.08, 0.12, [0, 1.36, -0.34], [0, 0, 0], 0.02);
      icicles(pen, [-0.42, 0.18, 1.02], [0.42, 0.18, 1.02], 5, 0.46);
    });
    pen.on(fan, false, () => {
      pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => pen.lathe('armour', [[0.15, -0.1], [0.15, 0.08], [0, 0.24]], 10));
      for (let i = 0; i < 6; i++) pen.at([0, 0, 0], [0, 0, (i * Math.PI) / 3], () => pen.at([0, 0.29, 0], [0, 0.7, 0], () => pen.prism('armour', [[-0.05, -0.18], [0.05, -0.18], [0.13, 0.17], [-0.13, 0.17]], -0.015, 0.015, 0.005)));
    });
  },
  move(node, { time, sinceFire: t }) {
    const blow = Math.max(0, Math.min(1, t * 6) * (t < 1.6 ? 1 : 1 - (t - 1.6) / 2));
    node('Fan').rotation.z = time * 1.2 + (t < 4 ? blow * 0.6 + Math.min(t, 3) * 22 : 0);
  },
});
