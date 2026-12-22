import { couplingZ } from '../common';
import { partLook } from '../define';

/** Height, radius and how far each turn of the funnel leans out. */
const TURNS = [[-0.58, 0.1, 0.02], [-0.38, 0.19, 0.08], [-0.14, 0.3, -0.06], [0.12, 0.43, 0.07], [0.4, 0.58, -0.06], [0.7, 0.76, 0.05]] as const;

/** A tornado on a stand: six steel hoops, each turning at its own pace. */
export default partLook({
  slot: 'core',
  draw(b, base) {
    const { pen } = b;
    pen.on(base, false, () => {
      couplingZ(pen);
      pen.sidePrism('armourDark', [[0.2, 0.2], [0.34, 0.2], [0.44, -0.5], [0.72, -0.72], [0.72, -0.84], [0.3, -0.84], [0.2, -0.3]], -0.13, 0.13, 0.03);
      pen.at([0, -0.78, 0.6], [0, 0, 0], () => pen.lathe('armour', [[0.26, -0.08], [0.26, 0.02], [0.14, 0.07]], 12));
    });
    TURNS.forEach(([y, r, off], i) => pen.on(b.node(`${base}Turn${i}`, base, [0, y, 0.6]), false, () => pen.at([off, 0, 0], [0, 0, off * 1.6], () => {
      const role = i % 2 ? 'signal' : 'armour';
      // A band that widens upwards, open at the top so that the next one can be seen in it
      pen.lathe(role, [[r * 0.6, -0.17], [r * 0.95, 0.07], [r, 0.12]], 16, false, 'end');
      pen.lathe('frame', [[r * 0.5, -0.12], [r * 0.95, 0.115]], 16, true);
      if (i > 2) for (const t of [0.4, 2.5, 4.6]) pen.at([0, 0.02, 0], [0, t + i, 0], () => pen.box(role, 0.26, 0.05, 0.05, [0.06, 0.03, r + 0.03], [0, 0.3, 0.12], 0.015));
    })));
    // Rubbish it has picked up
    pen.on(b.node(`${base}Debris`, base, [0, 0.3, 0.6]), false, () => {
      for (const [t, y, r, s] of [[0.4, 0.1, 0.72, 0.13], [2.6, 0.36, 0.84, 0.1], [4.5, -0.2, 0.6, 0.09]]) pen.at([Math.sin(t) * r, y, Math.cos(t) * r], [t, t * 2, 0.5], () => pen.box('armourDark', s, s * 1.4, s * 0.7, [0, 0, 0], [0, 0, 0], 0.02));
    });
  },
  move(node, { time, sinceFire: t }) {
    // Wound up by the ult, slowing down over three seconds
    const extra = t < 3 ? -((3 - t) ** 2) * 2.2 : 0;
    TURNS.forEach((_, i) => { node(`Turn${i}`).rotation.y = (time * 2.2 + extra) * (1.9 - i * 0.2) + i * 1.3; });
    node('Debris').rotation.y = time * 2.6 + extra;
  },
});
