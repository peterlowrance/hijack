import { bandOf, runBand, runSides } from '../industrial';
import type { Look } from '../types';
import { Brush, clump, onWall, strands } from './growth';
import { footing } from './plant';

/**
 * What you run on in the refinery: a bank of mains lying on top of one another, with the band strapped
 * across them. Round from the end, humped along the top, valve wheels standing over it.
 */
export const wallrun: Look = (pen, box) => {
  const { w, h, d, rnd, occupied } = box, band = bandOf(h), brush = new Brush(pen), e = d / 2;
  const straps = Math.max(1, Math.round(d / 7));
  pen.at(0, 0, 0, () => {
    /** One main along x, its flanges at both ends and wherever a strap holds it. */
    const main = (y: number, r: number, value: number): void => {
      const lie = (x: number, draw: () => void) => pen.at(x, y, 0, draw, 0, 0, -Math.PI / 2);
      pen.ink('main', value);
      lie(-e, () => pen.lathe([[r, 0], [r, d]], 14, false));
      pen.ink('main', value - 0.16);
      for (let i = 0; i <= straps; i++) lie(-e + ((d - 0.2) * i) / straps, () => pen.lathe([[r + 0.07, 0], [r + 0.07, 0.2]], 14));
      // Cut open at the ends: black, with a pale lip
      for (const s of [-1, 1]) pen.at(s * (e + 0.01), y, 0, () => {
        pen.ink('main', 0.2); pen.lathe([[r, -0.02], [r, 0.03]], 14);
        pen.ink('accent', -0.5); pen.lathe([[r * 0.72, 0], [r * 0.7, 0.045]], 14);
      }, 0, 0, (-s * Math.PI) / 2);
    };
    const bank = (y0: number, y1: number, tone: number): void => {
      const n = Math.max(1, Math.round((y1 - y0) / 0.86)), pitch = (y1 - y0) / n;
      pen.ink('main', -0.5);
      pen.box(d - 0.3, y1 - y0, w * 0.45, 0, y0, 0, { skip: 'yYxX' });
      for (let i = 0; i < n; i++) main(y0 + (i + 0.5) * pitch, Math.min(0.47, pitch * 0.5), tone + [0, -0.16, 0.08][(i + (y0 ? 1 : 0)) % 3]);
    };
    bank(0, band.low, -0.14);
    bank(band.high, h, -0.04);
    pen.ink('main', -0.3);
    pen.box(d, band.high - band.low, w, 0, band.low, 0, { skip: 'yYzZ' });
    if (occupied(0, h + 0.8, 0)) return;
    // Risers with a wheel on top, and one that bends over and goes back down
    const wheel = (x: number, tall: number): void => {
      pen.ink('main', -0.2);
      pen.cyl(0.2, tall, x, h - 0.2, 0, 8);
      pen.ink('main', -0.36);
      pen.cyl(0.3, 0.2, x, h + tall * 0.4, 0, 8);
      pen.ink('accent', 0.3);
      pen.at(x, h + tall - 0.12, 0, () => pen.one(() => {
        for (let i = 0; i < 8; i++) { const p = (i / 8) * Math.PI * 2, q = ((i + 1) / 8) * Math.PI * 2; pen.bar([Math.cos(p) * 0.56, 0, Math.sin(p) * 0.56], [Math.cos(q) * 0.56, 0, Math.sin(q) * 0.56], 0.13); }
        for (const p of [0.4, 0.4 + Math.PI / 2]) pen.bar([Math.cos(p) * -0.56, 0, Math.sin(p) * -0.56], [Math.cos(p) * 0.56, 0, Math.sin(p) * 0.56], 0.1);
      }));
    };
    const s = rnd() < 0.5 ? 1 : -1, x = s * (e - 1.1);
    wheel(x, 1);
    wheel(x - s * 1.7, 0.72);
    pen.ink('main', -0.06);
    pen.tube([[-x, h - 0.4, 0], [-x, h + 0.75, 0], [-x + s * 0.35, h + 1.1, 0], [-x + s * 1.75, h + 1.1, 0], [-x + s * 2.1, h + 0.75, 0], [-x + s * 2.1, h - 0.4, 0]], 0.27, 9);
  }, Math.PI / 2);
  footing(pen, box, -0.44);
  runSides(pen, w, d, (l) => {
    pen.ink('main', -0.34);
    for (let i = 0; i <= straps; i++) for (const [y, tall] of [[0, band.low], [band.high, h - band.high]]) pen.box(0.26, tall, 0.12, -l / 2 + 0.13 + ((l - 0.26) * i) / straps, y, 0.07, { skip: 'yY' });
    // Printed in cream, so it never sinks into the leaves
    runBand(pen, l, band, rnd, 'accent');
  });
  // Green only outside the band: over the top at the ends, and trailing from a piece that hangs free
  for (const [turn, end] of [[Math.PI / 2, 1], [Math.PI / 2, -1], [-Math.PI / 2, 1], [-Math.PI / 2, -1]] as const) {
    if (rnd() < 0.6) clump(brush.at(0, 0, 0, turn).at(0, 0, w / 2 + 0.05), onWall(e, h), end * (e - 0.6), h + 0.1, 0.8, 0.45, rnd, 1.5);
  }
  if (!occupied(0, -0.3, 0) && !occupied(0, -0.7, 0)) {
    for (const turn of [Math.PI / 2, -Math.PI / 2]) strands(brush.at(0, 0, 0, turn), -e, e, 0.05, w / 2 - 0.1, 1.8, rnd, 1.5);
  }
};
