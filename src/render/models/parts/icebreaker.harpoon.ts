import { coupling, targets } from '../common';
import { partLook } from '../define';

/** A whaler's gun: one long barbed spear, and the winch that hauls the catch in. */
export default partLook({
  slot: 'arm',
  muzzle: [0, 0.74, 1.1],
  draw(b, base) {
    const { pen } = b, spear = b.node(`${base}Spear`, base, [0, 0.74, 0.9]), winch = b.node(`${base}Winch`, base, [0, 0.62, -0.42]);
    pen.on(base, false, () => {
      coupling(pen);
      pen.both(() => pen.sidePrism('armourDark', [[-0.62, 0.3], [0.42, 0.3], [0.62, 0.62], [0.5, 0.92], [-0.2, 0.96], [-0.72, 0.72]], 0.2, 0.32, 0.03));
      // Barrel with a recoil sleeve
      pen.at([0, 0.74, 0], [Math.PI / 2, 0, 0], () => {
        pen.lathe('armour', [[0.2, -0.16], [0.26, -0.08], [0.26, 0.42], [0.19, 0.5]], 14);
        pen.lathe('armourDark', [[0.17, 0.48], [0.17, 1.0]], 14);
        pen.lathe('signal', [[0.17, 0.96], [0.25, 1.0], [0.25, 1.2]], 14, false, 'end');
        pen.lathe('frame', [[0.1, 1.0], [0.235, 1.205]], 14, true);
      });
      pen.sidePrism('armour', [[0.0, 0.98], [0.42, 0.98], [0.3, 1.16], [0.06, 1.16]], -0.05, 0.05, 0.02); // sight
      targets(pen, 0.36, [0, 0.62, -0.42], 0.33);
      pen.hose('frame', [[0.0, 0.92, -0.5], [0.0, 1.02, -0.1], [0.0, 0.95, 0.3], [0.0, 0.9, 0.95]], 0.035, 8, 5);
    });
    pen.on(winch, false, () => pen.acrossX([0, 0, 0], () => {
      for (const y of [-0.16, -0.06, 0.04, 0.14]) pen.lathe('frame', [[0.27, y - 0.05], [0.31, y], [0.27, y + 0.05]], 12);
    }));
    pen.on(spear, false, () => {
      pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => {
        pen.cyl('armour', 0.07, -0.5, 1.0, 8, 0.01);
        pen.lathe('armourDark', [[0.1, 0.66], [0.13, 0.7], [0.13, 0.82], [0.1, 0.86]], 10);
        pen.lathe('armour', [[0.2, 0.92], [0.13, 1.14], [0, 1.72]], 4);
      });
      // Three barbs, raked back so nothing gets off it
      for (let i = 0; i < 3; i++) pen.at([0, 0, 0], [0, 0, (i * Math.PI * 2) / 3], () => pen.sidePrism('armour', [[1.42, 0.05], [1.1, 0.16], [0.62, 0.52], [0.78, 0.26], [0.86, 0.05]], -0.045, 0.045, 0.02));
    });
  },
  move(node, { sinceFire: t, reach }) {
    // Out at 70 m/s, held while it reels, then back into the barrel.
    const out = t < 0.25 ? t / 0.25 : Math.max(0, 1 - Math.max(0, t - 0.7) / 0.9), spear = node('Spear');
    spear.position.z = 0.9 + out * reach;
    node('Winch').rotation.x = t < 1.7 ? (t < 0.25 ? -t * 40 : -10 + t * 14) : 0;
  },
});
