import { coupling } from '../common';
import { partLook } from '../define';
import { hoop, ring, rivets } from './distiller.kit/growth';

/** The biggest hand wheel in the plant, on a nozzle as wide as a door. */
export default partLook({
  slot: 'arm',
  muzzle: [0, 0.62, 1.4],
  draw(b, base) {
    const { pen } = b, wheel = b.node(`${base}Wheel`, base, [0, 1.36, 0.02], [0.55, 0, 0]), needle = b.node(`${base}Needle`, base, [0.55, 1.12, -0.5], [0, 0.5, 0.9]);
    pen.on(base, false, () => {
      coupling(pen);
      // Valve body: a ball with a flange at each end
      pen.at([0, 0.62, 0], [0, 0, 0], () => {
        pen.ball('armour', 0.46, 14);
        pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => {
          pen.lathe('armourDark', [[0.34, 0.26], [0.5, 0.3], [0.5, 0.42], [0.32, 0.46]], 14);
          rivets(pen, 0.43, 0.42, 8, 0.04, 'armour');
          pen.lathe('armourDark', [[0.3, -0.62], [0.42, -0.56], [0.42, -0.4], [0.3, -0.36]], 14);
          // Fishtail nozzle, flat and wide
          pen.stretch([1.5, 1, 0.62], () => {
            pen.lathe('armour', [[0.26, 0.44], [0.3, 0.7], [0.5, 1.3], [0.46, 1.36]], 16, false, 'end');
            pen.lathe('frame', [[0.22, 0.7], [0.46, 1.36]], 16, true);
            pen.lathe('signal', [[0.43, 1.06], [0.5, 1.08], [0.55, 1.24], [0.48, 1.27]], 16, false, 'end');
          });
        });
      });
      pen.at([0, 1.02, 0.02], [0.55, 0, 0], () => { pen.lathe('frame', [[0.2, -0.1], [0.2, 0.06], [0.12, 0.1], [0.07, 0.4]], 10); hoop(pen, 'armour', 0.2, 0.02, 0.1, 0.05, 10); });
      pen.at([0.55, 1.12, -0.5], [0, 0.5, 0], () => pen.at([0, 0, -0.03], [Math.PI / 2, 0, 0], () => { pen.lathe('armourDark', [[0.22, -0.12], [0.27, -0.08], [0.27, 0.02], [0.23, 0.05]], 12); pen.lathe('armour', [[0.23, 0.045], [0.22, 0.062]], 12); }));
      pen.hose('frame', [[0.24, 0.6, -0.5], [0.5, 0.7, -0.62], [0.55, 0.92, -0.5]], 0.05, 6, 5);
    });
    pen.on(wheel, false, () => {
      ring(pen, 'signal', 0.6, 0.085);
      for (let i = 0; i < 5; i++) pen.at([0, 0, 0], [0, (i / 5) * Math.PI * 2, 0], () => pen.box('signal', 0.11, 0.07, 0.56, [0, 0, 0.32], [0, 0, 0], 0.02));
      pen.lathe('armour', [[0.17, -0.08], [0.17, 0.08], [0.08, 0.14]], 8);
    });
    pen.on(needle, false, () => pen.prism('frame', [[-0.03, -0.05], [0.03, -0.05], [0.01, 0.17], [-0.01, 0.17]], 0.04, 0.05, 0));
  },
  move(node, { time, sinceFire: t }) {
    const open = t < 1 ? Math.min(1, t * 5) : Math.max(0, 1 - (t - 1) / 1.2);
    node('Wheel').rotation.set(0.55, open * 7, 0, 'XYZ');
    node('Needle').rotation.z = 0.9 - open * 2.2 + Math.sin(time * 9) * 0.06;
  },
});
