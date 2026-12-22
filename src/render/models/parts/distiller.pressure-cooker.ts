import { couplingZ } from '../common';
import { partLook } from '../define';
import { hoop } from './distiller.kit/growth';

/** Granny's pressure cooker with the needle in the red and the weight rattling on its lid. */
export default partLook({
  slot: 'core',
  draw(b, base) {
    const { pen } = b, lid = b.node(`${base}Lid`, base, [0, 0.24, 0.6]), weight = b.node(`${base}Weight`, lid, [0, 0.4, 0]), needle = b.node(`${base}Needle`, base, [0, -0.2, 1.232]);
    pen.on(base, false, () => {
      couplingZ(pen);
      pen.at([0, 0, 0.6], [0, 0, 0], () => {
        pen.lathe('armour', [[0.44, -0.66], [0.52, -0.58], [0.54, 0.14], [0.6, 0.18], [0.6, 0.24]], 18);
        hoop(pen, 'frame', 0.53, -0.5, 0.1, 0.03, 18);
        pen.both(() => pen.hose('frame', [[0.5, 0.06, 0], [0.8, 0.08, 0], [0.84, -0.12, 0], [0.52, -0.16, 0]], 0.06, 8, 6));
      });
      // Dial
      pen.at([0, -0.2, 1.06], [Math.PI / 2, 0, 0], () => {
        pen.lathe('armourDark', [[0.36, -0.1], [0.42, -0.04], [0.42, 0.1], [0.36, 0.14]], 18);
        pen.lathe('armour', [[0.36, 0.13], [0.35, 0.155]], 18);
      });
      // The red end of the scale, in magenta while it can be torn off
      pen.at([0, -0.2, 1.222], [0, 0, 0], () => {
        const arc = (r: number, a: number, z: number): [number, number][] => Array.from({ length: 6 }, (_, i) => { const t = a + (i / 5) * z; return [Math.sin(t) * r, Math.cos(t) * r]; });
        pen.decal('signal', [...arc(0.33, 0.1, 1.9), ...arc(0.2, 0.1, 1.9).reverse()], 0);
        for (const t of [-2.2, -1.6, -1.0, -0.4]) pen.seam([[Math.sin(t) * 0.32, Math.cos(t) * 0.32], [Math.sin(t) * 0.23, Math.cos(t) * 0.23]], 0.035, 0.002);
      });
    });
    pen.on(lid, false, () => {
      pen.lathe('signal', [[0.62, 0.02], [0.66, 0.07], [0.6, 0.16], [0.4, 0.3], [0.16, 0.36], [0, 0.37]], 18);
      for (let i = 0; i < 6; i++) pen.at([0, 0, 0], [0, (i / 6) * Math.PI * 2 + 0.52, 0], () => { pen.box('armourDark', 0.13, 0.34, 0.12, [0, 0, 0.66], [0, 0, 0], 0.025); pen.at([0, 0.18, 0.62], [0, 0, 0], () => pen.lathe('armour', [[0.07, 0], [0.07, 0.07], [0.03, 0.1]], 7)); });
    });
    pen.on(needle, false, () => pen.prism('frame', [[-0.05, -0.08], [0.05, -0.08], [0.012, 0.29], [-0.012, 0.29]], 0, 0.03, 0));
    pen.on(weight, false, () => { pen.lathe('frame', [[0.07, -0.08], [0.07, 0.1]], 8); pen.lathe('armour', [[0.14, 0.06], [0.2, 0.1], [0.2, 0.26], [0.1, 0.32], [0.06, 0.42]], 12); });
  },
  move(node, { time, sinceFire: t }) {
    // Whistles for 0.7 s after a strike, then lets go
    const whistle = t < 0.7 ? 1 : t < 1.5 ? 0.3 : 0, pop = t > 0.7 && t < 1.5 ? Math.sin(((t - 0.7) / 0.8) * Math.PI) : 0;
    node('Lid').position.y = 0.24 + pop * 0.5 + Math.abs(Math.sin(time * 31)) * 0.03 * whistle;
    node('Lid').rotation.z = pop * 0.3;
    node('Weight').rotation.z = Math.sin(time * (whistle ? 40 : 6)) * (0.1 + whistle * 0.2);
    node('Needle').rotation.z = (t > 0.7 && t < 4 ? 1.8 : -0.9) + Math.sin(time * 17) * 0.05;
  },
});
