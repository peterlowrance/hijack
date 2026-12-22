import { bandOf, runBand, runSides } from '../industrial';
import type { Pen } from '../pen';
import type { Look, LookContext, V2 } from '../types';
import { BLACK } from './deck';
import { WORDS } from './paint';

type Rnd = () => number;
const disc = (x: number, y: number, r: number, from = 0, to = Math.PI * 2, n = 16): V2[] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [x + Math.cos(a) * r, y + Math.sin(a) * r] as V2; });

/** Pictures for sale, one bold shape each. Every one fills a square of side `s` around the origin. */
const PICTURES: readonly ((pen: Pen, s: number, on: () => void, off: () => void) => void)[] = [
  // An eye that sees everything
  (pen, s, on, off) => {
    const lid = (k: number): V2[] => [...Array.from({ length: 9 }, (_, i): V2 => { const t = i / 8; return [(t - 0.5) * s * 1.5 * k, Math.sin(t * Math.PI) * s * 0.4 * k]; }), ...Array.from({ length: 7 }, (_, i): V2 => { const t = 1 - (i + 1) / 8; return [(t - 0.5) * s * 1.5 * k, -Math.sin(t * Math.PI) * s * 0.4 * k]; })];
    on(); pen.shape(lid(1), 0.05);
    off(); pen.shape(disc(0, 0, s * 0.29).slice(0, -1), 0.06);
    on(); pen.shape(disc(-s * 0.08, s * 0.09, s * 0.09).slice(0, -1), 0.07);
  },
  // Noodles, hot
  (pen, s, on) => {
    on();
    pen.shape(disc(0, -s * 0.02, s * 0.46, Math.PI, Math.PI * 2, 10), 0.05);
    pen.box(s * 0.4, s * 0.09, 0.02, 0, -s * 0.52, 0.05);
    for (const x of [-0.24, 0, 0.24]) pen.shape([[x * s - s * 0.05, s * 0.07], [x * s + s * 0.05, s * 0.07], [x * s + s * 0.12, s * 0.2], [x * s + s * 0.04, s * 0.33], [x * s + s * 0.11, s * 0.48], [x * s + s * 0.01, s * 0.48], [x * s - s * 0.06, s * 0.33], [x * s + s * 0.02, s * 0.2]], 0.05);
  },
  // The city, and the sun going down behind it
  (pen, s, on, off) => {
    on();
    pen.shape(disc(s * 0.1, -s * 0.05, s * 0.45).slice(0, -1), 0.05);
    off();
    for (const [x, w, h] of [[-0.42, 0.2, 0.44], [-0.16, 0.22, 0.72], [0.12, 0.2, 0.36], [0.4, 0.24, 0.58]]) pen.quad([(x - w / 2) * s, -s * 0.5, 0.06], [(x + w / 2) * s, -s * 0.5, 0.06], [(x + w / 2) * s, (h - 0.5) * s, 0.06], [(x - w / 2) * s, (h - 0.5) * s, 0.06]);
  },
];

/** The advert: panels of gold and black with a picture and a word on each, and bulbs all along the top. */
function advert(pen: Pen, l: number, y0: number, y1: number, first: number, rnd: Rnd): void {
  const n = Math.max(1, Math.round(l / 7)), step = l / n, H = y1 - y0, s = Math.min(H * 0.82, step * 0.4);
  for (let i = 0; i < n; i++) {
    const gold = (first + i) % 2 === 0, x = -l / 2 + i * step, on = () => { pen.ink(gold ? 'accent' : 'main', gold ? -0.5 : 0.4); }, off = () => { pen.ink(gold ? 'accent' : 'main', gold ? 0.1 : -0.42); };
    off();
    pen.quad([x, y0, 0], [x + step, y0, 0], [x + step, y1, 0], [x, y1, 0]);
    pen.at(x + s * 0.85, (y0 + y1) / 2, 0, () => PICTURES[(first + i) % PICTURES.length](pen, s, on, off));
    const word = pen.atlas.cell(WORDS[Math.floor(rnd() * WORDS.length)]), a = x + s * 1.75, b = x + step - 0.5, t = Math.min(H * 0.3, (b - a) * 0.17), cy = (y0 + y1) / 2;
    if (b - a > 1.4) { pen.ink('main'); pen.quad([a, cy - t, 0.03], [b, cy - t, 0.03], [b, cy + t, 0.03], [a, cy + t, 0.03], word); }
  }
  pen.ink('lamp');
  const bulbs = Math.round(l / 0.95);
  for (let i = 0; i < bulbs; i++) pen.box(0.26, 0.17, 0.1, -l / 2 + (l * (i + 0.5)) / bulbs, y1 - 0.02, 0.06, { skip: 'z' });
}

/** A truss under every stretch that has no deck below it. */
function hung(pen: Pen, { d, occupied }: LookContext): void {
  const end = d / 2, bare = (z: number) => !occupied(0, -0.4, z) && !occupied(0, 0.3, z);
  pen.ink('main', -0.36);
  let from: number | null = null;
  for (let z = -end; z <= end + 0.01; z += 1) {
    const free = z < end - 0.5 && bare(z + 0.5);
    if (free && from === null) from = z;
    if (free || from === null) continue;
    const a = from, b = Math.min(end, z), n = Math.max(1, Math.round((b - a) / 2.4));
    from = null;
    if (b - a < 2) continue;
    pen.one(() => {
      for (const y of [-0.12, -1.3]) pen.box(0.3, 0.2, b - a, 0, y - 0.1, (a + b) / 2);
      for (let i = 0; i < n; i++) { const p = a + ((b - a) * i) / n, q = a + ((b - a) * (i + 1)) / n; pen.bar([0, -0.1, i % 2 ? p : q], [0, -1.3, i % 2 ? q : p], 0.14); }
    });
  }
}

/**
 * What you run on in Sky City: a lit billboard. The band runs along the foot of it, the advert stands
 * over that, and lamps on long arms lean out from the top and shine down on both sides.
 */
export const wallrun: Look = (pen, box) => {
  const { w, h, d, rnd, occupied } = box, band = bandOf(h, 0.37), first = Math.floor(rnd() * 6), top = h - 0.35;
  runSides(pen, w, d, (l, side) => {
    pen.ink('main', -0.3);
    pen.quad([-l / 2, 0, 0], [l / 2, 0, 0], [l / 2, band.low, 0], [-l / 2, band.low, 0]);
    advert(pen, l, band.high, top, first + (side > 0 ? 0 : 1), rnd);
    runBand(pen, l, band, rnd);
    pen.ink('main', BLACK);
    for (const s of [-1, 1]) pen.box(0.34, h, 0.12, s * (l / 2 - 0.17), 0, 0.06, { skip: 'zyY' });
  });
  pen.at(0, 0, 0, () => {
    pen.ink('main', BLACK);
    for (const s of [-1, 1]) pen.quad([(s * d) / 2, 0, (s * w) / 2], [(s * d) / 2, 0, (-s * w) / 2], [(s * d) / 2, h, (-s * w) / 2], [(s * d) / 2, h, (s * w) / 2]);
    pen.ink('main', 0.12);
    pen.box(d + 0.16, h - top, w + 0.16, 0, top, 0, { bevel: 0.05 });
    if (occupied(0, h + 0.8, 0)) return;
    const n = Math.max(2, Math.round(d / 4.6));
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const x = -d / 2 + (d * (i + 0.5)) / n;
      pen.ink('main', BLACK);
      pen.one(() => { pen.bar([x, h, s * 0.2], [x, h + 0.95, s * 0.5], 0.13); pen.bar([x, h + 0.92, s * 0.44], [x, h + 1.12, s * 1.2], 0.13); });
      pen.at(x, h + 0.98, s * 1.35, () => { pen.box(1.15, 0.26, 0.5, 0, 0, 0, { bevel: 0.08, skip: 'y' }); pen.ink('lamp'); pen.box(1, 0.08, 0.38, 0, -0.06, 0, { skip: 'Y' }); }, 0, s * 0.3);
    }
  }, Math.PI / 2);
  hung(pen, box);
};
