import { crate } from '../industrial';
import { plating, sides } from '../shapes';
import type { Pen } from '../pen';
import type { Breakable, Look, V2 } from '../types';
import { BLACK, walls } from './deck';

// Things on the decks that burst. All of them fill their box, because shots meet the whole box.

const lengthwise = (draw: (pen: Pen, L: number, h: number, W: number, rnd: () => number) => void): Look => (pen, { w, h, d, rnd }) =>
  pen.at(0, 0, 0, () => draw(pen, Math.max(w, d), h, Math.min(w, d), rnd), w >= d ? 0 : Math.PI / 2);
/** An outline seen from the side, pushed out to both flanks. */
const across = (pen: Pen, outline: readonly V2[], W: number) => pen.slab(outline, -W / 2, W / 2, true);
const both = (pen: Pen, W: number, draw: () => void) => { for (const s of [0, Math.PI]) pen.at(0, 0, 0, () => pen.at(0, 0, W / 2, draw), s); };

/** Hover hauler: slab-sided cargo pod, cab with one raked window, skirts to the ground. */
const truck = lengthwise((pen, L, h, W, rnd) => {
  const cab = 1.9, pod = L - cab - 0.12, x = -L / 2 + pod / 2, gold = rnd() < 0.5;
  pen.ink('main', -0.42);
  pen.box(L - 0.2, 0.42, W - 0.24, 0, 0, 0, { skip: 'y' });
  pen.ink('main', 0.08);
  pen.box(pod, h - 0.4, W - 0.12, x, 0.4, 0, { bevel: 0.14 });
  // Frame, livery band and number
  pen.ink('main', -0.16);
  for (const k of [-0.5, 0, 0.5]) pen.box(0.26, h - 0.36, W, x + k * (pod - 0.26), 0.38, 0, { bevel: 0.05 });
  both(pen, W - 0.12, () => {
    pen.ink(gold ? 'accent' : 'main', gold ? 0 : -0.3);
    pen.quad([-pod / 2, h * 0.3, 0.012], [pod / 2, h * 0.3, 0.012], [pod / 2, h * 0.5, 0.012], [-pod / 2, h * 0.5, 0.012]);
  });
  for (const s of [-1, 1]) pen.box(0.03, h - 1, W * 0.4, -L / 2 + 0.01, 0.7, s * W * 0.22, { skip: 'X' });
  const a = L / 2 - cab, b = L / 2;
  pen.ink(gold ? 'accent' : 'main', gold ? 0.06 : 0.14);
  across(pen, [[a, 0.4], [b, 0.4], [b, h * 0.42], [b - 0.5, h - 0.3], [b - 0.85, h], [a, h]], W - 0.04);
  pen.ink('main', BLACK);
  const y0 = h * 0.45, y1 = h - 0.42, slope = (y: number) => b - 0.5 * ((y - h * 0.42) / (h * 0.58 - 0.3)) + 0.02;
  pen.quad([slope(y0), y0, W * 0.42], [slope(y0), y0, -W * 0.42], [slope(y1), y1, -W * 0.42], [slope(y1), y1, W * 0.42], pen.atlas.cell('glazing'));
  for (const s of [1, -1]) {
    const z = s * (W / 2 + 0.0), p: V2[] = [[a + 0.35, y0], [b - 0.45, y0], [b - 0.8, y1], [a + 0.35, y1]];
    pen.fan((s > 0 ? p : [...p].reverse()).map(([px, py]) => [px, py, z] as const));
  }
  pen.ink('main', -0.3);
  pen.box(0.16, 0.34, W - 0.1, b - 0.06, 0.5, 0, { bevel: 0.05 });
});

/** Hover car: wide low body, dark glasshouse, four lift pods. */
const car = lengthwise((pen, L, h, W, rnd) => {
  const pick = rnd(), body = (v: number) => (pick < 0.4 ? pen.ink('accent', v) : pen.ink('main', v + (pick < 0.7 ? 0.14 : -0.14)));
  const a = L / 2;
  pen.ink('main', BLACK);
  pen.box(L * 0.86, 0.3, W * 0.8, 0, 0, 0, { skip: 'y' });
  body(0.02);
  across(pen, [[-a, 0.24], [a - 0.1, 0.24], [a, 0.5], [a - 0.1, h * 0.7], [a * 0.5, h * 0.78], [-a * 0.8, h * 0.78], [-a, h * 0.72]], W);
  pen.ink('main', BLACK);
  across(pen, [[a * 0.42, h * 0.74], [a * 0.12, h - 0.08], [-a * 0.6, h - 0.08], [-a * 0.84, h * 0.74]], W - 0.16);
  pen.ink('main', BLACK);
  pen.at(0, 0, 0, () => pen.quad([a * 0.4 + 0.02, h * 0.79, W * 0.4], [a * 0.4 + 0.02, h * 0.79, -W * 0.4], [a * 0.14 + 0.03, h - 0.1, -W * 0.4], [a * 0.14 + 0.03, h - 0.1, W * 0.4], pen.atlas.cell('glazing')));
  body(0.12);
  across(pen, [[a * 0.16, h - 0.1], [a * 0.1, h], [-a * 0.58, h], [-a * 0.66, h - 0.1]], W - 0.1);
  for (const x of [a * 0.36, -a * 0.2, -a * 0.72]) for (const s of [-1, 1]) pen.bar([x, h * 0.74, s * (W / 2 - 0.08)], [x * 0.7 - 0.06, h - 0.06, s * (W / 2 - 0.08)], 0.09);
  // Pods, and one line along the flank
  for (const x of [-1, 1]) for (const s of [-1, 1]) { pen.ink('main', -0.34); pen.box(L * 0.24, 0.46, 0.24, x * L * 0.32, 0.02, s * (W / 2 - 0.1), { bevel: 0.08 }); }
  both(pen, W, () => { pen.ink('main', -0.42); pen.quad([-a * 0.94, h * 0.44, 0.012], [a * 0.86, h * 0.44, 0.012], [a * 0.86, h * 0.49, 0.012], [-a * 0.94, h * 0.49, 0.012]); });
});

/** Rooftop chiller: louvred sides, two fans on top. */
const cooler = lengthwise((pen, L, h, W, rnd) => {
  pen.ink('main', -0.34);
  pen.box(L, 0.26, W, 0, 0, 0, { skip: 'y' });
  pen.at(0, 0.26, 0, () => sides(pen, L - 0.12, W - 0.12, (l) => plating(pen, l, h - 0.5, [h], walls(rnd), rnd, 2, 2)));
  sides(pen, L - 0.12, W - 0.12, (l, side) => {
    const n = side % 2 ? 1 : 2, s = Math.min(1.45, (l / n) * 0.74);
    for (let i = 0; i < n; i++) { const x = -l / 2 + (l * (i + 0.5)) / n; pen.quad([x - s / 2, 0.5, 0.02], [x + s / 2, 0.5, 0.02], [x + s / 2, h - 0.62, 0.02], [x - s / 2, h - 0.62, 0.02], pen.atlas.cell('vent')); }
  });
  pen.ink('main', -0.05);
  for (const x of [-1, 0, 1]) for (const z of [-1, 1]) pen.box(0.2, h - 0.2, 0.2, x * (L / 2 - 0.1), 0.1, z * (W / 2 - 0.1), { skip: 'yY' });
  pen.ink('main', 0.16);
  pen.box(L, 0.28, W, 0, h - 0.28, 0, { bevel: 0.07 });
  const r = Math.min(L * 0.22, W * 0.4);
  for (const x of [-L * 0.25, L * 0.25]) pen.quad([x - r, h + 0.012, r], [x + r, h + 0.012, r], [x + r, h + 0.012, -r], [x - r, h + 0.012, -r], pen.atlas.cell('fan'));
  pen.ink('accent', 0);
  both(pen, W, () => pen.quad([-L * 0.44, h - 0.52, -0.03], [L * 0.44, h - 0.52, -0.03], [L * 0.44, h - 0.36, -0.03], [-L * 0.44, h - 0.36, -0.03]));
});

/** Street planter: pale trough, shrubs clipped into golden domes. */
const planter = lengthwise((pen, L, h, W, rnd) => {
  const pot = h * 0.54;
  pen.ink('main', 0.2);
  pen.box(L, pot, W, 0, 0, 0, { bevel: 0.07, skip: 'y' });
  pen.ink('main', -0.4);
  pen.box(L - 0.3, 0.09, W + 0.02, 0, pot * 0.62, 0, { skip: 'yY' });
  // A clipped hedge: leaves are printed on, and two heads that got away from the shears stand up from it
  const top = h * 0.93, leaf = pen.atlas.cell('leaf'), hedge = (l: number, x: number, up: number, wide: number, v: number) => {
    pen.ink('accent', v);
    pen.at(x, pot - 0.02, 0, () => pen.one(() => {
      pen.box(l, up, wide, 0, 0, 0, { bevel: 0.1, skip: 'yxX', cell: leaf });
      for (const s of [-1, 1]) pen.at(0, 0, 0, () => pen.quad([-wide / 2 + 0.1, 0, l / 2 - 0.01], [wide / 2 - 0.1, 0, l / 2 - 0.01], [wide / 2 - 0.1, up - 0.1, l / 2 - 0.01], [-wide / 2 + 0.1, up - 0.1, l / 2 - 0.01], leaf), s * (Math.PI / 2));
    }));
  };
  hedge(L - 0.12, 0, top - pot, W - 0.12, -0.08);
  hedge(L * 0.2, L * (rnd() * 0.12 - 0.34), h - pot + 0.02, W - 0.04, 0.02);
  hedge(L * 0.26, L * (0.1 + rnd() * 0.2), h - pot + 0.02, W - 0.04, 0.02);
});

/** Uplink dish on a squat drum. */
const dish: Look = (pen, { w, h, d }) => {
  const r = Math.min(w, d) / 2;
  pen.ink('main', -0.26);
  pen.box(w - 0.06, h * 0.4, d - 0.06, 0, 0, 0, { skip: 'y', bevel: 0.12 });
  pen.ink('main', 0.12);
  pen.box(w, 0.12, d, 0, h * 0.14, 0, { skip: 'yY' });
  pen.ink('main', -0.06);
  pen.lathe([[r * 0.72, h * 0.4], [r * 0.66, h * 0.5], [r * 0.8, h * 0.6]], 14, false);
  pen.ink('main', 0.16);
  pen.lathe([[r * 0.3, h * 0.5], [r * 0.82, h * 0.66], [r * 1.02, h * 0.92], [r * 1.02, h]], 18, false);
  pen.ink('main', -0.12);
  pen.lathe([[r * 1.02, h], [r * 0.92, h], [r * 0.6, h * 0.76], [r * 0.05, h * 0.68]], 18, false);
  pen.ink('accent', 0.04);
  for (let i = 0; i < 3; i++) { const a = i * 2.094; pen.bar([Math.sin(a) * r * 0.86, h * 0.92, Math.cos(a) * r * 0.86], [0, h * 1.1, 0], 0.07); }
  pen.lathe([[0.14, h * 1.04], [0.14, h * 1.18]], 8);
};

export const breakables: Record<string, Breakable> = {
  truck: { draw: truck, chunks: 14, bits: 'metal' },
  car: { draw: car, chunks: 9, bits: 'metal' },
  cooler: { draw: cooler, chunks: 12, bits: 'metal' },
  planter: { draw: planter, chunks: 7, bits: 'concrete' },
  dish: { draw: dish, chunks: 8, bits: 'metal' },
  crate: { draw: crate, chunks: 8, bits: 'metal' },
};
