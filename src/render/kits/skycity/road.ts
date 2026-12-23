import type { Pen } from '../pen';
import { cable } from '../shapes';
import type { Look } from '../types';
import { torn } from './deck';

// The Expressway once its middle has gone.

/** Arrows lying on a floor at y 0, one behind the other along -z. */
function arrows(pen: Pen, from: number, to: number, s: number, step: number): void {
  pen.at(0, 0, 0, () => pen.one(() => { for (let y = from; y <= to + 0.01; y += step) pen.shape([[-s, y - s * 0.75], [-s, y - s * 0.05], [0, y + s * 0.75], [s, y - s * 0.05], [s, y - s * 0.75], [0, y + s * 0.05]]); }), 0, -Math.PI / 2);
}

/** Road that has folded down but still hangs on at one side: a bank to walk up. `way` is where along z it still hangs on. The arena's own paint lies on it. */
export const bank = (way: 1 | -1): Look => (pen, { w, h, d, rnd }) => {
  const a = w / 2 + 0.02, b = d / 2 + 0.02, hazard = pen.atlas.cell('hazard');
  pen.ink('ground');
  pen.as(1, () => pen.quad([-a, h, b], [a, h, b], [a, h, -b], [-a, h, -b]));
  pen.ink('main', -0.34);
  pen.quad([-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2]);
  for (let side = 0; side < 4; side++) {
    const l = side % 2 ? d : w, half = (side % 2 ? w : d) / 2;
    pen.at(0, 0, 0, () => pen.at(0, 0, half, () => torn(pen, l, h, rnd)), side * (Math.PI / 2));
  }
  // The drop is marked down both sides, and arrows show the way up
  const n = Math.round(d / 2.5);
  pen.ink('accent');
  for (const s of [1, -1]) pen.at(s * (w / 2 - 0.36), h + 0.018, 0, () => pen.one(() => { for (let i = 0; i < n; i++) { const p = -d / 2 + (d * i) / n, q = p + d / n; pen.quad([p, 0, 0.3], [q, 0, 0.3], [q, 0, -0.3], [p, 0, -0.3], hazard); } }), Math.PI / 2);
  for (const x of [-w / 4, w / 4]) pen.at(x, h + 0.02, 0, () => {
    pen.ink('accent', 0.05);
    arrows(pen, -d / 2 + 1.8, d / 2 - 1.6, 1.3, 2.2);
  }, way > 0 ? Math.PI : 0);
};

/** The sign over the road: a walk along the top, and boards on both sides that say where to go. Runs along z, and -z is up once it has fallen. */
export const gantry: Look = (pen, { w, h, d, rnd }) => {
  const boards = 4, long = 5.2, y0 = -1.35, y1 = h + 0.3, m = Math.round(d / 3);
  pen.ink('main');
  pen.tiled([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2], 2.4, () => pen.atlas.cell(`deck${Math.floor(rnd() * 3)}`), rnd);
  pen.at(0, h + 0.02, 0, () => { pen.ink('accent', 0.1); arrows(pen, -d / 2 + 1.5, d / 2 - 1.5, 0.85, 2.3); });
  pen.ink('main', -0.3);
  pen.quad([-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2]);
  for (const s of [0, Math.PI]) pen.at(0, 0, 0, () => pen.at(0, 0, d / 2, () => { pen.ink('main', -0.1); pen.quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0]); }), s);
  for (const s of [1, -1]) {
    pen.ink('main', 0.22);
    pen.box(0.2, h + 0.16, d, s * (w / 2 - 0.02), 0, 0, { bevel: 0.05 });
    pen.ink('lamp');
    pen.box(0.06, 0.1, d - 0.4, s * (w / 2 - 0.12), h + 0.1, 0);
  }
  // Truss below
  pen.ink('main', -0.36);
  pen.one(() => {
    pen.box(0.2, 0.14, d - 1, 0, -1.2, 0);
    for (let i = 0; i < m; i++) { const a = -d / 2 + 0.5 + ((d - 1) * i) / m, b = a + (d - 1) / m; pen.bar([0, -0.05, i % 2 ? a : b], [0, -1.1, i % 2 ? b : a], 0.12); }
  });
  for (const side of [1, -1]) for (let i = 0; i < boards; i++) {
    const z = -d / 2 + (d * (i + 0.5)) / boards, gold = i % 2 === 0;
    pen.at(side * (w / 2 + 0.2), 0, z, () => {
      pen.ink('main', 0.3);
      pen.box(long, y1 - y0, 0.16, 0, y0, 0, { bevel: 0.05 });
      // Half of them never see the sun, and still have to be gold
      pen.ink(gold ? 'accent' : 'main', gold ? 0.3 : -0.3);
      pen.quad([-long / 2 + 0.12, y0 + 0.12, 0.09], [long / 2 - 0.12, y0 + 0.12, 0.09], [long / 2 - 0.12, y1 - 0.12, 0.09], [-long / 2 + 0.12, y1 - 0.12, 0.09]);
      // They point along the walk, up to the pier
      const cy = (y0 + y1) / 2, k = 0.7, arrow = (x: number, t: number, z1: number): void => pen.shape([[x - side * (0.66 - t), cy + k - t * 0.6], [x - side * (0.05 + t * 0.6), cy + k - t * 0.6], [x + side * (0.68 - t * 1.4), cy], [x - side * (0.05 + t * 0.6), cy - k + t * 0.6], [x - side * (0.66 - t), cy - k + t * 0.6], [x + side * (0.04 + t * 0.4), cy]], z1);
      for (const x of [-1.5, 0, 1.5]) { pen.ink('main', -0.5); arrow(x, 0, 0.105); if (gold) continue; pen.ink('lamp'); arrow(x, 0.12, 0.12); }
    }, (side * Math.PI) / 2);
  }
};

/** Comes up out of the road where it ends: a short post with a light on it. People run straight through. */
export function bollard(pen: Pen): void {
  pen.ink('main', -0.44);
  pen.box(0.34, 0.12, 0.34, 0, 0, 0, { skip: 'y' });
  pen.ink('accent', 0.1);
  pen.box(0.22, 0.62, 0.22, 0, 0.1, 0, { skip: 'yY' });
  pen.ink('main', -0.44);
  pen.box(0.24, 0.16, 0.24, 0, 0.32, 0, { skip: 'yY' });
  pen.ink('lamp');
  pen.box(0.3, 0.22, 0.3, 0, 0.72, 0, { bevel: 0.06 });
}

/** What the middle of the road hangs from: two legs that come up out of the clouds and meet, in bands of gold, with lights on. It stands broadside to whoever comes along the road. Its foot is at y 0 and the road on its -z side. */
export const PYLON = { high: 50, deep: 40, legs: 13 };
export function pylon(pen: Pen): void {
  const { high, deep, legs } = PYLON, at = (y: number): number => (legs / 2) * Math.min(1, 1.1 - y / (high * 1.06));
  for (const s of [1, -1]) {
    pen.ink('main', -0.12);
    pen.between([0, -deep, s * at(-deep)], [0, 0, s * at(0)], (l) => pen.box(4, l, 4, 0, 0, 0, { skip: 'yY', bevel: 0.4 }));
    // In bands, or nobody could tell from afar that it is one tall thing and not another house
    for (let i = 0; i < 6; i++) { const y0 = (high * i) / 6, y1 = (high * (i + 1)) / 6, w = 3.8 - i * 0.25; pen.ink(i % 2 ? 'accent' : 'main', i % 2 ? 0.1 : 0.34); pen.between([0, y0, s * at(y0)], [0, y1, s * at(y1)], (l) => pen.box(w, l, w, 0, 0, 0, { skip: 'yY', bevel: 0.35 })); }
  }
  pen.ink('main', -0.34);
  for (const y of [-3, 13, 27]) pen.box(2.4, 2.2, at(y) * 2, 0, y, 0, { skip: 'zZ', bevel: 0.2 });
  pen.box(5, 4.4, 5, 0, high - 1.6, 0, { bevel: 0.6 });
  pen.ink('lamp');
  pen.box(1.8, 1.5, 1.8, 0, high + 2.8, 0, { bevel: 0.3 });
  for (const y of [13, 27]) for (const s of [1, -1]) pen.box(0.1, 0.5, at(y) * 2 - 5, s * 1.25, y + 0.8, 0);
}
/** One of the ropes the road hangs on, from the top of the pylon to a point `x` along the road and `out` metres from it. */
export const stay = (x: number, out: number) => (pen: Pen): void => {
  pen.ink('main', -0.42);
  cable(pen, [0, PYLON.high - 0.6, -2], [x, 0.1, -out], 0.9, 0.22, 6);
};
