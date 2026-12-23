import { runBand, runSides } from '../industrial';
import { plating } from '../shapes';
import type { Pen } from '../pen';
import type { Look } from '../types';
import { BLACK, walls } from './deck';

// The giant steps that slide out of the terraces.

/** An arrow that points up, its foot at y 0. */
const up = (pen: Pen, x: number, y: number, s: number, z: number): void =>
  pen.shape([[x - s, y], [x - s, y + s * 0.62], [x, y + s * 1.5], [x + s, y + s * 0.62], [x + s, y], [x, y + s * 0.88]], z);

/** The front of a step, facing +z: one look for all of them, so that together they read as one staircase. Every arrow says "jump up here". */
function riser(pen: Pen, l: number, h: number): void {
  const n = Math.max(1, Math.round(l / 5.2)), step = l / n, low = 0.4, high = h - 0.42;
  pen.ink('main', BLACK);
  pen.quad([-l / 2, 0, 0], [l / 2, 0, 0], [l / 2, low, 0], [-l / 2, low, 0]);
  for (let i = 0; i < n; i++) {
    const x = -l / 2 + step * i, gold = i % 2 === 0, mid = x + step / 2, s = (high - low) * 0.42, y = low + (high - low) * 0.5 - s * 0.75;
    // Steps face away from the sun: this much paint is what still prints as gold there.
    pen.ink(gold ? 'accent' : 'main', gold ? 0.42 : -0.3);
    pen.quad([x, low, 0], [x + step, low, 0], [x + step, high, 0], [x, high, 0]);
    pen.ink('main', -0.5);
    for (const o of [-1.5, 1.5]) up(pen, mid + o * s, y, s * 0.7, 0.02);
    up(pen, mid, y - s * 0.12, s * 1.16, 0.025);
    pen.ink('lamp');
    up(pen, mid, y, s, 0.04);
  }
  pen.ink('main', -0.4);
  pen.one(() => { for (let i = 0; i <= n; i++) pen.box(0.2, high - low, 0.1, Math.max(-l / 2 + 0.1, Math.min(l / 2 - 0.1, -l / 2 + step * i)), low, 0.04, { skip: 'zyY' }); });
  // The edge to catch: pale, lit from below, all the way along
  pen.ink('main', 0.3);
  pen.box(l, h - high, 0.16, 0, high, 0.03, { skip: 'z', bevel: 0.05 });
  pen.ink('lamp');
  pen.box(l - 0.4, 0.13, 0.06, 0, high - 0.14, 0.06, { skip: 'zxX' });
}

/** What is left to climb behind a step: the front of the deck it came out of, a little less than its own height. */
const ABOVE = 2.96;
/** One step, which slides out towards -x. */
export const drawer: Look = (pen, { w, h, d, rnd }) => {
  pen.ink('main');
  pen.tiled([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2], 3, () => pen.atlas.cell(`deck${Math.floor(rnd() * 3)}`), rnd);
  // Seams where the plates of it meet, and the drop marked at the front
  pen.ink('main', -0.4);
  const n = Math.max(1, Math.round(d / 7));
  pen.one(() => { for (let i = 1; i < n; i++) { const z = -d / 2 + (d * i) / n; pen.quad([-w / 2 + 0.7, h + 0.014, z + 0.07], [w / 2, h + 0.014, z + 0.07], [w / 2, h + 0.014, z - 0.07], [-w / 2 + 0.7, h + 0.014, z - 0.07]); } });
  const m = Math.max(1, Math.round(d / 2.6)), hazard = pen.atlas.cell('hazard');
  pen.ink('accent');
  pen.at(-w / 2, h + 0.018, 0, () => pen.one(() => { for (let i = 0; i < m; i++) { const a = -d / 2 + (d * i) / m, b = a + d / m; pen.quad([a, 0, -0.06], [b, 0, -0.06], [b, 0, -0.62], [a, 0, -0.62], hazard); } }), -Math.PI / 2);
  // Broad arrows on the floor, the way up
  for (let i = 0; i < n; i++) {
    const z = -d / 2 + (d * (i + 0.5)) / n;
    pen.ink(i % 2 ? 'main' : 'accent', i % 2 ? -0.32 : 0.05);
    pen.at(-1.4, h + 0.02, z, () => pen.one(() => { for (const x of [-1.7, 0, 1.7]) pen.shape([[x - 1, 1.5], [x - 0.1, 1.5], [x + 1.1, 0], [x - 0.1, -1.5], [x - 1, -1.5], [x + 0.2, 0]]); }), 0, -Math.PI / 2);
  }
  pen.at(-w / 2, 0, 0, () => riser(pen, d, h), -Math.PI / 2);
  pen.at(w / 2 - 0.06, h, 0, () => riser(pen, d, ABOVE), -Math.PI / 2);
  for (const s of [1, -1]) pen.at(0, 0, (s * d) / 2, () => { pen.ink('main'); plating(pen, w, h, [h], walls(rnd), rnd, 4, 2); }, s > 0 ? 0 : Math.PI);
  pen.ink('main', -0.34);
  pen.quad([-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2]);
  // The rails it runs on
  pen.ink('main', -0.42);
  for (let i = 0; i <= n; i += 2) pen.box(w + 3, 0.5, 0.6, 1.5, -0.5, -d / 2 + 1 + ((d - 2) * i) / n);
};

/** Where the band to run on is on a sign as tall as a house: in reach of whoever jumps from its foot. */
const BAND = { low: 0.7, high: 4.4 };
/** Such a sign, along z. Over the band there is nothing but arrows, as big as they come: up. */
export const sail: Look = (pen, { w, h, d, rnd }) => {
  const rows = 3, step = (h - 0.5 - BAND.high) / rows;
  runSides(pen, w, d, (l, side) => {
    pen.ink('main', -0.3);
    pen.quad([-l / 2, 0, 0], [l / 2, 0, 0], [l / 2, BAND.low, 0], [-l / 2, BAND.low, 0]);
    runBand(pen, l, BAND, rnd);
    for (let i = 0; i < rows; i++) {
      const y = BAND.high + step * i, gold = (i + (side > 0 ? 0 : 1)) % 2 === 0;
      pen.ink(gold ? 'accent' : 'main', gold ? 0.3 : -0.34);
      pen.quad([-l / 2, y, 0], [l / 2, y, 0], [l / 2, y + step, 0], [-l / 2, y + step, 0]);
      pen.ink('main', -0.5);
      up(pen, 0, y + 0.25, 3.3, 0.03);
      pen.ink('lamp');
      up(pen, 0, y + 0.55, 2.9, 0.06);
      pen.box(l - 0.6, 0.14, 0.06, 0, y - 0.07, 0.04, { skip: 'zxX' });
    }
    pen.ink('main', BLACK);
    for (const k of [-1, 1]) pen.box(0.5, h, 0.16, k * (l / 2 - 0.25), 0, 0.06, { skip: 'zyY' });
  });
  pen.ink('main', BLACK);
  for (const k of [0, Math.PI]) pen.at(0, 0, 0, () => pen.quad([-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, h, d / 2], [-w / 2, h, d / 2]), k);
  pen.ink('main', 0.2);
  pen.box(w + 0.3, 0.5, d + 0.2, 0, h - 0.5, 0, { bevel: 0.1 });
  pen.ink('lamp');
  for (const k of [-1, 1]) pen.box(0.7, 0.7, 0.7, 0, h, k * (d / 2 - 0.5), { bevel: 0.15, skip: 'y' });
  // It stands on legs in the clouds
  pen.ink('main', -0.4);
  for (const k of [-1, 0, 1]) pen.box(0.7, 30, 0.9, 0, -30, k * (d / 2 - 1), { skip: 'yY' });
};
