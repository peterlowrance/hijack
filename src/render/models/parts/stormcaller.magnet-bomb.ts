import type { V2 } from '../../titan';
import { boltShape } from '../bosses/stormcaller/shapes';
import { coupling } from '../common';
import { partLook } from '../define';

/** The left half of a horseshoe, bow at the bottom: outer edge up, inner edge back down. */
const ring = (r: number, from: number, to: number, n: number): V2[] => Array.from({ length: n + 1 }, (_, i) => { const t = from + ((to - from) * i) / n; return [Math.cos(t) * r, Math.sin(t) * r]; });
const HORSESHOE: V2[] = [...ring(0.62, -Math.PI, 0, 12), [0.62, 0.36], [0.27, 0.36], ...ring(0.27, 0, -Math.PI, 8), [-0.27, 0.36], [-0.62, 0.36]];

/** A horseshoe magnet the size of a car on a catapult arm. It throws the whole thing. */
export default partLook({
  slot: 'arm',
  muzzle: [0, 1.1, 0.7],
  hold: { turn: [-0.7, 0, 0] },
  draw(b, base) {
    const { pen } = b, magnet = b.node(`${base}Magnet`, base, [0, 1.12, 0.12], [-0.12, 0, 0]);
    pen.on(base, false, () => {
      coupling(pen);
      pen.hull('armourDark', [{ y: 0.28, w: 0.62, d: 0.7 }, { y: 0.44, w: 0.5, d: 0.56 }], 0.04);
      // Two jaws and a ram that lets go
      pen.both(() => pen.prism('frame', [[0.2, 0.36], [0.44, 0.36], [0.76, 0.72], [0.8, 1.06], [0.68, 1.06], [0.6, 0.8]], -0.1, 0.32, 0.03));
      pen.at([0, 0.52, -0.3], [-0.5, 0, 0], () => { pen.cyl('armour', 0.13, -0.1, 0.34, 10); pen.cyl('frame', 0.07, 0.3, 0.56, 8, 0.01); });
    });
    pen.on(magnet, false, () => {
      pen.prism('signal', HORSESHOE, -0.17, 0.17, 0.05);
      pen.both(() => pen.at([0.445, 0.36, 0], [0, 0, 0], () => {
        pen.prism('armour', [[-0.18, 0], [0.18, 0], [0.18, 0.3], [-0.18, 0.3]], -0.175, 0.175, 0.03);
        pen.seam([[-0.17, 0.02], [0.17, 0.02]], 0.03, 0.185);
      }));
      // It is a bomb as well: a charge in the bow, marked with the bolt
      pen.at([0, -0.08, 0], [Math.PI / 2, 0, 0], () => pen.lathe('armourDark', [[0.2, -0.26], [0.25, -0.2], [0.25, 0.2], [0.2, 0.26]], 14));
      for (const turn of [0, Math.PI]) pen.at([0, -0.08, 0], [0, turn, 0], () => pen.prism('glow', boltShape(0.16), 0.25, 0.29, 0.008));
    });
  },
  move(node, { time, sinceFire: t, level }) {
    // Gone for a second and a half, then the next one is pushed up into the jaws
    const back = Math.max(0, Math.min(1, (t - 1.5) / 0.5)), m = node('Magnet');
    const out = t < 0.12 ? t / 0.12 : 0;
    m.position.set(0, 1.12 - (t < 1.5 ? 0 : (1 - back) * 0.5), 0.12 + out * 1.6);
    m.scale.setScalar(t < 0.12 ? 1 : t < 1.5 ? 0.001 : 0.4 + back * 0.6);
    if (level) { m.position.y -= 0.3; m.position.z += 0.35; }
    m.rotation.x = level ? 1.2 : -0.12;
    m.rotation.z = Math.sin(time * 2.1) * 0.04;
  },
});
