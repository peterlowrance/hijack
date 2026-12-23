import { bandOf, runBand } from '../industrial';
import { plating, railing, sides } from '../shapes';
import type { Pen } from '../pen';
import type { Look, V2, V3 } from '../types';
import { crackAlong } from './floes';
import { deckhouse, mast } from './ships';

// The ship that comes in through the gate: dark below, with slashes at the bow and a band along each side to run on.

type Rnd = () => number;
const LIP = 0.45;

/** One flank facing +z. The band to run along is as wide as on any wall, from `x0` to `x1`. */
function side(pen: Pen, w: number, h: number, x0: number, x1: number, rnd: Rnd, bare = 'plate'): void {
  const band = bandOf(h), over = h - LIP - band.high;
  plating(pen, w, band.low, [band.low], () => `low${Math.floor(rnd() * 2)}`, rnd, 6, 2);
  pen.at(0, band.high, 0, () => plating(pen, w, over, [over], () => `plate${Math.floor(rnd() * 6)}`, rnd, 6, 2));
  for (const [a, b] of [[-w / 2, x0], [x1, w / 2]]) if (b - a > 0.1) pen.at((a + b) / 2, band.low, 0, () => plating(pen, b - a, band.high - band.low, [band.high - band.low], () => `${bare}${Math.floor(rnd() * 2)}`, rnd, 5, 2));
  if (x1 - x0 > 2) pen.at((x0 + x1) / 2, 0, 0, () => runBand(pen, x1 - x0, band, rnd));
}

/** Pale slashes across a plate: whatever wears them is coming towards you. */
function slashes(pen: Pen, x0: number, x1: number, y0: number, y1: number, wide: number): void {
  const lean = (y1 - y0) * 0.7;
  pen.ink('main', 0.44);
  for (let x = x0; x + lean + wide <= x1 + 0.01; x += wide * 2) pen.quad([x, y0, 0.03], [x + wide, y0, 0.03], [x + wide + lean, y1, 0.03], [x + lean, y1, 0.03]);
}

/** Steel deck: plates with seams, a bright edge all round, snow only where nobody walks. */
function deckOf(pen: Pen, w: number, d: number, h: number, rnd: Rnd): void {
  pen.ink('main', -0.26);
  pen.box(w + 0.16, LIP, d + 0.16, 0, h - LIP, 0, { skip: 'Yy' });
  pen.as(6100, () => pen.tiled([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2], 2.8, () => pen.atlas.cell(`plate${Math.floor(rnd() * 6)}`), rnd));
}

/** The long flat part. Its bow is at +x. */
export const icebreaker: Look = (pen, { w, h, d, rnd }) => {
  sides(pen, w, d, (l, k) => {
    if (l < 20) { side(pen, l, h, -l / 2, -l / 2, rnd); return; }
    // The bow is on the right of one flank and on the left of the other.
    const s = k === 0 ? 1 : -1;
    side(pen, l, h, s > 0 ? -l / 2 + 12 : -l / 2 + 1, s > 0 ? l / 2 - 1 : l / 2 - 12, rnd);
    pen.at(-s * (l / 2 - 6), 0, 0, () => { slashes(pen, -5, 5, 1.6, 4.9, 1.1); });
    pen.ink('main', -0.42);
    for (let x = -l / 2 + 4; x < l / 2; x += 8) pen.box(0.8, 0.35, 0.1, x, h - 1.15, 0.03, { skip: 'z' });
  });
  deckOf(pen, w, d, h, rnd);
  // Edge lines, and a ring to land on in the middle.
  pen.ink('main', 0.44);
  for (const z of [-1, 1]) pen.box(w, 0.05, 0.3, 0, h, z * (d / 2 - 0.2), { skip: 'y' });
  pen.ink('main', -0.42);
  const at = w / 2 - 13, n = 28, r = 3.6;
  pen.one(() => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, c = (t: number, q: number): V3 => [at + Math.cos(t) * q, h + 0.015, -Math.sin(t) * q]; pen.quad(c(a, r - 0.4), c(a, r), c(b, r), c(b, r - 0.4)); } });
  pen.one(() => { for (const [x, z, l, t] of [[-1, 0, 0.45, 3.4], [1, 0, 0.45, 3.4], [0, 0, 2, 0.45]]) pen.quad([at + x - l / 2, h + 0.015, z + t / 2], [at + x + l / 2, h + 0.015, z + t / 2], [at + x + l / 2, h + 0.015, z - t / 2], [at + x - l / 2, h + 0.015, z - t / 2]); });
  // Hatches, flat enough to run over, and rails where the bridge is.
  for (const x of [-w / 2 + 22, w / 2 - 22]) { pen.ink('main', -0.2); pen.box(3.4, 0.08, 4.2, x, h, 0, { skip: 'y' }); pen.ink('main', -0.36); pen.box(2.8, 0.1, 3.6, x, h, 0, { skip: 'y' }); }
  pen.ink('main', -0.34);
  for (const z of [-1, 1]) railing(pen, -w / 2, -w / 2 + 17, z * (d / 2 - 0.1), h, 1.1, 2.4);
};

/** A shark's face on one side of the bow, with the stem at the end that `stem` says. `u` runs back from there. */
function snarl(pen: Pen, l: number, stem: 1 | -1): void {
  const at = (u: number, y: number): V2 => [stem * (l / 2 - u), y], teeth = 7, back = l - 1.1;
  pen.ink('main', -0.5);
  pen.shape([at(0.35, 2.9), at(back, 3.3), at(back - 0.5, 2.5), at(0.35, 1.2)], 0.03);
  pen.shape([at(0.7, 4.75), at(3.6, 5.55), at(3.5, 4.75), at(2.5, 4.1), at(1.3, 4.05)], 0.03);
  // Lit, so that it bares its teeth in the shade as well.
  pen.ink('lamp');
  for (let i = 0; i < teeth; i++) {
    const a = 0.45 + ((back - 1) * i) / teeth, b = 0.45 + ((back - 1) * (i + 1)) / teeth, top = (u: number): number => 2.86 + (u / back) * 0.38, low = (u: number): number => 1.26 + (u / back) * 1.24, mid = (a + b) / 2, open = top(mid) - low(mid);
    pen.shape([at(a + 0.05, top(a)), at(b - 0.05, top(b)), at(mid, top(mid) - open * 0.46)], 0.045);
    pen.shape([at(a + 0.05, low(a) + 0.03), at(b - 0.05, low(b) + 0.03), at(mid, low(mid) + open * 0.4)], 0.045);
  }
  pen.shape([at(1.05, 4.7), at(3.3, 5.33), at(3.2, 4.8), at(2.4, 4.28), at(1.45, 4.24)], 0.045);
  pen.ink('main', -0.5);
  pen.shape([at(1.75, 4.88), at(2.25, 5.02), at(2.3, 4.45), at(1.9, 4.35)], 0.06);
}

/** The bow is a box on its corner: the two sides that face +x and +z part the ice. */
export const prow: Look = (pen, { w, h, d, rnd }) => {
  sides(pen, w, d, (l, k) => {
    side(pen, l, h, -l / 2, -l / 2, rnd, 'low');
    if (k < 2) snarl(pen, l, k ? -1 : 1);
  });
  deckOf(pen, w, d, h, rnd);
  pen.ink('main', 0.44);
  pen.box(w, 0.05, 0.3, 0, h, d / 2 - 0.2, { skip: 'y' });
  pen.box(0.3, 0.05, d, w / 2 - 0.2, h, 0, { skip: 'y' });
  // The stem, which does the breaking
  pen.ink('main', -0.44);
  pen.bar([w / 2, 0, d / 2], [w / 2, h - 0.1, d / 2], 0.6, 0.6, true);
};

/** The bridge, with everything on its roof that makes a ship out of a box: wings, lights, a mast and a funnel. Looks towards +x. */
export const bridge: Look = (pen, box) => {
  const { w, h, d } = box;
  deckhouse(pen, box);
  pen.ink('main', -0.2);
  for (const z of [-1, 1]) pen.box(2.4, 0.3, 1.7, w / 2 - 1.4, h * 0.5, z * (d / 2 + 0.8), {});
  pen.at(w / 2 - 1.6, h, 0, () => mast(pen, 8.5), Math.PI / 2);
  pen.at(-w / 2 + 1.9, h, 0, () => {
    pen.ink('main', -0.1);
    pen.lathe([[1.5, 0], [1.3, 3.2]], 12);
    pen.ink('main', 0.42);
    pen.lathe([[1.42, 1.5], [1.4, 2.3]], 12, false);
    pen.ink('main', -0.46);
    pen.at(0, 3.2, 0, () => pen.lathe([[1.42, 0], [1.42, 0.7]], 12));
  });
  for (const z of [-2.6, -1.3, 1.3, 2.6]) pen.at(w / 2 - 0.1, h + 0.75, z, () => {
    pen.ink('main', -0.4);
    pen.lathe([[0.3, -0.5], [0.52, 0]], 10);
    pen.ink('lamp');
    pen.lathe([[0.44, 0.02], [0.42, 0.05]], 10);
  }, 0, 0, -Math.PI / 2);
};

/** Ice that was pushed up into a ramp: lies along z, worn smooth in the middle, with broken blocks for kerbs. */
export const heaved: Look = (pen, { w, h, d, rnd }) => {
  const n = Math.max(3, Math.round(d / 2.6)), at = (i: number): number => d / 2 - (d * i) / n;
  let bend = 0;
  for (let i = 0; i < n; i++) {
    const z0 = at(i), z1 = at(i + 1), next = i === n - 1 ? 0 : (rnd() - 0.5) * 0.9, from = bend;
    // Plates of the floor, one behind the other, with a lit step between them.
    pen.as(6200 + (i % 2), () => pen.tiled([-w / 2, h, z0 + from], [w / 2, h, z0 - from], [w / 2, h, z1 - next], [-w / 2, h, z1 + next], 2.4, () => pen.atlas.cell(`ice${2 + Math.floor(rnd() * 2)}`), rnd));
    if (i) { pen.ink('main', -0.42); pen.as(6203, () => pen.quad([-w / 2, h + 0.012, z0 + from + 0.09], [w / 2, h + 0.012, z0 - from + 0.09], [w / 2, h + 0.012, z0 - from - 0.06], [-w / 2, h + 0.012, z0 + from - 0.06])); }
    bend = next;
  }
  pen.ink('main', -0.12);
  pen.box(w, h, d, 0, 0, 0, { skip: 'Y' });
  for (const s of [-1, 1]) for (let z = -d / 2 + 0.6; z < d / 2 - 0.4;) {
    const l = 1 + rnd() * 1.7, tall = 0.7 + rnd() * 0.8;
    pen.ink('main', [0.4, 0.16, -0.06][Math.floor(rnd() * 3)]);
    pen.at(s * (w / 2 + 0.25), h - tall + 0.25 + rnd() * 0.2, z + l / 2, () => pen.box(0.9 + rnd() * 0.5, tall, l * 0.95, 0, 0, 0, { bevel: 0.16 }), (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.4, -s * rnd() * 0.5);
    z += l * 0.85;
  }
};

/** What the hull leaves along itself, `long` metres of it along x: a black gap and plates of ice standing on edge. Ankle high. */
export function shoved(pen: Pen, long: number, half: number, rnd: Rnd): void {
  for (const s of [-1, 1]) {
    const line: V2[] = [];
    for (let x = -long / 2; x <= long / 2 + 0.01; x += long / 5) line.push([x, s * (half + 0.2 + rnd() * 0.35)]);
    crackAlong(pen, line, 0.09, 0.42, rnd, false);
    for (let x = -long / 2 + 0.4; x < long / 2 - 0.3; x += 0.9 + rnd() * 1.3) {
      pen.ink('main', rnd() < 0.6 ? 0.36 : 0.08);
      const l = 0.6 + rnd() * 0.8;
      pen.at(x, -0.1, s * (half + 0.75 + rnd() * 0.6), () => pen.box(l, 0.42 + rnd() * 0.22, 0.28, 0, 0, 0, { bevel: 0.07 }), (rnd() - 0.5) * 0.6, s * (0.5 + rnd() * 0.4));
    }
  }
}
