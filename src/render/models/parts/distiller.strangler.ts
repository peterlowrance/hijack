import type { V3 } from '../../titan';
import { coupling } from '../common';
import { partLook } from '../define';
import { hoop, root, sprig } from './distiller.kit/growth';

/** Where each root finger leaves the pot, and its turn about the pot's middle. */
const FINGERS: readonly [number, number][] = [[0.62, 1.1], [-0.62, 1.1], [1.75, 0.95], [-1.75, 0.95], [3.14, 1.0]];

/** Something grew in this pot and it wants a hug: five roots closing round a seed that glows. */
export default partLook({
  slot: 'arm',
  muzzle: [0, 0.7, 1.4],
  draw(b, base) {
    const { pen } = b, hand = b.node(`${base}Hand`, base, [0, 0.72, 0.06]);
    pen.on(base, false, () => {
      coupling(pen);
      pen.at([0, 0.72, 0], [Math.PI / 2, 0, 0], () => {
        // A cracked copper pot on its side
        pen.lathe('armour', [[0.26, -0.72], [0.42, -0.66], [0.52, -0.3], [0.56, 0.12]], 14);
        pen.lathe('armourDark', [[0.54, 0.02], [0.64, 0.06], [0.64, 0.2], [0.54, 0.24]], 14);
        pen.lathe('frame', [[0.52, 0.2], [0.2, 0.36]], 12);
        hoop(pen, 'frame', 0.49, -0.42, 0.1, 0.05, 14);
      });
      root(pen, [[0.3, 0.5, -0.5], [0.62, 0.9, -0.3], [0.5, 1.2, 0.1], [0.2, 1.3, 0.2]], 0.09, 0.03, 6);
      root(pen, [[-0.3, 0.9, -0.62], [-0.6, 0.5, -0.4], [-0.56, 0.2, 0.0], [-0.3, 0.05, 0.4]], 0.09, 0.03, 6);
      sprig(pen, [0.34, 1.2, -0.2], [-0.4, 0, -0.5], 0.55);
      sprig(pen, [-0.4, 1.08, -0.4], [-0.6, 0, 0.7], 0.5, 1);
    });
    pen.on(hand, false, () => {
      // The seed
      pen.at([0, 0, 0.24], [Math.PI / 2, 0, 0], () => pen.lathe('signal', [[0.24, 0], [0.38, 0.16], [0.4, 0.34], [0.28, 0.58], [0.1, 0.74], [0, 0.78]], 10));
    });
    FINGERS.forEach(([turn, k], i) => {
      const s = Math.sin(turn), c = Math.cos(turn), f = b.node(`${base}F${i}`, hand, [s * 0.36, c * 0.36, 0.14], [0, 0, -turn]);
      pen.on(f, false, () => {
        const line: V3[] = [[0, 0, -0.1], [0, 0.34, 0.24], [0.06, 0.52, 0.7], [-0.03, 0.34, 1.16], [0, 0.0, 1.36], [0.02, -0.2, 1.28]];
        root(pen, line.map(([x, y, z]): V3 => [x, y, z * k]), 0.17, 0.02, 9);
        for (const z of [0.5, 0.86]) pen.at([0, 0.52, z * k], [-0.3 + z, 0, 0], () => pen.lathe('armour', [[0.055, 0], [0, 0.2]], 4));
      });
    });
  },
  move(node, { time, sinceFire: t }) {
    // Snaps open, lunges, and closes on whatever it caught
    const strike = t < 1.6 ? Math.sin(Math.min(1, t / 0.18) * 1.57) * (t < 0.5 ? 1 : 1 - (t - 0.5) / 1.1) : 0, shut = t < 1.4 && t > 0.3 ? 1 : 0;
    node('Hand').position.z = 0.06 + strike * 0.5;
    FINGERS.forEach((_, i) => { node(`F${i}`).rotation.x = -0.12 + Math.sin(time * 1.7 + i * 1.3) * 0.09 - strike * 0.55 + shut * 0.5; });
  },
});
