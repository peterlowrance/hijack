import { container, type Weather } from '../industrial';
import { cable } from '../shapes';
import type { Pen } from '../pen';
import type { Look, V3 } from '../types';
import { arrows, edges } from './slipship';

// Containers lashed together into towers and loads. What will lie on its side in the end has arrows up both of its broad faces.

const BARE: Weather = { top() {}, under() {}, foot() {} }, box = container(BARE);
const LEVEL = 2.75;
/** Picks bare pale metal every time, which shows best against the sky. */
const pale = (): number => 0.9;

/** Containers have no bottom of their own; these are seen from below. */
const under = (pen: Pen, w: number, d: number): void => { pen.ink('main', -0.42); pen.box(w - 0.1, 0.06, d - 0.1, 0, 0, 0, { skip: 'Y' }); };

/** A tower of containers one on top of the other. It falls as one, and its broad side is then a ramp. */
export const tower: Look = (pen, ctx) => {
  const { w, h, d } = ctx, n = Math.round(h / LEVEL), each = h / n;
  for (let i = 0; i < n; i++) pen.at(0, i * each, 0, () => box(pen, { ...ctx, h: each }));
  for (const s of [0, Math.PI]) pen.at(0, 0, 0, () => {
    const z = d / 2;
    edges(pen, w, 0, h, z);
    arrows(pen, each * 0.35, h, 1.5, each * 2, z, 0.7);
  }, s);
  under(pen, w, d);
  // On the narrow sides a line of light and arrows as well: from beside it, and after it has fallen, they say which way is up.
  for (const s of [1, -1]) pen.at(0, 0, 0, () => {
    edges(pen, d, 0, h, w / 2 + 0.02);
    pen.ink('main', -0.42);
    pen.box(d * 0.62, h - 0.5, 0.06, 0, 0.25, w / 2, { skip: 'z' });
    arrows(pen, each * 0.4, h, 0.62, each * 1.5, w / 2 + 0.03, 0.4);
  }, (s * Math.PI) / 2);
};

/** Four containers in one sling: what stands upright after the fall, a step on the way. */
export const bundle: Look = (pen, ctx) => {
  const { w, h, d } = ctx;
  for (let i = 0; i < 2; i++) for (const s of [-1, 1]) pen.at(0, (i * h) / 2, (s * d) / 4, () => box(pen, { ...ctx, h: h / 2, d: d / 2, rnd: pale }));
  under(pen, w, d);
  pen.ink('main', 0.4);
  for (const x of [-w * 0.28, w * 0.28]) { pen.box(0.34, h + 0.06, d + 0.12, x, 0, 0, { skip: 'yY' }); pen.box(0.34, 0.06, d + 0.12, x, h, 0, { skip: 'y' }); }
  const stripes = pen.atlas.cell('hazard');
  for (const z of [-1, 1]) pen.at(0, h + 0.02, z * (d / 2 - 0.3), () => { for (const x of [-w / 4, w / 4]) pen.quad([x - w / 4, -0.3, 0], [x + w / 4, -0.3, 0], [x + w / 4, 0.3, 0], [x - w / 4, 0.3, 0], stripes); }, 0, -Math.PI / 2);
};

/** A steel gangway: grated both ways up, with girders along its edges. Drawn standing on its end. */
export const gangway: Look = (pen, { w, h, d }) => {
  const n = Math.round(h / 1.5), grate = pen.atlas.cell('grate');
  pen.ink('main', -0.26);
  pen.box(w, h, d, 0, 0, 0, { skip: 'zZ' });
  for (const s of [0, Math.PI]) pen.at(0, 0, 0, () => {
    pen.ink('main');
    pen.one(() => { for (let i = 0; i < n; i++) pen.quad([-w / 2, (h * i) / n, d / 2], [w / 2, (h * i) / n, d / 2], [w / 2, (h * (i + 1)) / n, d / 2], [-w / 2, (h * (i + 1)) / n, d / 2], grate); });
    edges(pen, w, 0, h, d / 2);
    arrows(pen, 1.2, h, 1.1, 4.6, d / 2 + 0.01, 0.6);
  }, s);
};

/** Slings from a hook at the origin down to a beam `half` to each side along x, `low` below it, and round the load under that. `count` of the four still hold. */
export function slings(pen: Pen, half: number, low: number, count: number): void {
  pen.ink('main', -0.4);
  pen.box(1.1, 1.7, 0.8, 0, -0.6, 0, { bevel: 0.2 });
  const ends: V3[] = [[-half, -low, -1.7], [half, -low, 1.7], [-half, -low, 1.7], [half, -low, -1.7]];
  ends.forEach((e, i) => {
    if (i < count) cable(pen, [0, -0.4, 0], e, 0, 0.1, 1);
    // One that has snapped hangs down and curls.
    else pen.tube([[0, -0.4, 0], [e[0] * 0.1, -low * 0.6, e[2] * 0.2], [e[0] * 0.16, -low * 1.1, e[2] * 0.5], [e[0] * 0.28, -low * 1.25, e[2] * 0.3]], 0.1, 4);
  });
}
