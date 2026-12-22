import type { Pen, SurfaceRole, V2 } from '../../titan';
import { mirrorPoly, scalePoly } from '../../titan/pen';
import { couplingZ } from '../common';
import { partLook } from '../define';

const HEART: V2[] = mirrorPoly([[0, 0.26], [0.13, 0.42], [0.31, 0.44], [0.45, 0.3], [0.44, 0.08], [0.28, -0.18], [0, -0.48]]);

function heart(pen: Pen, face: SurfaceRole): void {
  pen.prism('armourDark', HEART, -0.12, 0.12, 0.04);
  pen.prism(face, scalePoly(HEART, 0.84), 0.06, 0.25, 0.09, { scale: [0.72, 0.72] });
  pen.lathe('frame', [[0.09, 0.3], [0.09, 0.56], [0.12, 0.58], [0.12, 0.66]], 8);
  pen.at([-0.2, 0.36, 0], [0, 0, 0.35], () => pen.lathe('armour', [[0.07, 0], [0.07, 0.2], [0.1, 0.22], [0.1, 0.28]], 8));
}

/** Two iron hearts on one pipe. They beat one after the other: everything happens twice. */
export default partLook({
  slot: 'core',
  draw(b, base) {
    const { pen } = b, first = b.node(`${base}First`, base, [0.27, 0.06, 0.62], [0, 0.12, -0.14]), second = b.node(`${base}Second`, base, [-0.27, -0.04, 0.4], [0, -0.12, 0.16]);
    pen.on(base, false, () => {
      couplingZ(pen);
      pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => pen.lathe('frame', [[0.26, 0.26], [0.2, 0.5]], 10));
      pen.hose('armour', [[0.34, 0.62, 0.56], [0.2, 0.86, 0.5], [-0.12, 0.84, 0.42], [-0.32, 0.56, 0.36]], 0.075, 10, 7);
      pen.hose('frame', [[0.3, -0.3, 0.5], [0.12, -0.62, 0.42], [-0.16, -0.62, 0.34], [-0.22, -0.4, 0.3]], 0.06, 10, 6);
    });
    pen.on(first, false, () => heart(pen, 'signal'));
    pen.on(second, false, () => heart(pen, 'signal'));
  },
  move(node, { time, sinceFire }) {
    const beat = (at: number) => { const t = (time * (sinceFire < 3 ? 2.2 : 1) + at) % 1.1; return 1 + 0.16 * Math.exp(-t * 9) * Math.min(1, t * 30); };
    node('First').scale.setScalar(beat(0));
    node('Second').scale.setScalar(beat(0.8) * 0.9);
  },
});
