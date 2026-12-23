import { bandOf, runBand, runSides } from '../industrial';
import { plating } from '../shapes';
import type { Look, V2 } from '../types';

/**
 * What you run on in the shipyard: a length of hull plate waiting for its ship. Riveted strakes above
 * and below the band, frames up its back that stand out over the top, and one end raked like a bow.
 * `oneWay`: its arrows all point to where it was built towards.
 */
const plate = (oneWay: boolean): Look => (pen, { w, h, d, rnd, occupied }) => {
  const band = bandOf(h), bow = rnd() < 0.5 ? 1 : -1, frames = Math.max(2, Math.round(d / 3.2)), rivets = pen.atlas.cell('rivets');
  const at = (i: number, l: number) => -l / 2 + 0.5 + ((l - 1) * i) / frames;
  runSides(pen, w, d, (l, side) => {
    // Boot-top below, bare strakes above, each lapped over the one under it
    plating(pen, l, band.low, [band.low], () => `low${Math.floor(rnd() * 2)}`, rnd, 6, 2);
    const over = h - band.high, rows = over > 1.7 ? 2 : 1;
    pen.at(0, band.high, 0, () => plating(pen, l, over, Array(rows).fill(over / rows), () => `plate${Math.floor(rnd() * 6)}`, rnd, 5, 3));
    runBand(pen, l, band, rnd, 'main', oneWay ? side : 0);
    pen.ink('main');
    const n = Math.round(l / 2.4);
    for (const y of [band.low - 0.5, band.high + 0.08, h - 0.5]) pen.one(() => { for (let i = 0; i < n; i++) pen.quad([-l / 2 + (l * i) / n, y, 0.045], [-l / 2 + (l * (i + 1)) / n, y, 0.045], [-l / 2 + (l * (i + 1)) / n, y + 0.42, 0.045], [-l / 2 + (l * i) / n, y + 0.42, 0.045], rivets); });
    pen.ink('main', -0.34);
    for (let i = 0; i <= frames; i++) for (const [y, tall] of [[0, band.low], [band.high, over]]) pen.box(0.3, tall, 0.13, at(i, l), y, 0.06, { skip: 'zyY' });
  });
  pen.at(0, 0, 0, () => {
    pen.ink('main', -0.22);
    for (const s of [-1, 1]) pen.box(0.12, h, w + 0.12, s * (d / 2), 0, 0, { skip: 'y' });
    if (occupied(0, h + 0.8, 0)) { pen.ink('main', 0.3); pen.box(d, 0.06, w, 0, h - 0.02, 0, { skip: 'y' }); return; }
    // The sheer: a bulwark that climbs to the bow and leans out over it
    const e = d / 2, sheer = (x: number) => 0.14 + 1.05 * Math.pow(Math.max(0, x / e + 0.5) / 1.5, 1.8), top: V2[] = [];
    for (let i = 0; i <= 6; i++) { const x = -e + ((d + 0.7) * i) / 6; top.push([x * bow, h + sheer(Math.min(x, e))]); }
    pen.ink('main', -0.12);
    pen.slab([[e * bow, h - 0.1], [-e * bow, h - 0.1], ...top], -w / 2 + 0.05, w / 2 - 0.05, true);
    // Snow along it, and the bare frames nobody has plated yet
    pen.ink('main', 0.36);
    for (let i = 0; i + 1 < top.length; i++) pen.bar([top[i][0], top[i][1], 0], [top[i + 1][0], top[i + 1][1], 0], 0.12, w + 0.04);
    pen.ink('main', -0.34);
    for (let i = 0; i <= frames; i++) {
      const x = at(i, d), y = h + sheer(x * bow), tall = 0.75 + 0.3 * sheer(x * bow);
      for (const s of [-1, 1]) pen.bar([x, h - 0.2, s * 0.3], [x + bow * 0.16, y + tall, s * 0.42], 0.24, 0.2, true);
      pen.bar([x + bow * 0.1, y + tall * 0.55, -0.36], [x + bow * 0.1, y + tall * 0.55, 0.36], 0.16);
    }
  }, Math.PI / 2);
};
export const wallrun = plate(false), runway = plate(true);
