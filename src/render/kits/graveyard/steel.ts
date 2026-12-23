import { grey, type Atlas } from '../atlas';
import type { Pen } from '../pen';
import { sides, strokes } from '../shapes';
import type { Look, LookContext, V2, V3 } from '../types';

// How a dead machine is drawn here: big bevelled armour in rust, brush marks on
// every plate, black where it is open.

export type Rnd = () => number;
export const between = (rnd: Rnd, a: number, b: number): number => a + rnd() * (b - a);

const RUST = 6, ROCK = 4;

export function paintWrecks(atlas: Atlas, rnd: Rnd): void {
  for (let i = 0; i < RUST; i++) {
    const base = [-0.2, -0.17, -0.23, -0.19, -0.25, -0.16][i];
    atlas.paint(`rust${i}`, 322, 216, base, (g, w, h) => {
      const R = (a: number, b: number) => between(rnd, a, b);
      // Bare metal showing through, then the dry black dashes the concept is full of
      g.fillStyle = grey(base + 0.17);
      strokes(g, R(0.05, 0.6) * w, R(0.1, 0.5) * h, 5, h * 0.3, 9, R(-0.4, 0.4), 4, rnd);
      g.fillStyle = grey(-0.5);
      strokes(g, R(0, 0.7) * w, 0, 5 + Math.floor(R(0, 6)), h * R(0.2, 0.5), 8, 0.08, 4, rnd);
      if (i % 2) strokes(g, R(0.1, 0.7) * w, R(0.4, 0.6) * h, 7, h * 0.28, 7, 0.5, 3, rnd);
      for (let k = 0; k < 5; k++) { g.save(); g.translate(R(0.05, 0.9) * w, R(0.1, 0.9) * h); g.rotate(R(-0.3, 0.3)); g.fillRect(0, 0, R(10, 34), R(2.5, 4.5)); g.restore(); }
      // A dent or a shot hole, now and then
      if (i % 3 === 0) for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(R(0.1, 0.9) * w, R(0.1, 0.9) * h, R(3, 7), 0, 7); g.fill(); }
    });
  }
  for (let i = 0; i < ROCK; i++) {
    const base = [-0.05, -0.15, 0, -0.1][i];
    atlas.paint(`rock${i}`, 288, 128, base, (g, w, h) => {
      // Layers laid down by wind, cracked straight through here and there
      for (let k = 0; k < 5; k++) { g.fillStyle = grey(base + (k % 2 ? 0.1 : -0.18)); const y = rnd() * h; g.fillRect(rnd() * w * 0.5, y, w * between(rnd, 0.2, 0.6), between(rnd, 3, 8)); }
      g.fillStyle = grey(-0.5);
      strokes(g, rnd() * w * 0.8, h * 0.05, 3 + Math.floor(rnd() * 3), h * 0.8, 11, 0.12, 4, rnd);
      for (let k = 0; k < 4; k++) g.fillRect(rnd() * w, rnd() * h, between(rnd, 8, 40), 3);
    });
  }
}

type Set = 'rust' | 'rock';
export const cells = (pen: Pen, set: Set, rnd: Rnd) => () => pen.atlas.cell(`${set}${Math.floor(rnd() * (set === 'rust' ? RUST : ROCK))}`);

export interface Plated {
  bevel?: number;
  /** Paint value of the cut edges. Pale ones draw the shape in light. */
  edge?: number;
  /** Faces to leave out, as in Pen.box. */
  skip?: string;
  /** Stands in the ground, so the lower edge has no bevel. */
  rooted?: boolean;
  /** Rounds the top edges over this many metres, so it reads as a body and not a crate. The box corner stays within 0.41 of it. */
  crown?: number;
  size?: number;
}
/** One lump of armour: a box with broad cut edges and worn plate on its faces. */
export function plated(pen: Pen, w: number, h: number, d: number, x: number, y: number, z: number, rnd: Rnd, o: Plated = {}): void {
  const b = Math.min(o.bevel ?? 0.25, w * 0.45, h * 0.45, d * 0.45), skip = o.skip ?? '', cell = cells(pen, 'rust', rnd), size = o.size ?? 3;
  if (o.crown) return crowned(pen, w, h, d, x, y, z, rnd, b, Math.min(o.crown, w * 0.42, h * 0.75, d * 0.42), o);
  if (o.rooted) { y -= b; h += b; }
  pen.at(x, y, z, () => pen.one(() => {
    pen.ink('main', o.edge ?? -0.03);
    pen.box(w, h, d, 0, 0, 0, { bevel: b, skip: 'xXyYzZ' });
    sides(pen, w, d, (l, side) => {
      if (!skip.includes('ZXzx'[side])) pen.tiled([-l / 2 + b, b, 0], [l / 2 - b, b, 0], [l / 2 - b, h - b, 0], [-l / 2 + b, h - b, 0], size, cell, rnd);
    });
    if (!skip.includes('Y')) pen.tiled([-w / 2 + b, h, d / 2 - b], [w / 2 - b, h, d / 2 - b], [w / 2 - b, h, -d / 2 + b], [-w / 2 + b, h, -d / 2 + b], size, cell, rnd);
    if (!skip.includes('y') && !o.rooted) { pen.ink('main', -0.3); pen.box(w, h, d, 0, 0, 0, { bevel: b, skip: 'xXYzZ' }); }
  }));
}

function crowned(pen: Pen, w: number, h: number, d: number, x: number, y: number, z: number, rnd: Rnd, c: number, t: number, o: Plated): void {
  const a = w / 2, b = d / 2, cell = cells(pen, 'rust', rnd), size = o.size ?? 3, edge = o.edge ?? -0.03;
  const ring = (yy: number, k: number): V3[] => ([[-a + c, b], [a - c, b], [a, b - c], [a, -b + c], [a - c, -b], [-a + c, -b], [-a, -b + c], [-a, b - c]] as const)
    .map(([px, pz]) => [px * (1 - k / a), yy, pz * (1 - k / b)]);
  const rings = [ring(0, 0), ...[0, 30, 60, 90].map((g) => ring(h - t + t * Math.sin((g * Math.PI) / 180), t * (1 - Math.cos((g * Math.PI) / 180))))];
  pen.at(x, y, z, () => pen.one(() => {
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8, q = [rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]] as const;
      if (i % 2) { pen.ink('main', edge); pen.quad(...q); }
      else if (k === 0) pen.tiled(...q, size, cell, rnd);
      else { pen.ink('main', edge - 0.04 * k); pen.quad(...q); }
    }
    const top = rings[rings.length - 1];
    pen.ink('main', -0.16);
    for (const i of [1, 5]) pen.quad(top[i], top[i + 1], top[(i + 2) % 8], top[(i + 7) % 8]);
    pen.tiled(top[0], top[1], top[4], top[5], size, cell, rnd);
    if (!o.rooted) { pen.ink('main', -0.3); pen.fan([...rings[0]].reverse()); }
  }));
}

/** Draws with the long side along x, whichever way the box lies. */
export function along(pen: Pen, w: number, d: number, draw: (long: number, wide: number) => void): void {
  if (w >= d) draw(w, d);
  else pen.at(0, 0, 0, () => draw(d, w), Math.PI / 2);
}

/** Round thing on a wall that faces +z, standing out by `out`. */
export function boss(pen: Pen, x: number, y: number, r: number, value: number, out = 0.13): void {
  pen.at(x, y, 0, () => { pen.ink('main', value); pen.lathe([[r, -0.02], [r * 0.93, out]], r > 0.9 ? 18 : 12); }, 0, Math.PI / 2);
}

/** A hole you can look into: a heavy rim round solid black. */
export function socket(pen: Pen, x: number, y: number, r: number, rnd: Rnd, wires = 0): void {
  const seg = r > 0.7 ? 18 : 12;
  pen.at(x, y, 0, () => {
    pen.ink('main', -0.06);
    pen.lathe([[r, -0.02], [r, 0.09], [r * 0.93, 0.14], [r * 0.76, 0.14], [r * 0.7, 0.03]], seg, false);
    pen.ink('accent', -0.5);
    pen.lathe([[r * 0.72, 0.02], [r * 0.71, 0.03]], seg);
  }, 0, Math.PI / 2);
  // What used to run through it
  pen.ink('accent', -0.1);
  for (let i = 0; i < wires; i++) {
    const a = rnd() * 6, k = r * rnd() * 0.5, px = x + Math.cos(a) * k, py = y + Math.sin(a) * k, l = between(rnd, 0.8, 1.6) * Math.min(1.4, r);
    pen.tube([[px, py, 0], [px + (rnd() - 0.5) * 0.4, py - l * 0.2, 0.28], [px + (rnd() - 0.5) * 0.6, py - l * 0.7, 0.3], [px + (rnd() - 0.5) * 0.9, py - l, 0.2]], 0.06, 4);
  }
}

/** Bellows between two armour sleeves, along x. Sits `inset` inside the box. */
export function bellows(pen: Pen, x0: number, x1: number, h: number, w: number, inset: number, rooted = true): void {
  const n = Math.max(2, Math.round((x1 - x0) / 0.36)), s = (x1 - x0) / n, y = rooted ? 0 : inset;
  for (let i = 0; i < n; i++) {
    pen.ink('accent', i % 2 ? 0.05 : -0.2);
    const k = inset + (i % 2 ? 0.02 : 0.1);
    pen.box(s, h - k - y, w - k * 2, x0 + (i + 0.5) * s, y, 0, { skip: 'yxX', bevel: i % 2 ? Math.min(0.12, s * 0.4) : 0 });
  }
}

/** Black slots across a wall that faces +z. */
export function slots(pen: Pen, x: number, y: number, w: number, h: number, n: number, upright = false): void {
  pen.ink('main', -0.12);
  pen.box(w + 0.3, h + 0.3, 0.1, x, y - 0.15, 0.03, { skip: 'z', bevel: 0.05 });
  pen.ink('accent', -0.5);
  pen.one(() => {
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const [a, b, c, d]: V2[] = upright
        ? [[x + (t - 0.5) * w - (w / n) * 0.3, y], [x + (t - 0.5) * w + (w / n) * 0.3, y], [x + (t - 0.5) * w + (w / n) * 0.3, y + h], [x + (t - 0.5) * w - (w / n) * 0.3, y + h]]
        : [[x - w / 2, y + t * h - (h / n) * 0.3], [x + w / 2, y + t * h - (h / n) * 0.3], [x + w / 2, y + t * h + (h / n) * 0.3], [x - w / 2, y + t * h + (h / n) * 0.3]];
      pen.quad([a[0], a[1], 0.095], [b[0], b[1], 0.095], [c[0], c[1], 0.095], [d[0], d[1], 0.095]);
    }
  });
}

/** Sand gathered on a flat top: always banked against a side, thinning out towards the middle. */
export function dusting(pen: Pen, w: number, d: number, y: number, rnd: Rnd, amount = 1): void {
  if (w < 0.8 || d < 0.8) return;
  pen.ink('ground');
  const long = Math.max(w, d), wide = Math.min(w, d), n = Math.max(1, Math.round((long / 7) * amount));
  for (let i = 0; i < n; i++) {
    const l = Math.min(long * 0.8, between(rnd, 3, 8)), x = (rnd() - 0.5) * (long - l), deep = Math.min(3.2, wide * between(rnd, 0.2, 0.42)), side = rnd() < 0.5 ? 1 : -1, out: V2[] = [[-l / 2, 0], [l / 2, 0]], m = 6;
    for (let k = m - 1; k > 0; k--) out.push([-l / 2 + (l * k) / m + (rnd() - 0.5) * 0.4, deep * Math.sin((Math.PI * k) / m) * between(rnd, 0.65, 1.1)]);
    pen.at(0, y + 0.02 + i * 0.003, 0, () => pen.at(x, 0, (side * wide) / 2, () => pen.shape(out), side > 0 ? 0 : Math.PI, -Math.PI / 2), w >= d ? 0 : Math.PI / 2);
  }
}

/** A low cone of sand, its slope gentle enough to print without a line round its foot. */
export function heap(pen: Pen, w: number, d: number, h: number, rnd: Rnd): void {
  const n = 12, rim = Array.from({ length: n }, (_, i): V3 => { const a = (i / n) * Math.PI * 2, r = between(rnd, 0.42, 0.54); return [Math.cos(a) * r * w, -0.03, -Math.sin(a) * r * d]; });
  const top: V3 = [between(rnd, -0.1, 0.1) * w, h, between(rnd, -0.1, 0.1) * d];
  pen.one(() => { for (let i = 0; i < n; i++) pen.fan([rim[i], rim[(i + 1) % n], top]); });
}

/** Sinks a thing into the desert: sand banked against every side that stands on something. */
export const sunk = (look: Look, high = 0.75): Look => (pen, box: LookContext) => {
  look(pen, box);
  const { w, h, d, rnd } = box, top = Math.min(high, h * 0.3);
  pen.ink('ground');
  for (const [l, x, z] of [[w, 0, d / 2], [w, 0, -d / 2], [d, w / 2, 0], [d, -w / 2, 0]]) {
    for (let at = -l / 2 + rnd() * 1.5; at < l / 2; at += between(rnd, 2, 6)) {
      const px = x || at, pz = x ? at : z;
      if (rnd() < 0.2 || !box.occupied(px * 1.02, -0.3, pz * 1.02) || box.occupied(px * 1.05 + Math.sign(x) * 0.4, 0.4, pz * 1.05 + Math.sign(z) * 0.4)) continue;
      const tall = top * between(rnd, 0.45, 1), t = tall * between(rnd, 6, 7.5), s = Math.max(t, between(rnd, 5, 10));
      pen.at(px, 0, pz, () => heap(pen, x ? t : s, x ? s : t, tall, rnd));
    }
  }
};
