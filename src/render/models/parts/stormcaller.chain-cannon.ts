import { corona, insulator } from '../bosses/stormcaller/shapes';
import { coupling, targets } from '../common';
import { partLook } from '../define';

/** A coil gun: fat windings, porcelain fins, and links of chain thrown forward out of its muzzle. */
export default partLook({
  slot: 'arm',
  muzzle: [0, 0.72, 1.62],
  hold: { turn: [-1.05, 0, 0] },
  draw(b, base) {
    const { pen } = b, gun = b.node(`${base}Gun`, base, [0, 0.72, 0]);
    pen.on(base, false, () => {
      coupling(pen);
      pen.both(() => pen.sidePrism('armourDark', [[-0.42, 0.28], [0.36, 0.28], [0.3, 0.66], [0.1, 0.92], [-0.26, 0.92], [-0.5, 0.6]], 0.26, 0.38, 0.03));
      targets(pen, 0.4, [0, 0.7, -0.08], 0.33);
    });
    pen.on(gun, false, () => {
      pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => {
        pen.lathe('armourDark', [[0.18, -0.62], [0.28, -0.54], [0.28, 0.1], [0.2, 0.2]], 14);
        // Windings: the big thing that glows
        pen.lathe('signal', [[0.2, 0.18], [0.37, 0.22], [0.37, 0.4], [0.2, 0.44]], 16);
        pen.lathe('signal', [[0.18, 0.5], [0.31, 0.54], [0.31, 0.7], [0.18, 0.74]], 16);
        pen.cyl('frame', 0.17, 0.1, 0.84, 12);
        insulator(pen, 0.8, 1.3, 0.25, 0.17, 4);
        pen.lathe('armour', [[0.1, 1.28], [0.12, 1.34], [0.22, 1.42], [0.2, 1.52], [0.1, 1.54]], 12);
      });
      // Three links, each caught in the last
      for (const [z, r, roll] of [[1.62, 0.2, 0], [1.88, 0.17, Math.PI / 2], [2.1, 0.13, 0]]) pen.at([0, 0, z], [0, 0, roll], () => pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => corona(pen, 'armour', r, 0.045, 14, 5)));
      pen.hose('frame', [[0, 0.24, -0.5], [0, 0.46, -0.2], [0, 0.44, 0.2], [0, 0.3, 0.34]], 0.05, 8, 5);
    });
  },
  move(node, { time, sinceFire: t }) {
    const kick = t < 0.8 ? Math.exp(-t * 6) * Math.min(1, t * 40) : 0;
    node('Gun').position.z = -0.26 * kick;
    node('Gun').rotation.z = Math.sin(time * 1.7) * 0.03 + kick * 0.5;
  },
});
