import type { V3 } from '../../titan';
import { couplingZ } from '../common';
import { partLook } from '../define';
import { hoop } from './distiller.kit/growth';

const R = 0.54, AT: V3 = [0, -0.16, 0.6], BUBBLES = 3;

/** A round flask on the boil, blowing its top: what the ground does after your ult. */
export default partLook({
  slot: 'core',
  draw(b, base) {
    const { pen } = b;
    pen.on(base, false, () => {
      couplingZ(pen);
      pen.at(AT, [0, 0, 0], () => {
        // Three quarters full
        const cut = 0.32, rows = 7;
        pen.lathe('signal', Array.from({ length: rows + 1 }, (_, i): [number, number] => { const a = -Math.PI / 2 + (i / rows) * (Math.PI / 2 + Math.asin(cut / R)); return [Math.max(0, Math.cos(a) * R), Math.sin(a) * R]; }), 16);
        // Neck and lip. The glass between them is only its outline, or it would hide the bubbles
        pen.lathe('armour', [[0.23, 0.48], [0.2, 0.56], [0.2, 0.66], [0.3, 0.71], [0.3, 0.79], [0.24, 0.81]], 12);
        hoop(pen, 'frame', 0.2, 0.6, 0.08, 0.04, 12);
        for (const t of [-1.45, 1.45]) pen.hose('armour', [[Math.sin(t) * 0.47, 0.3, Math.cos(t) * 0.47], [Math.sin(t) * 0.38, 0.42, Math.cos(t) * 0.38], [Math.sin(t) * 0.22, 0.52, Math.cos(t) * 0.22]], 0.03, 4, 5);
        // Copper claws from behind
        for (const t of [-2.0, 2.0, 0]) pen.at([0, 0, 0], [0, 0, t], () => pen.hose('armour', [[0, -0.36, -0.52], [0, -0.62, -0.2], [0, -0.63, 0.12], [0, -0.52, 0.32]], 0.065, 7, 6));
      });
    });
    for (let k = 0; k < BUBBLES; k++) pen.on(b.node(`${base}Rise${k}`, base, [0, 0.14, 0.6]), false, () => {
      for (const [i, x, r] of [[0, -0.2, 0.1], [1, 0.16, 0.13], [2, 0.0, 0.08]]) pen.at([x + (k - 1) * 0.07, i * 0.09, 0.14 - i * 0.1], [0, 0, 0], () => pen.ball('signal', r, 8));
    });
    // The geyser out of the top
    pen.on(b.node(`${base}Jet`, base, [0, 0.62, 0.6]), false, () => {
      for (const [x, y, z, r] of [[0, 0.06, 0, 0.17], [-0.17, 0.24, 0.05, 0.15], [0.16, 0.24, -0.04, 0.16], [0, 0.36, 0.03, 0.12], [-0.27, 0.42, 0, 0.08], [0.24, 0.46, 0.04, 0.07]]) pen.at([x, y, z], [0, 0, 0], () => pen.ball('signal', r, 9));
    });
  },
  move(node, { time, sinceFire: t }) {
    const hot = t < 3 ? 2.4 : 1;
    for (let k = 0; k < BUBBLES; k++) {
      const up = (time * 0.6 * hot + k / BUBBLES) % 1, n = node(`Rise${k}`);
      n.position.y = 0.08 + up * 0.36;
      n.scale.set(1 - up * 0.65, 1 - up * 0.4, 1 - up * 0.65);
    }
    const blow = t < 2.4 ? Math.abs(Math.sin(t * 7)) * (1 - t / 2.4) : 0;
    node('Jet').scale.set(1 + blow * 0.3, 0.85 + Math.sin(time * 5) * 0.1 + blow * 1.3, 1 + blow * 0.3);
  },
});
