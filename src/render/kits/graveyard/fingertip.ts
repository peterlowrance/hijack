import type { Pen } from '../pen';
import type { Look, V2, V3 } from '../types';
import { between, cells, type Rnd } from './steel';

// The upright end of a giant's finger. Local +z is the side of the palm.

const SEG = 16;
/** One level of the finger: height, and its half width and half depth. Rounder than a box and squarer than a pipe. */
const ring = (y: number, a: number, b: number): V3[] => Array.from({ length: SEG }, (_, i) => {
  const t = ((i + 0.5) / SEG) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), round = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.5);
  return [round(c) * a, y, -round(s) * b];
});

/** Skins the space between levels, each [height, half width, half depth]. */
function skin(pen: Pen, levels: readonly V3[], ink: (level: number) => void, cell?: () => ReturnType<Pen['atlas']['cell']>): void {
  const rings = levels.map(([y, a, b]) => ring(y, a, b));
  pen.one(() => {
    for (let k = 0; k + 1 < rings.length; k++) {
      ink(k);
      for (let i = 0; i < SEG; i++) { const j = (i + 1) % SEG; pen.quad(rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i], cell && i % 2 ? cell() : undefined); }
    }
    pen.fan(rings[rings.length - 1]);
  });
}

/** The pad of a finger, facing +z: a pale cushion with the lines of a fingerprint on it. */
function print(pen: Pen, w: number, h: number, z: number, whorl: boolean): void {
  const oval = (k: number, from = 0, to = Math.PI * 2, n = 18): V2[] => Array.from({ length: n + 1 }, (_, i) => { const t = from + ((to - from) * i) / n; return [Math.cos(t) * w * k, Math.sin(t) * h * k] as V2; });
  pen.ink('main', 0.26);
  pen.slab(oval(1).slice(0, -1), z - 0.3, z + 0.1);
  pen.ink('main', -0.34);
  if (!whorl) { for (const y of [-0.3, 0.05, 0.4]) { const r = Math.sqrt(1 - y * y) * w * 0.8; pen.quad([-r, y * h - 0.09, z + 0.115], [r, y * h - 0.09, z + 0.115], [r, y * h + 0.09, z + 0.115], [-r, y * h + 0.09, z + 0.115]); } return; }
  // Arches round a loop, open at the foot like the real thing
  for (const k of [0.84, 0.64, 0.44, 0.24]) pen.shape([...oval(k, -0.75, Math.PI + 0.75), ...oval(k - 0.085, -0.75, Math.PI + 0.75).reverse()], z + 0.115);
}

/** Ribbed tendon, bare where the finger bends. */
function knuckle(pen: Pen, y0: number, y1: number, a: number, b: number): void {
  const n = Math.round((y1 - y0) / 0.42), s = (y1 - y0) / n;
  for (let i = 0; i < n; i++) { const k = i % 2 ? 0.28 : 0.5; skin(pen, [[y0 + i * s, a - k, b - k], [y0 + (i + 1) * s, a - k, b - k]], () => pen.ink('accent', i % 2 ? -0.1 : -0.36)); }
}

export const fingertip: Look = (pen, { w, h, d, rnd }: { w: number; h: number; d: number; rnd: Rnd }) => {
  const a = w / 2, b = d / 2, bend = h * 0.46, gap = 1.3, cell = cells(pen, 'rust', rnd), dome = Math.min(3.2, h * 0.24);
  // Lower bone, the joint, and the last bone rounding off to its tip
  skin(pen, [[0, a, b], [0.9, a, b], [bend * 0.5, a * 0.93, b * 0.93], [bend - 0.8, a * 0.98, b * 0.98], [bend, a * 0.9, b * 0.9]], (k) => pen.ink('main', k === 0 || k === 3 ? 0.04 : -0.16), cell);
  knuckle(pen, bend - 0.1, bend + gap, a, b);
  const from = bend + gap, tip = [0, 0.3, 0.55, 0.75, 0.9, 1].map((t): V3 => { const r = Math.sqrt(1 - t * t * 0.86); return [h - dome + dome * t, a * 0.94 * r, b * 0.94 * r]; });
  skin(pen, [[from - 0.1, a * 0.9, b * 0.9], [from + 0.6, a, b], [(from + h - dome) / 2, a * 0.94, b * 0.94], ...tip], (k) => pen.ink('main', k === 0 ? 0.04 : k < 3 ? -0.16 : -0.02), cell);
  // The guard over the knuckle, on the back of the hand
  pen.at(0, bend + gap / 2, -b, () => { pen.ink('main', 0.08); pen.slab([[-a * 0.7, -1.3], [a * 0.7, -1.3], [a * 0.86, 0], [a * 0.5, 1.5], [-a * 0.5, 1.5], [-a * 0.86, 0]], -0.4, 0.14); }, Math.PI);
  pen.at(0, bend * 0.5, b * 0.93, () => print(pen, a * 0.62, bend * 0.34, 0, false));
  const top = h - dome * 0.55, low = from + 0.9;
  pen.at(0, (top + low) / 2, b * 0.94, () => print(pen, a * 0.66, (top - low) / 2, 0, true));
  // The nail grows up the back and stands over the tip, so it shows from the palm as well
  pen.at(0, h - dome - 0.8, -b * 0.96, () => {
    const n = a * 0.64, l = dome + 1.9;
    pen.ink('main', 0.3);
    pen.slab([[-n, 0.5], [-n * 0.7, 0], [n * 0.7, 0], [n, 0.5], [n, l * 0.72], [n * 0.55, l], [between(rnd, -0.2, 0.2), l - 0.25], [-n * 0.5, l * 0.96], [-n, l * 0.7]], -0.55, 0.12, true);
  }, Math.PI);
};
