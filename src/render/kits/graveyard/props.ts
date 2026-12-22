import { cable, drift } from '../shapes';
import type { Prop, V2, V3 } from '../types';
import { between, plated } from './steel';

// Dressing without collision. Nothing here is thicker than a pole at body height.

/** A titan's blade left standing, thin enough to brush past. */
export const sword: Prop = (pen, { rnd }) => {
  pen.at(0, -0.3, 0, () => {
    const h = 6.2, out: V2[] = [[-0.3, 0], [0.3, 0], [0.34, h * 0.4], [0.46, h * 0.44], [0.36, h * 0.5], [0.44, h], [-0.44, h], [-0.38, h * 0.3]];
    pen.ink('main', 0.16);
    pen.slab(out, -0.08, 0.08, true);
    pen.ink('main', -0.45);
    for (const s of [0.085, -0.085]) pen.at(0, 0, 0, () => pen.shape([[-0.09, 0], [0.09, 0], [0.09, h - 0.5], [-0.09, h - 0.5]], 0.085), s > 0 ? 0 : Math.PI);
    pen.ink('main', -0.1);
    pen.slab([[-1.5, h - 0.35], [-1.1, h], [1.1, h], [1.5, h - 0.35], [1.25, h + 0.42], [-1.25, h + 0.42]], -0.2, 0.2, true);
    pen.ink('accent', 0);
    for (let i = 0; i < 5; i++) pen.cyl(i % 2 ? 0.17 : 0.14, 0.32, 0, h + 0.42 + i * 0.32, 0, 7);
    pen.ink('main', 0.02);
    pen.at(0, h + 2, 0, () => pen.lathe([[0.16, 0], [0.32, 0.16], [0.32, 0.38], [0.1, 0.55]], 8));
  }, 0, 0.14, 0.1);
  // A torn pennant tied under the guard
  pen.ink('main', -0.24);
  pen.at(0.3, 5.1, -0.75, () => { for (const turn of [0, Math.PI]) pen.at(0, 0, 0, () => pen.shape([[0, 0], [turn ? -1.5 : 1.5, -0.35], [turn ? -1.2 : 1.2, -0.7], [turn ? -1.9 : 1.9, -1.1], [0, -0.75]], turn ? 0.01 : 0), turn); }, 0.4);
  pen.ink('ground');
  drift(pen, 2.6, 2, 0.35, rnd);
};

/** What is left of something small: thin ribs in two rows, a back and a mask that stares up. */
export const bones: Prop = (pen, { rnd }) => {
  for (let i = 0; i < 6; i++) {
    const x = -2.6 + i * 1.05, tall = 2.3 * Math.sin(0.7 + i * 0.33) + 0.25;
    for (const s of [-1, 1]) {
      if (rnd() < 0.15) continue;
      const pts: V3[] = [];
      for (let k = 0; k <= 5; k++) { const a = (k / 5) * 2.1; pts.push([x - k * 0.05, Math.sin(a) * tall - 0.1, s * (1.35 - Math.cos(a) * 0.95)]); }
      pen.ink('main', i % 2 ? -0.04 : -0.16);
      pen.tube(pts, 0.11, 5);
    }
    pen.ink('main', -0.2);
    pen.box(0.7, 0.22, 0.5, x, -0.02, 0, { bevel: 0.08, skip: 'y' });
  }
  pen.at(4.1, -0.12, 0.2, () => {
    plated(pen, 1.5, 0.48, 1.4, 0, 0, 0, rnd, { bevel: 0.16, rooted: true });
    pen.ink('main', -0.5);
    for (const z of [-0.32, 0.32]) pen.at(-0.1, 0.48, z, () => pen.lathe([[0.22, 0], [0.2, 0.02]], 10));
  }, 0.5);
  pen.ink('ground');
  pen.at(1, 0, 1.6, () => drift(pen, 4.5, 2.2, 0.32, rnd));
  pen.at(-2, 0, -1.5, () => drift(pen, 3.6, 1.8, 0.28, rnd));
};

/** Somebody's colours on a bent pole. The cloth starts above head height. */
export const banner: Prop = (pen, { rnd }) => {
  pen.ink('main', -0.34);
  pen.tube([[0, 0, 0], [0.05, 3.4, 0], [0.35, 7.2, 0]], 0.09, 6);
  pen.bar([-0.1, 6.7, 0], [2.9, 6.5, 0], 0.1);
  const out: V2[] = [[0.3, 6.62]], n = 9;
  for (let k = 0; k <= n; k++) out.push([0.25 + (2.55 * k) / n, 3.1 + (k % 2 ? between(rnd, 0.4, 1.3) : between(rnd, -0.3, 0.3)) + k * 0.12]);
  out.push([2.8, 6.45]);
  for (const turn of [0, 1]) {
    const flip = (p: V2): V2 => (turn ? [-p[0], p[1]] : p);
    pen.at(0, 0, 0, () => {
      pen.ink('main', -0.12);
      pen.shape(out.map(flip), 0.01);
      // A pale broken ring: the mark of whoever fell here
      pen.ink('main', 0.26);
      const [cx, cy] = flip([1.5, 5.2]);
      for (let i = 0; i < 9; i++) if (i !== 2) { const a = (i / 9) * 6.283, b = a + 0.62; pen.shape([[cx + Math.cos(a) * 0.5, cy + Math.sin(a) * 0.5], [cx + Math.cos(a) * 0.82, cy + Math.sin(a) * 0.82], [cx + Math.cos(b) * 0.82, cy + Math.sin(b) * 0.82], [cx + Math.cos(b) * 0.5, cy + Math.sin(b) * 0.5]], 0.02); }
    }, turn * Math.PI);
  }
};

/** Cables torn out by the root, springing up and falling back round the point they are placed at. */
export const cables: Prop = (pen, { rnd }) => {
  pen.ink('main', -0.3);
  pen.lathe([[0.55, 0], [0.55, 0.16], [0.4, 0.22]], 10);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283 + rnd() * 0.5, l = between(rnd, 1.6, 3.6), up = between(rnd, 0.7, 2.2), c = Math.cos(a), s = Math.sin(a), pts: V3[] = [];
    for (let k = 0; k <= 7; k++) { const t = k / 7; pts.push([c * (0.2 + l * t), 0.12 + Math.sin(Math.PI * Math.min(1, t * 1.12)) * up, s * (0.2 + l * t)]); }
    pen.ink('accent', i % 2 ? 0.08 : -0.2);
    pen.tube(pts, 0.08, 5);
  }
  pen.ink('accent', -0.2);
  cable(pen, [0, 0.2, 0], [4.2, 0.08, 1.2], -0.3, 0.07, 6);
};
