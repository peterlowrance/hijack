import type { Pen, V2 } from '../../titan';
import { couplingZ } from '../common';
import { partLook } from '../define';
import { hoop } from './distiller.kit/growth';

/** Middle and size of the driving wheels, on the foot. */
const WHEELS: readonly [number, number][] = [[-0.42, 0.36], [0.36, 0.36]];

function wheel(pen: Pen): void {
  pen.acrossX([0, 0, 0], () => {
    pen.lathe('armour', [[0.3, -0.07], [0.36, -0.05], [0.36, 0.05], [0.3, 0.07], [0.24, 0.07]], 12);
    pen.lathe('frame', [[0.25, 0.03], [0, 0.04]], 8);
    pen.lathe('signal', [[0.09, 0.03], [0.09, 0.12], [0.05, 0.14]], 8);
    for (let i = 0; i < 3; i++) pen.box('armour', 0.05, 0.04, 0.5, [0, 0.055, 0], [0, (i * Math.PI) / 3, 0], 0.01);
  });
}

/** The front end of a steam engine: smokestack and headlamp on the shin, cowcatcher and driving wheels on the foot. */
export default partLook({
  slot: 'legs',
  draw(b, base, foot, mirror) {
    const { pen } = b, wheels = WHEELS.map(([z, y], i) => b.node(`${base}Wheel${i}`, foot, [mirror ? -0.66 : 0.66, y, z])), rod = b.node(`${base}Rod`, foot, [mirror ? -0.82 : 0.82, 0.36, -0.03]);
    pen.on(base, mirror, () => {
      couplingZ(pen, 0.32);
      pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => {
        pen.lathe('armourDark', [[0.4, 0.2], [0.46, 0.24], [0.46, 0.64]], 16);
        pen.lathe('armour', [[0.46, 0.58], [0.52, 0.6], [0.52, 0.72], [0.44, 0.76], [0.34, 0.8]], 16);
        pen.lathe('signal', [[0.44, 0.74], [0.43, 0.8], [0.3, 0.85], [0.22, 0.85]], 16);
        pen.lathe('frame', [[0.24, 0.8], [0.24, 0.9], [0.2, 0.92]], 12);
        pen.lathe('signal', [[0.19, 0.9], [0.12, 0.97], [0, 0.99]], 12);
        hoop(pen, 'armour', 0.46, 0.42, 0.08, 0.04);
      });
      // Smokestack with a spark catcher
      pen.at([0, 0.38, 0.54], [0, 0, 0], () => {
        pen.lathe('armourDark', [[0.19, 0], [0.15, 0.1], [0.15, 0.34], [0.32, 0.6], [0.32, 0.68], [0.2, 0.82]], 12, false, 'end');
        pen.lathe('frame', [[0.12, 0.7], [0.2, 0.82]], 10, true);
        hoop(pen, 'armour', 0.31, 0.64, 0.12, 0.04, 12);
      });
      pen.at([0, 0.42, 0.26], [0, 0, 0], () => { pen.lathe('armour', [[0.15, 0], [0.15, 0.12], [0.08, 0.2], [0.04, 0.28]], 10); });
    });
    pen.on(foot, mirror, () => {
      pen.hull('armourDark', [{ y: 0.14, w: 1.06, d: 1.5, z: -0.06, c: 0.12 }, { y: 0.42, w: 0.98, d: 1.4, z: -0.06, c: 0.12 }], 0.04);
      pen.box('signal', 1.14, 0.12, 0.12, [0, 0.42, 0.74], [0, 0, 0], 0.03);
      // Cowcatcher: bars fanning out of a point
      const bars: V2[] = [[-0.54, 0.86], [-0.36, 1.1], [-0.18, 1.32], [0, 1.46], [0.18, 1.32], [0.36, 1.1], [0.54, 0.86]];
      for (const [x, z] of bars) pen.along([x * 0.7, 0.5, 0.74], [x, 0.04, z], (l) => pen.hull('armour', [{ y: -l, w: 0.1, d: 0.1 }, { y: 0, w: 0.08, d: 0.08 }], 0.015));
      pen.both(() => pen.along([0, 0.06, 1.5], [0.6, 0.06, 0.82], (l) => pen.hull('armour', [{ y: -l, w: 0.1, d: 0.1 }, { y: 0, w: 0.1, d: 0.1 }], 0.015)));
      pen.at([-0.6, 0.28, 0], [0, 0, 0], () => pen.box('frame', 0.08, 0.14, 1.2, [0, 0, -0.04], [0, 0, 0], 0.02));
    });
    for (const w of wheels) pen.on(w, mirror, () => wheel(pen));
    pen.on(rod, mirror, () => { pen.box('signal', 0.05, 0.1, 0.94, [0, 0, 0], [0, 0, 0], 0.02); for (const z of [-0.39, 0.39]) pen.acrossX([0, 0, z], () => pen.lathe('frame', [[0.09, -0.03], [0.09, 0.04], [0.05, 0.06]], 8)); });
  },
  move(node, { time, sinceFire: t }) {
    const a = time * 1.5 + (t < 3 ? 14 * (1 - Math.exp(-t * 1.5)) : 14);
    WHEELS.forEach((_, i) => { node(`Wheel${i}`).rotation.x = a; });
    node('Rod').position.set(node('Rod').position.x, 0.36 - Math.sin(a) * 0.17, -0.03 + Math.cos(a) * 0.17);
  },
});
