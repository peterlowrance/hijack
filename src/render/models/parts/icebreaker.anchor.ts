import { chain, coupling, targets } from '../common';
import { partLook } from '../define';

/** A real ship's anchor on a windlass, chain and all. It swings round once when it is used. */
export default partLook({
  slot: 'arm',
  muzzle: [0, 0.66, 1.6],
  draw(b, base) {
    const { pen } = b, swing = b.node(`${base}Swing`, base, [0, 0.66, 0], [-0.75, 0, 0]), links = b.node(`${base}Links`, swing, [0, 0, 0.4]), anchor = b.node(`${base}Anchor`, swing, [0, 0, 0.62], [0, 0, 0.3]);
    pen.on(base, false, () => {
      coupling(pen);
      pen.hull('armourDark', [{ y: 0.28, w: 0.62, d: 0.9, z: -0.1 }, { y: 0.44, w: 0.5, d: 0.7, z: -0.1 }], 0.04);
      targets(pen, 0.42, [0, 0.66, -0.12], 0.42);
    });
    pen.on(swing, false, () => {
      // Windlass: chain wound on a drum between the two discs
      pen.acrossX([0, 0, -0.12], () => {
        pen.cyl('frame', 0.24, -0.42, 0.42, 12);
        for (const [y, r] of [[-0.24, 0.35], [-0.08, 0.38], [0.08, 0.37], [0.24, 0.34]]) pen.lathe('frame', [[r - 0.06, y - 0.08], [r, y - 0.03], [r, y + 0.03], [r - 0.06, y + 0.08]], 9);
      });
      pen.sidePrism('signal', [[0.12, -0.24], [0.56, -0.2], [0.72, 0.02], [0.56, 0.24], [0.12, 0.28]], -0.16, 0.16, 0.05);
    });
    // One unit of chain, stretched to where the anchor is
    pen.on(links, false, () => chain(pen, [[0, 0, 0], [0, 0.02, 0.5], [0, 0, 1]], 0.2));
    pen.on(anchor, false, () => {
      pen.at([0, 0, 0.12], [0, Math.PI / 2, 0], () => pen.frame('armour', [[0.19, 0], [0.13, 0.13], [0, 0.19], [-0.13, 0.13], [-0.19, 0], [-0.13, -0.13], [0, -0.19], [0.13, -0.13]], [[0.1, 0], [0.07, 0.07], [0, 0.1], [-0.07, 0.07], [-0.1, 0], [-0.07, -0.07], [0, -0.1], [0.07, -0.07]], -0.05, 0.05, 0.015));
      pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => pen.hull('armour', [{ y: 0.24, w: 0.15, d: 0.15, c: 0.04 }, { y: 1.62, w: 0.24, d: 0.2, c: 0.05 }], 0.02));
      pen.box('armourDark', 0.1, 0.86, 0.1, [0, 0, 0.42], [0, 0, 0], 0.03); // stock, across the arms
      for (const y of [-0.43, 0.43]) pen.at([0, y, 0.42], [0, 0, 0], () => pen.ball('armourDark', 0.085, 8));
      // Arms and flukes: the outline everybody knows
      pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => {
        const arms: [number, number][] = [[0, 1.86], [0.34, 1.74], [0.66, 1.46], [0.86, 1.02], [0.66, 1.14], [0.44, 1.36], [0.16, 1.5], [0, 1.52]];
        pen.prism('armour', [...arms, ...arms.slice(1, -1).reverse().map(([x, y]) => [-x, y] as [number, number])], -0.1, 0.1, 0.035);
        pen.both(() => pen.prism('armour', [[0.98, 0.72], [1.06, 1.12], [0.8, 1.26], [0.5, 1.14], [0.7, 1.0]], -0.2, 0.2, 0.06, { scale: [0.86, 0.86] }));
      });
    });
  },
  move(node, { sinceFire: t, reach, level }) {
    const u = Math.min(1, t / 0.75), out = t < 0.75 ? Math.sin(Math.min(1, u * 5) * 1.5708) * (u > 0.85 ? (1 - u) / 0.15 : 1) : 0;
    const far = out * Math.max(0, reach - 2);
    // It stands cocked over the shoulder and comes down level to swing.
    node('Swing').rotation.set((level ? -0.1 : -0.75) * (1 - out), t < 0.75 ? 1 - u * Math.PI * 2 : 0, 0, 'YXZ');
    node('Anchor').position.z = 0.62 + far;
    node('Links').scale.set(1, 1, 0.3 + far);
  },
});
