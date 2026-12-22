import type { Pen } from '../../titan';
import { coupling } from '../common';
import { partLook } from '../define';
import { hoop } from './distiller.kit/growth';

/** Lying on its side, so it rolls. The hot band and the hot ends are what you see coming. */
function keg(pen: Pen): void {
  pen.acrossX([0, 0, 0], () => {
    pen.lathe('armour', [[0.24, -0.42], [0.31, -0.24], [0.34, 0], [0.31, 0.24], [0.24, 0.42]], 14);
    pen.lathe('signal', [[0.335, -0.12], [0.375, -0.09], [0.375, 0.09], [0.335, 0.12]], 14);
    for (const y of [-0.28, 0.28]) hoop(pen, 'frame', 0.29, y, 0.08, 0.05, 14);
    for (const s of [1, -1]) pen.at([0, s * 0.42, 0], s > 0 ? [0, 0, 0] : [Math.PI, 0, 0], () => { pen.lathe('signal', [[0.18, -0.01], [0.18, 0.03], [0.1, 0.06]], 10); });
  });
}

/** A ramp, a boot to kick with, and three boilers waiting their turn. */
export default partLook({
  slot: 'arm',
  muzzle: [0, 1.1, 1.2],
  draw(b, base) {
    const { pen } = b, next = b.node(`${base}Next`, base, [0, 0.86, 0.32]), queue = b.node(`${base}Queue`, base, [0, 0.86, -0.36]), boot = b.node(`${base}Boot`, base, [0, 1.9, -0.86]);
    pen.on(base, false, () => {
      coupling(pen);
      pen.hull('armourDark', [{ y: 0.28, w: 0.6, d: 0.9 }, { y: 0.46, w: 0.96, d: 1.4, z: -0.1 }], 0.04);
      // A ski jump on two rails
      pen.both(() => {
        pen.sidePrism('armourDark', [[-0.95, 0.4], [0.5, 0.4], [0.92, 0.56], [1.24, 0.94], [1.3, 1.3], [1.12, 1.26], [1.04, 0.98], [0.82, 0.74], [0.5, 0.62], [-0.9, 0.62]], 0.44, 0.56, 0.03);
        pen.sidePrism('armour', [[1.2, 0.94], [1.36, 1.44], [1.22, 1.44], [1.06, 1.0]], 0.4, 0.6, 0.02);
      });
      for (const [z, y, r] of [[-0.6, 0.48, 0], [-0.2, 0.48, 0], [0.2, 0.48, 0], [0.62, 0.56, -0.35], [0.98, 0.84, -0.9]]) pen.box('frame', 0.92, 0.07, 0.16, [0, y, z], [r, 0, 0], 0.02);
      pen.acrossX([0, 1.9, -0.86], () => pen.cyl('frame', 0.09, -0.62, 0.62, 10));
      pen.both(() => pen.box('frame', 0.09, 1.5, 0.13, [0.56, 1.18, -0.86], [0, 0, 0], 0.02));
    });
    pen.on(next, false, () => keg(pen));
    pen.on(queue, false, () => { keg(pen); pen.at([0, 0.58, 0.34], [0.5, 0, 0], () => keg(pen)); });
    // It really does kick them: a steel-capped boot on a swinging arm
    pen.on(boot, false, () => {
      pen.box('frame', 0.18, 0.62, 0.18, [0, -0.28, 0], [0, 0, 0], 0.03);
      pen.sidePrism('armour', [[-0.24, -0.4], [0.16, -0.4], [0.2, -0.68], [0.5, -0.78], [0.6, -0.92], [0.6, -1.04], [-0.24, -1.04]], -0.21, 0.21, 0.05);
      pen.sidePrism('frame', [[-0.28, -1.02], [0.64, -1.02], [0.64, -1.12], [-0.28, -1.12]], -0.24, 0.24, 0.02);
    });
  },
  move(node, { sinceFire: t }) {
    // Kick, the boiler goes, the next one rolls down
    const swing = t < 0.12 ? (t / 0.12) * -1.1 : t < 0.7 ? -1.1 * (1 - (t - 0.12) / 0.58) : 0;
    node('Boot').rotation.x = 0.75 + swing;
    const next = node('Next'), u = Math.min(1, t / 0.16), back = Math.min(1, Math.max(0, (t - 0.7) / 0.5));
    if (t < 0.7) { next.position.set(0, 0.86 + u * u * 0.7, 0.32 + u * 1.5); next.scale.setScalar(t < 0.16 ? 1 : 0); }
    else { next.position.set(0, 0.86, -0.3 + back * 0.62); next.scale.setScalar(1); next.rotation.x = -(1 - back) * 1.8; }
    node('Queue').position.y = 0.86 + (t > 0.7 && t < 1.4 ? 0.4 * (1 - (t - 0.7) / 0.7) : 0);
  },
});
