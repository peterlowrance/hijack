import { lattice, plating, sides } from '../shapes';
import type { Pen } from '../pen';
import type { Look } from '../types';
import { black, golds, walls } from './deck';

// Buildings that stand on the decks.

/** The sun comes from +z, so only that side of anything is gold, and it is always lit. */
const SUNNY = 0;

/**
 * Stairhouse or gatehouse, straight from the concept: tall panels, a black slot
 * under a heavy crown, and the sunny side in gold.
 */
export const tower: Look = (pen, { w, h, d, rnd }) => {
  const foot = 0.45, crown = Math.min(1.5, h * 0.17), slot = Math.min(1.1, h * 0.13), body = h - foot - crown - slot, post = Math.min(0.6, Math.min(w, d) * 0.12);
  sides(pen, w - 0.12, d - 0.12, (l, side) => {
    const gold = side === SUNNY;
    pen.ink(gold ? 'accent' : 'main');
    pen.at(0, foot, 0, () => plating(pen, l, body, body > 5 ? [body * 0.62, body] : [body], gold ? golds(rnd) : walls(rnd), rnd, 4, 3));
    // Slot: a black band with brackets holding the crown over it
    pen.ink('main', black(side));
    pen.quad([-l / 2, foot + body, 0], [l / 2, foot + body, 0], [l / 2, h - crown, 0], [-l / 2, h - crown, 0]);
    pen.ink(gold ? 'accent' : 'main', gold ? -0.16 : -0.04);
    pen.one(() => { const n = Math.max(2, Math.round(l / 1.5)); for (let i = 0; i < n; i++) pen.box(0.26, slot, 0.13, -l / 2 + (l * (i + 0.5)) / n, h - crown - slot, 0.02, { skip: 'zyY' }); });
    // Service channel with a pipe in it, off centre
    if (l > 4.5) {
      const x = l * (side % 2 ? -0.24 : 0.27);
      pen.ink('main', black(side));
      pen.quad([x - 0.36, foot, 0.012], [x + 0.36, foot, 0.012], [x + 0.36, foot + body, 0.012], [x - 0.36, foot + body, 0.012]);
      pen.ink('main', -0.08);
      pen.box(0.16, body, 0.08, x + 0.1, foot, 0.03, { skip: 'zyY' });
    }
    if (l > 6.5 && side !== 2) hatchway(pen, -l * 0.14);
    else if (l > 3.2 && body > 3) { const s = Math.min(1.5, l * 0.3); pen.quad([-s * 1.1, foot + body * 0.55, 0.02], [s * 0.1, foot + body * 0.55, 0.02], [s * 0.1, foot + body * 0.55 + s, 0.02], [-s * 1.1, foot + body * 0.55 + s, 0.02], pen.atlas.cell('vent')); }
  });
  pen.ink('main', -0.24);
  pen.box(w, foot, d, 0, 0, 0, { skip: 'yY', bevel: 0.06 });
  pen.ink('main', 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) pen.box(post, h - crown - foot, post, x * (w - post) / 2, foot, z * (d - post) / 2, { skip: 'yY', bevel: 0.08 });
  // Crown, then a flat roof that is clearly somewhere to stand
  pen.ink('main', 0.1);
  pen.box(w + 0.2, crown, d + 0.2, 0, h - crown, 0, { bevel: 0.14, skip: 'Y' });
  pen.ink('accent', 0);
  pen.box(w - 0.3, crown * 0.42, 0.1, 0, h - crown * 0.72, d / 2 + 0.09, { skip: 'z' });
  pen.ink('main', 0.05);
  pen.quad([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]);
  pen.ink('main', -0.2);
  for (const [a, b, c, e] of [[w - 0.5, 0.14, 0, d / 2 - 0.5], [w - 0.5, 0.14, 0, -d / 2 + 0.5], [0.14, d - 1, w / 2 - 0.5, 0], [0.14, d - 1, -w / 2 + 0.5, 0]]) pen.box(a, 0.03, b, c, h, e, { skip: 'y' });
};

/** A shut service door. Dark and flat, so nobody mistakes it for the lit exits. */
function hatchway(pen: Pen, x: number): void {
  pen.ink('main', 0.12);
  pen.box(1.7, 2.75, 0.12, x, 0, 0.05, { skip: 'zy', bevel: 0.05 });
  pen.ink('main', -0.5);
  pen.quad([x - 0.62, 0.05, 0.115], [x + 0.62, 0.05, 0.115], [x + 0.62, 2.5, 0.115], [x - 0.62, 2.5, 0.115]);
  pen.ink('main', -0.22);
  pen.box(0.08, 2.4, 0.03, x, 0.05, 0.115, { skip: 'zyY' });
}

/** Plant housing used as a step: louvres below, one clean bright lip on top. */
export const platform: Look = (pen, { w, h, d, rnd }) => {
  const lip = Math.min(0.3, h * 0.14), foot = 0.22;
  sides(pen, w - 0.1, d - 0.1, (l, side) => {
    pen.at(0, foot, 0, () => plating(pen, l, h - foot - lip, h > 4 ? [h * 0.5, h] : [h], walls(rnd), rnd, 3.2, 3));
    const n = Math.max(1, Math.floor(l / 2.6)), s = Math.min(1.5, (l / n) * 0.62, h * 0.46);
    for (let i = 0; i < n; i++) {
      if (n > 1 && rnd() < 0.35) continue;
      const x = -l / 2 + (l * (i + 0.5)) / n, y = foot + 0.25;
      pen.quad([x - s / 2, y, 0.02], [x + s / 2, y, 0.02], [x + s / 2, y + s * 0.75, 0.02], [x - s / 2, y + s * 0.75, 0.02], pen.atlas.cell('vent'));
    }
    pen.ink('main', black(side));
    pen.quad([-l / 2, h - lip - 0.16, 0.03], [l / 2, h - lip - 0.16, 0.03], [l / 2, h - lip, 0.03], [-l / 2, h - lip, 0.03]);
  });
  pen.ink('main', -0.24);
  pen.box(w, foot, d, 0, 0, 0, { skip: 'yY' });
  for (const x of [-1, 1]) for (const z of [-1, 1]) pen.box(0.18, h - lip, 0.18, x * (w / 2 - 0.09), 0, z * (d / 2 - 0.09), { skip: 'yY' });
  pen.ink('main', 0.22);
  pen.box(w + 0.08, lip, d + 0.08, 0, h - lip, 0, { bevel: 0.07 });
};

/** Lightning rod as thick as a titan: ribbed insulators round a core, gold bands, a long needle on top. */
export const rod: Look = (pen, { w, h, d }) => {
  pen.ink('main', -0.2);
  pen.box(w, 1, d, 0, 0, 0, { skip: 'y', bevel: 0.12 });
  pen.ink('main', -0.42);
  pen.box(w * 0.86, h - 1.6, d * 0.86, 0, 0.8, 0, { skip: 'yY' });
  const n = Math.round((h - 2.6) / 0.95);
  for (let i = 0; i < n; i++) {
    const y = 1.25 + ((h - 2.6) * i) / n, gold = i % 5 === 4;
    pen.ink(gold ? 'accent' : 'main', gold ? 0.05 : 0.08);
    pen.box(w, 0.6, d, 0, y, 0, { bevel: 0.2 });
  }
  pen.ink('main', -0.12);
  pen.box(w, 1.1, d, 0, h - 1.1, 0, { bevel: 0.16 });
  pen.ink('main', -0.3);
  pen.at(0, h, 0, () => { pen.lathe([[0.6, 0], [0.42, 0.9], [0.2, 1.2], [0.12, 5], [0.02, 8]], 8); });
  pen.ink('accent', 0);
  pen.at(0, h + 2.4, 0, () => pen.lathe([[0.3, 0], [0.42, 0.2], [0.3, 0.4]], 8));
};

/** Masts, whips and one small dish on a roof. Stands anywhere: nothing thick below head height. */
export const antenna = (pen: Pen, { rnd }: { rnd: () => number }): void => {
  const tall = 8 + rnd() * 5;
  pen.ink('main', -0.34);
  pen.box(1.1, 0.16, 1.1, 0, 0, 0, { skip: 'y' });
  lattice(pen, [0, 0.1, 0], [0, tall * 0.5, 0], 0.5, 0.32, 5, 0.09);
  pen.lathe([[0.12, tall * 0.5], [0.09, tall * 0.8], [0.02, tall]], 6, false);
  pen.ink('accent', 0);
  pen.box(0.5, 0.35, 0.5, 0, tall * 0.5, 0, { bevel: 0.08 });
  pen.ink('main', -0.4);
  for (const [x, z, k] of [[0.9, 0.5, 0.62], [-0.7, 0.8, 0.42], [-0.9, -0.6, 0.75]]) {
    pen.at(x, 0, z, () => pen.lathe([[0.07, 0], [0.05, tall * k * 0.6], [0.015, tall * k]], 5, false));
  }
  for (const y of [0.62, 0.7]) pen.box(1.8 - y, 0.07, 0.07, 0, tall * y, 0);
  pen.at(0.2, tall * 0.42, 0.25, () => { pen.ink('main', 0.12); pen.lathe([[0.1, 0], [0.5, 0.14], [0.72, 0.4]], 10, false); pen.ink('main', -0.3); pen.lathe([[0.72, 0.4], [0.4, 0.2], [0.05, 0.1]], 10, false); }, 0.6, 1.15);
};

/** Pennant on a mast. All of them stream the same way. */
export const flag = (pen: Pen, { rnd }: { rnd: () => number }): void => {
  pen.ink('main', -0.3);
  pen.box(0.5, 0.2, 0.5, 0, 0, 0, { skip: 'y' });
  pen.lathe([[0.09, 0], [0.07, 7], [0.05, 10.4]], 6, false);
  pen.ink('accent', 0.1);
  pen.at(0, 10.4, 0, () => pen.lathe([[0.02, 0], [0.14, 0.14], [0.02, 0.32]], 6, false));
  const n = 9, long = 4.6, phase = rnd() * 6;
  const at = (i: number, side: number): readonly [number, number, number] => {
    const t = i / n, half = 0.85 * (1 - t * 0.72);
    return [0.08 + long * t, 9.2 - t * t * 0.9 + side * half, Math.sin(phase + t * 7) * 0.42 * t];
  };
  for (const face of [1, -1]) pen.one(() => {
    for (let i = 0; i < n; i++) for (const [a, b] of [[-1, 0], [0, 1]]) {
      pen.ink('accent', a ? -0.05 : 0.12);
      if (face > 0) pen.quad(at(i, a), at(i + 1, a), at(i + 1, b), at(i, b)); else pen.quad(at(i + 1, a), at(i, a), at(i, b), at(i + 1, b));
    }
  });
};
