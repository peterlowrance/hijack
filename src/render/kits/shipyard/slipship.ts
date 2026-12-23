import { plating, sides } from '../shapes';
import type { Pen } from '../pen';
import type { Look, V2 } from '../types';

// The ship on the slipway, only half built: plated at the bow, bare frames at the stern, a steel deck with arrows up it.

type Rnd = () => number;
const EACH = 2.8, DEEP = 0.6;
/** Metres of open frames at the stern, row by row from the keel up. */
const OPEN = [5, 9.5, 14, 11, 17];

/** Frames, stringers and the dark behind them, from x0 to x1 and y0 to y1. */
function bones(pen: Pen, x0: number, x1: number, y0: number, y1: number): void {
  pen.ink('main', -0.5);
  pen.quad([x0, y0, -DEEP], [x1, y0, -DEEP], [x1, y1, -DEEP], [x0, y1, -DEEP]);
  const n = Math.max(1, Math.round((x1 - x0) / 1.7));
  for (let i = 0; i <= n; i++) { pen.ink('main', i % 2 ? 0.02 : 0.16); pen.box(0.34, y1 - y0, DEEP, x0 + 0.17 + ((x1 - x0 - 0.34) * i) / n, y0, -DEEP / 2, { skip: 'zyY' }); }
  pen.ink('main', 0.3);
  pen.box(x1 - x0, 0.26, DEEP * 0.6, (x0 + x1) / 2, y0, -DEEP * 0.3 + 0.03, { skip: 'zxX' });
}

/** One flank facing +z, with the stern at the end that `stern` says. */
function flank(pen: Pen, l: number, h: number, stern: 1 | -1, rnd: Rnd): void {
  const rows = Math.round(h / EACH), tall = h / rows;
  for (let r = 0; r < rows; r++) {
    const open = OPEN[r % OPEN.length], w = l - open, y = r * tall;
    pen.at((-stern * open) / 2, y, 0, () => {
      plating(pen, w, tall, [tall], () => (r ? `plate${Math.floor(rnd() * 6)}` : `low${Math.floor(rnd() * 2)}`), rnd, 7, 3);
      // The last plates are new: bright, and not painted yet.
      const x = (stern * w) / 2, wide = 3 + rnd() * 2;
      pen.ink('main', r % 2 ? 0.06 : -0.02);
      pen.box(wide, tall - 0.12, 0.08, x - (stern * wide) / 2, 0.06, 0.03, { skip: 'z' });
    });
    bones(pen, stern > 0 ? l / 2 - open : -l / 2, stern > 0 ? l / 2 : -l / 2 + open, y, y + tall);
  }
  pen.ink('main', -0.3);
  pen.box(l - OPEN[4], 0.24, 0.14, (-stern * OPEN[4]) / 2, tall - 0.12, 0.05, { skip: 'zxX' });
  const s = 5.4, at = -stern * l * 0.22;
  pen.quad([at - s * 0.62, h * 0.42, 0.02], [at + s * 0.62, h * 0.42, 0.02], [at + s * 0.62, h * 0.42 + s, 0.02], [at - s * 0.62, h * 0.42 + s, 0.02], pen.atlas.cell('no17'));
}

/** Arrows up a ramp that runs along +y, on its face at z. Lit like the ones on walls to run along, and they mean the same. */
export function arrows(pen: Pen, y0: number, y1: number, half: number, every: number, z: number, thick = 0.9): void {
  for (let y = y0; y + half + thick <= y1; y += every) for (const k of [0.2, 0]) {
    const x = half + k, low: V2[] = [[-x, y - k], [0, y + half - k], [x, y - k], [x, y + thick + k], [0, y + half + thick + k], [-x, y + thick + k]];
    if (k) pen.ink('main', -0.5); else pen.ink('lamp');
    pen.shape(low, z + 0.05 - k * 0.1);
  }
}

/** A lit line along both sides of a ramp that is `w` wide, dark on the outside. */
export function edges(pen: Pen, w: number, y0: number, y1: number, z: number): void {
  pen.ink('main', -0.4);
  for (const s of [-1, 1]) pen.box(0.34, y1 - y0, 0.06, s * (w / 2 - 0.17), y0, z, { skip: 'zyY' });
  pen.ink('lamp');
  for (const s of [-1, 1]) pen.quad([s * (w / 2 - 0.36) - 0.07, y0, z + 0.05], [s * (w / 2 - 0.36) + 0.07, y0, z + 0.05], [s * (w / 2 - 0.36) + 0.07, y1, z + 0.05], [s * (w / 2 - 0.36) - 0.07, y1, z + 0.05]);
}

/** Lies along z, the bow at -z. Its deck is what you run up once it has tipped. */
export const slipship: Look = (pen, { w, h, d, rnd }) => {
  sides(pen, w, d, (l, k) => {
    if (k === 1 || k === 3) { flank(pen, l, h - 0.5, k === 3 ? 1 : -1, rnd); return; }
    if (k === 2) {
      // The bow: a stem, and plates that meet at it
      plating(pen, l, h - 0.5, [2.8, 3, 3, 3, 3], (r) => (r ? `plate${Math.floor(rnd() * 6)}` : 'low1'), rnd, 5);
      pen.ink('main', -0.44);
      pen.box(0.8, h - 0.5, 0.5, 0, 0, 0.1, { skip: 'zy', bevel: 0.14 });
      return;
    }
    // The stern is still open: three decks with ribs between them.
    for (let f = 0; f < 3; f++) {
      const each = (h - 0.5) / 3;
      bones(pen, -l / 2, l / 2, f * each, (f + 1) * each);
      pen.ink('main', -0.24);
      for (const s of [-1, 1]) pen.bar([s * (l / 2 - 0.4), f * each + 0.3, -0.1], [s * 0.4, (f + 1) * each - 0.1, -0.1], 0.24, 0.2);
    }
  });
  pen.ink('main', -0.28);
  pen.box(w + 0.16, 0.5, d + 0.16, 0, h - 0.5, 0, { skip: 'Yy' });
  // Turned so that up the deck is +y, for the arrows.
  pen.at(0, h, 0, () => {
    pen.as(6300, () => pen.tiled([-w / 2, -d / 2, 0], [w / 2, -d / 2, 0], [w / 2, d / 2, 0], [-w / 2, d / 2, 0], 2.8, () => pen.atlas.cell(`plate${Math.floor(rnd() * 6)}`), rnd));
    pen.ink('main', 0.1);
    for (let y = -d / 2 + 2; y < d / 2 - 1; y += 2.33) for (const s of [-1, 1]) pen.box(2.6, 0.16, 0.05, s * (w / 2 - 1.9), y, 0.02, { skip: 'z' });
    // A dark lane for them to shine on: lit arrows on pale steel are white on white.
    pen.ink('main', -0.42);
    pen.quad([-2.9, -d / 2, 0.02], [2.9, -d / 2, 0.02], [2.9, d / 2, 0.02], [-2.9, d / 2, 0.02]);
    arrows(pen, -d / 2 + 3, d / 2 - 1, 2.1, 5, 0.02);
    edges(pen, w, -d / 2, d / 2, 0);
  }, Math.PI, -Math.PI / 2);
};

/** A timber that props the hull up. Stands at the origin, leans once it is placed. */
export function shore(pen: Pen, long: number): void {
  pen.ink('main', 0.2);
  pen.box(0.34, long, 0.34, 0, 0, 0, { bevel: 0.05 });
  pen.ink('main', -0.38);
  for (const y of [0.25, long * 0.5, long - 0.6]) pen.box(0.42, 0.24, 0.42, 0, y, 0);
  pen.box(1.1, 0.16, 0.9, 0, 0, 0, {});
}
