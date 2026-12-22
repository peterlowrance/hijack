import { rect } from '../../titan/pen';
import { couplingZ } from '../common';
import { partLook } from '../define';
import { drip, ring } from './distiller.kit/growth';

/** A sluice gate that does not quite shut. */
export default partLook({
  slot: 'core',
  draw(b, base) {
    const { pen } = b, gate = b.node(`${base}Gate`, base, [0, 0.1, 0.5]), wheel = b.node(`${base}Wheel`, base, [0, 1.02, 0.5]);
    pen.on(base, false, () => {
      couplingZ(pen);
      pen.at([0, 0, 0.42], [0, 0, 0], () => {
        pen.decal('frame', rect(1.0, 1.1), -0.12);
        pen.both(() => pen.box('armour', 0.18, 1.62, 0.32, [0.55, 0.06, 0.05], [0, 0, 0], 0.03));
        pen.box('armour', 1.4, 0.2, 0.38, [0, 0.86, 0.05], [0, 0, 0], 0.04);
        pen.box('armourDark', 1.4, 0.16, 0.44, [0, -0.72, 0.08], [0, 0, 0], 0.04);
        pen.both(() => { for (const y of [-0.4, 0, 0.4]) pen.at([0.55, y, 0.21], [0, 0, 0], () => pen.bolt(0, 0, 0.05)); });
      });
      // What gets out under it
      pen.sidePrism('glow', [[0.36, -0.36], [0.56, -0.4], [0.74, -0.56], [0.8, -0.86], [0.68, -0.86], [0.6, -0.64], [0.36, -0.6]], -0.42, 0.42, 0.03);
      for (const [x, l] of [[-0.32, 0.3], [-0.08, 0.5], [0.14, 0.26], [0.33, 0.42]]) drip(pen, [x, -0.82, 0.74], 0.1, l);
    });
    pen.on(gate, false, () => {
      pen.prism('signal', rect(0.92, 1.0, 0.04), -0.03, 0.08, 0.03);
      for (const y of [-0.32, 0, 0.32]) pen.box('armourDark', 0.88, 0.09, 0.1, [0, y, 0.1], [0, 0, 0], 0.02);
      pen.box('frame', 0.13, 1.1, 0.1, [0, 0.72, 0.02], [0, 0, 0], 0.02); // the screw that lifts it
    });
    pen.on(wheel, false, () => {
      ring(pen, 'signal', 0.3, 0.055, 14, 5);
      for (let i = 0; i < 3; i++) pen.at([0, 0, 0], [0, (i / 3) * Math.PI, 0], () => pen.box('signal', 0.06, 0.05, 0.56, [0, 0, 0], [0, 0, 0], 0.01));
    });
  },
  move(node, { time, sinceFire: t }) {
    const open = t < 4 ? Math.min(1, t * 4) * (t < 2.5 ? 1 : 1 - (t - 2.5) / 1.5) : 0;
    node('Gate').position.y = 0.1 + open * 0.5 + Math.sin(time * 23) * 0.006;
    node('Wheel').rotation.y = open * 9 + time * 0.1;
  },
});
