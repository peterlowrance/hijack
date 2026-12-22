import { insulator, rod } from '../bosses/stormcaller/shapes';
import { coupling, targets } from '../common';
import { partLook } from '../define';

const RODS = 5;
/** Close together: all five balls have to fit inside the metre around the seat that counts as a hit. */
const stand = (i: number): { y: number; z: number } => ({ y: 0.46 + i * 0.04, z: -0.45 + i * 0.22 });

/** Five lightning rods marching away in a line, each taller than the last. They go off one after the other. */
export default partLook({
  slot: 'arm',
  muzzle: [0, 1.3, 0.7],
  // Side on, a fist at each end of the stairs: end on, the first rod hides the rest.
  hold: { turn: [-0.55, 1.45, 0], scale: 3.5, at: [0, -1.4, 0] },
  draw(b, base) {
    const { pen } = b;
    pen.on(base, false, () => {
      coupling(pen);
      pen.box('armourDark', 0.4, 0.12, 1.06, [0, 0.32, -0.01], [0, 0, 0], 0.03);
      targets(pen, 0.27, [0, 0.42, -0.16], 0.26);
    });
    for (let i = 0; i < RODS; i++) pen.on(b.node(`${base}Rod${i}`, base, [0, stand(i).y, stand(i).z]), false, () => {
      const h = 0.32 + i * 0.09, low = 0.32 - stand(i).y;
      // Its own step of the stairs, on a rail that pulls out of the step behind
      pen.box('armourDark', 0.5, 0.02 - low, 0.22, [0, low / 2 + 0.01, 0], [0, 0, 0], 0.015);
      if (i) pen.box('frame', 0.3, 0.09, 0.24, [0, -0.06, -0.21], [0, 0, 0], 0.01);
      pen.both(() => pen.at([0.25, low / 2 + 0.01, 0], [0, Math.PI / 2, 0], () => pen.decal('frame', [[-0.07, -0.05], [0.03, -0.05], [0.07, 0.05], [-0.03, 0.05]], 0.01)));
      insulator(pen, 0, 0.18, 0.15, 0.12, 2, 'frame', 10);
      pen.cyl('armour', 0.05, 0.14, h, 8, 0.01);
      pen.at([0, h, 0], [0, 0, 0], () => pen.ball('signal', 0.125, 10));
      // Each point taller than the last
      rod(pen, 'armour', 0.042, h + 0.08, h + 0.32 + i * 0.13, 0.038);
    });
  },
  move(node, { time, sinceFire: t, level }) {
    for (let i = 0; i < RODS; i++) {
      const u = t - i * 0.1, hop = u > 0 && u < 0.7 ? Math.exp(-u * 7) * Math.sin(Math.min(1, u * 16) * Math.PI * 0.5) : 0;
      // In the window the stairs pull out forwards and the rods are cut short, or only the first stem would show
      node(`Rod${i}`).scale.y = level ? 0.7 : 1;
      node(`Rod${i}`).position.z = stand(i).z + (level ? 0.2 + i * 0.17 : 0);
      node(`Rod${i}`).position.y = stand(i).y + hop * 0.42 + Math.max(0, Math.sin(time * 2.4 - i * 0.7)) * 0.025;
    }
  },
});
