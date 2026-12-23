import { bandOf, runBand, runSides } from '../industrial';
import { plating } from '../shapes';
import type { Pen } from '../pen';
import type { Look, V2, V3 } from '../types';
import { BLACK, walls } from './deck';

// The airship that crashes on Twin Roofs: a flat-backed hull under a gold bag of gas. It flies along x.

type Rnd = () => number;
const both = (pen: Pen, z: number, draw: () => void): void => { for (const s of [0, Math.PI]) pen.at(0, 0, 0, () => pen.at(0, 0, z, draw), s); };
/** Trodden plates, with the drop marked along the sides that have one. Runs along x. */
function back(pen: Pen, l: number, w: number, y: number, rnd: Rnd): void {
  const n = Math.max(1, Math.round(l / 2.6)), hazard = pen.atlas.cell('hazard');
  pen.ink('main');
  pen.tiled([-l / 2, y, w / 2], [l / 2, y, w / 2], [l / 2, y, -w / 2], [-l / 2, y, -w / 2], 3, () => pen.atlas.cell(`deck${Math.floor(rnd() * 3)}`), rnd);
  pen.ink('accent');
  both(pen, w / 2, () => pen.one(() => { for (let i = 0; i < n; i++) { const a = -l / 2 + (l * i) / n, b = a + l / n; pen.quad([a, y + 0.018, -0.08], [b, y + 0.018, -0.08], [b, y + 0.018, -0.62], [a, y + 0.018, -0.62], hazard); } }));
}
/** Arrows on the deck, one behind the other, pointing along +x. */
function arrows(pen: Pen, from: number, to: number, y: number, s: number): void {
  pen.ink('main', -0.5);
  pen.at(0, y + 0.02, 0, () => pen.one(() => { for (let x = from; x <= to + 0.01; x += s * 1.7) pen.shape([[x - s * 0.9, s], [x - s * 0.2, s], [x + s * 0.8, 0], [x - s * 0.2, -s], [x - s * 0.9, -s], [x + s * 0.1, 0]]); }), 0, -Math.PI / 2);
}

/** The straight part: its back is a bridge, and each flank a wall to run along with the ship's name over it. */
export const hull: Look = (pen, { w: l, h, d, rnd }) => {
  const band = bandOf(h, 0.57), top = h - 0.5;
  back(pen, l, d, h, rnd);
  // A place to come down on, as on every deck in town
  pen.ink('main', -0.5);
  pen.at(0, h + 0.016, 0, () => pen.one(() => { for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, b = a + 0.22, at = (t: number, r: number): V2 => [Math.cos(t) * r, Math.sin(t) * r]; pen.shape([at(a, 2.5), at(a, 2.9), at(b, 2.9), at(b, 2.5)]); } }), 0, -Math.PI / 2);
  pen.at(0, 0, 0, () => runSides(pen, d, l, (_, side) => {
    pen.ink('main', -0.1);
    pen.at(0, 0, 0, () => plating(pen, l, band.low, [band.low], walls(rnd), rnd, 5, 2));
    runBand(pen, l, band, rnd);
    pen.ink('accent', -0.02);
    pen.quad([-l / 2, band.high, 0], [l / 2, band.high, 0], [l / 2, top, 0], [-l / 2, top, 0]);
    // Portholes in a row, lit while there is power
    pen.ink('main', BLACK);
    const n = 9, y = (band.high + top) / 2;
    for (let i = 0; i < n; i++) { const x = -l / 2 + (l * (i + 0.5)) / n; if (side && i % 3 !== 1) pen.box(1.5, (top - band.high) * 0.56, 0.05, x, y - (top - band.high) * 0.28, 0.02, { skip: 'z' }); }
    pen.ink('main', 0.24);
    pen.box(l, 0.5, 0.14, 0, top, 0.05, { skip: 'z', bevel: 0.05 });
  }), Math.PI / 2);
  // Belly: ribbed, rounded, and a cabin slung under it
  const deep = 2.6, half = d / 2, arc = (k: number): V2[] => Array.from({ length: 9 }, (_, i) => { const a = Math.PI + (i / 8) * Math.PI; return [Math.cos(a) * half * k, Math.sin(a) * deep * k]; });
  pen.at(0, 0, 0, () => {
    pen.ink('accent', -0.14);
    pen.slab(arc(1), -l / 2, l / 2, true);
    pen.ink('main', -0.4);
    for (let i = 0; i <= 5; i++) { const z = -l / 2 + 0.3 + ((l - 0.6) * i) / 5; pen.slab(arc(1.05), z - 0.25, z + 0.25, true); }
  }, Math.PI / 2);
  pen.ink('main', 0.06);
  pen.box(9, 2, 3.2, 1, -deep - 1.7, 0, { bevel: 0.4 });
  pen.ink('lamp');
  for (const s of [-1, 1]) pen.box(7.4, 0.55, 0.06, 1, -deep - 0.9, s * 1.61);
};

/** One end of it, which bends down on to a roof. Drawn lying along z, its point towards -z: see `flat` in render/changes/look.ts. */
const end = (nose: boolean): Look => (pen, { w, h, d, rnd }) => {
  pen.at(0, 0, 0, () => {
    back(pen, d, w, h, rnd);
    arrows(pen, -d / 2 + 3, d / 2 - 3, h, 1);
  }, -Math.PI / 2);
  for (const side of [1, -1] as const) pen.at((side * w) / 2, 0, 0, () => {
    pen.ink('main');
    plating(pen, d, h * 0.5, [h], walls(rnd), rnd, 4, 2);
    pen.ink('accent', -0.02);
    pen.quad([-d / 2, h * 0.5, 0], [d / 2, h * 0.5, 0], [d / 2, h, 0], [-d / 2, h, 0]);
    pen.ink('main', 0.24);
    pen.box(d, 0.4, 0.14, 0, h - 0.4, 0.05, { skip: 'z', bevel: 0.05 });
  }, (side * Math.PI) / 2);
  pen.ink('main', -0.34);
  pen.quad([-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2]);
  // Where it tore off the hull: girders, bent and black
  pen.ink('main', BLACK);
  pen.quad([-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, h, d / 2], [-w / 2, h, d / 2]);
  for (let i = 0; i < 7; i++) { const x = -w / 2 + 0.6 + ((w - 1.2) * i) / 6, y = 0.3 + rnd() * (h - 1), l = 0.7 + rnd() * 1.3; pen.bar([x, y, d / 2 - 0.2], [x + (rnd() - 0.5), y - 0.5 * l, d / 2 + l * 0.6], 0.16); }
  // The point, which ends up under the roof it hit
  const k = nose ? 0.18 : 0.42, long = nose ? 4.4 : 3, a: V3[] = [[-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]], b = a.map(([x, y]) => [x * k, h * 0.4 + (y - h * 0.4) * k, -d / 2 - long] as V3);
  pen.ink('accent', nose ? 0.1 : -0.1);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; pen.quad(a[j], a[i], b[i], b[j]); }
  pen.fan([...b].reverse());
};
export const nose = end(true), tail = end(false);

/** A tail fin, standing: a wall to run along, swept towards +z over its top. */
export const fin: Look = (pen, { w, h, d, rnd }) => {
  const band = bandOf(h, 0.37);
  runSides(pen, w, d, (l, side) => {
    const s = -side;
    pen.ink('main', -0.3);
    pen.quad([-l / 2, 0, 0], [l / 2, 0, 0], [l / 2, band.low, 0], [-l / 2, band.low, 0]);
    pen.ink('accent', 0.02);
    pen.quad([-l / 2, band.high, 0], [l / 2, band.high, 0], [l / 2, h, 0], [-l / 2, h, 0]);
    runBand(pen, l, band, rnd);
    // Stripes that sweep the way the fin does
    pen.ink('main', -0.42);
    const y0 = band.high + 0.5, y1 = h - 0.5;
    for (const [x, t] of [[-3.6, 1.9], [-0.6, 1.1], [1.6, 0.6]]) { const lean = 1.6; pen.shape([[s * x, y0], [s * (x + t), y0], [s * (x + t + lean), y1], [s * (x + lean), y1]], 0.04); }
  });
  pen.ink('main', BLACK);
  for (const s of [1, -1]) pen.box(w + 0.12, h, 0.3, 0, 0, s * (d / 2 - 0.13), { skip: 'yY' });
  pen.ink('main', 0.24);
  pen.box(w + 0.16, 0.35, d, 0, h - 0.33, 0, { bevel: 0.06 });
  // Over the top it runs on into a point, where nobody stands
  pen.ink('accent', -0.12);
  pen.at(0, 0, 0, () => pen.slab([[d * 0.02, h], [d * 0.5, h], [d * 0.68, h + 3.4], [d * 0.42, h + 3.4]], -w * 0.36, w * 0.36, true), -Math.PI / 2);
};

/** An engine on the flank: a step, with an air intake at both ends. Runs along x. */
export const engine: Look = (pen, { w, h, d, rnd }) => {
  pen.ink('main', -0.12);
  pen.box(w, h, d, 0, 0, 0, { bevel: 0.35, skip: 'Y' });
  back(pen, w, d, h, rnd);
  pen.ink('accent', 0);
  both(pen, d / 2, () => pen.box(w - 1, 0.5, 0.08, 0, h * 0.4, 0.02, { skip: 'z' }));
  for (const s of [-1, 1]) pen.at((s * w) / 2, h * 0.48, 0, () => {
    pen.ink('main', 0.2);
    pen.lathe([[0.86, -0.1], [0.98, 0.35], [0.8, 0.5]], 14, false);
    pen.ink('main', BLACK);
    pen.lathe([[0.8, 0.5], [0.3, 0.3], [0.24, 0.75], [0.05, 0.9]], 12, false);
  }, 0, 0, (-s * Math.PI) / 2);
};
/** Its propeller, turning about x. */
export function propeller(pen: Pen): void {
  pen.ink('main', -0.3);
  for (let i = 0; i < 4; i++) pen.at(0, 0, 0, () => pen.slab([[-0.12, 0.2], [0.12, 0.2], [0.34, 1.5], [0.2, 2.1], [-0.1, 2.1], [-0.2, 1.2]], -0.05, 0.05, true), Math.PI / 2, 0, 0);
}

/** The bag that carries it, along x with its middle at the origin: gold, hooped in black, with what it advertises on both sides. */
export function bag(pen: Pen, long: number, r: number): void {
  const n = 12, at = (t: number): V2 => [r * Math.pow(Math.max(0, 1 - t * t), 0.55), t * (long / 2)];
  pen.at(0, 0, 0, () => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 - 1, b = ((i + 1) / n) * 2 - 1, tip = i === 0 || i === n - 1;
      pen.ink(tip ? 'main' : 'accent', tip ? -0.34 : i % 2 ? 0.02 : 0.1);
      const mid = (a + b) / 2;
      pen.lathe([at(a), at(mid), at(b)], 18, false);
    }
    pen.ink('main', -0.42);
    for (let i = 2; i < n - 1; i += 2) { const [w, y] = at((i / n) * 2 - 1); pen.lathe([[w, y - 0.22], [w + 0.14, y - 0.22], [w + 0.14, y + 0.22], [w, y + 0.22]], 18, false); }
  }, 0, 0, -Math.PI / 2);
  both(pen, r + 0.1, () => {
    pen.ink('main', -0.44);
    pen.box(16.6, 5, 0.3, 0, -1.6, -0.3, { bevel: 0.12 });
    pen.ink('main');
    pen.quad([-7.6, -1.4, 0.03], [7.6, -1.4, 0.03], [7.6, 3.2, 0.03], [-7.6, 3.2, 0.03], pen.atlas.cell('FUEL'));
    pen.ink('lamp');
    for (const y of [-1.3, 3]) pen.box(15.8, 0.14, 0.06, 0, y, 0.03, { skip: 'z' });
  });
}

/** What is left of the bag afterwards: a hoop over the deck, sprung open, with a rag of gold on it. Across x, its feet outside the deck's edges at y 0. */
export function hoop(pen: Pen, wide: number, high: number, share: number, rnd: Rnd): void {
  const n = 14, last = Math.round(n * share), at = (i: number, k = 1): V3 => { const a = (i / n) * Math.PI; return [Math.sin(a) * 0.4 * (1 - share), Math.sin(a) * high * k, Math.cos(a) * (wide / 2) * k]; };
  pen.ink('main', -0.34);
  pen.one(() => { for (let i = 0; i < last; i++) pen.bar(at(i), at(i + 1), 0.34); });
  pen.one(() => { for (let i = 0; i < last; i++) pen.bar(at(i, 0.9), at(i + 1, 0.9), 0.14); for (let i = 1; i < last; i++) pen.bar(at(i), at(i + (i % 2 ? 0 : 1), 0.9), 0.1); });
  // Cloth: hangs from the upper half only, over everybody's head
  for (let i = Math.floor(n * 0.25); i < Math.min(last, n * 0.78); i++) {
    if (rnd() < 0.3) continue;
    const a = at(i), b = at(i + 1), drop = 0.8 + rnd() * 1.6, out = 0.6 + rnd() * 1.4;
    pen.ink('accent', rnd() < 0.5 ? 0.06 : -0.16);
    const c: V3 = [b[0] + out, b[1] - drop * 0.5, b[2]], d: V3 = [a[0] + out * 0.7, a[1] - drop, a[2] * 0.98];
    pen.one(() => { pen.quad(a, b, c, d); pen.quad(b, a, d, c); });
  }
}

/** Roof torn up round something that went into it, heading along -z. Low enough to run through. */
export function furrow(pen: Pen, w: number, rnd: Rnd): void {
  for (let i = 0; i < 13; i++) {
    const a = (i / 12) * Math.PI, x = -Math.cos(a) * (w / 2 + 0.5), z = -Math.sin(a) * 1.7, up = 0.3 + rnd() * 0.35, l = 0.7 + rnd() * 0.8;
    pen.ink('main', i % 3 ? 0.18 : -0.3);
    pen.at(x, -0.06, z, () => pen.box(l, 0.12, 0.8 + rnd() * 0.6, 0, 0, 0), Math.PI / 2 - a + (rnd() - 0.5) * 0.5, up);
  }
}
