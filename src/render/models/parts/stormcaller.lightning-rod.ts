import { boltShape, corona, insulator, rod } from '../bosses/stormcaller/shapes';
import { couplingZ } from '../common';
import { partLook } from '../define';

/** The bolt off every fuse box door, caught in a hoop with a lightning rod standing over it. */
export default partLook({
  slot: 'core',
  hold: { turn: [0.5, Math.PI, 0] },
  draw(b, base) {
    const { pen } = b, bolt = b.node(`${base}Bolt`, base, [0, 0, 0.5]);
    pen.on(base, false, () => {
      couplingZ(pen);
      pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => pen.lathe('armourDark', [[0.26, 0.24], [0.36, 0.28], [0.36, 0.36], [0.26, 0.4]], 16));
      pen.at([0, 0, 0.42], [0, 0, 0], () => corona(pen, 'armour', 0.6, 0.055, 24, 6));
      for (const t of [0.6, 2.54, 3.74, 5.68]) pen.along([Math.cos(t) * 0.3, Math.sin(t) * 0.3, 0.34], [Math.cos(t) * 0.6, Math.sin(t) * 0.6, 0.42], (l) => pen.cyl('frame', 0.05, -l, 0, 6, 0.01));
      pen.at([0, 0.6, 0.36], [0, 0, 0], () => { insulator(pen, 0, 0.3, 0.17, 0.13, 2, 'frame', 10); rod(pen, 'armour', 0.055, 0.28, 1.06, 0.085); });
    });
    pen.on(bolt, false, () => pen.prism('signal', boltShape(0.78, 0.8), -0.07, 0.12, 0.045));
  },
  move(node, { time, sinceFire: t }) {
    const m = node('Bolt'), jolt = t < 1 ? Math.exp(-t * 5) : 0;
    // It never moves smoothly: it jumps, like the real thing.
    const beat = Math.floor(time * 11);
    m.rotation.z = Math.sin(beat * 2.7) * (0.02 + jolt * 0.2);
    m.scale.setScalar(1 + jolt * 0.35 + (beat % 7 === 0 ? 0.05 : 0));
  },
});
