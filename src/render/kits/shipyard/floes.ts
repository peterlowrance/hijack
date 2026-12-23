import type { Pen } from '../pen';
import type { Look, V2, V3 } from '../types';

// Ice that broke up: sheets of it afloat, and bergs that came in with the sea.

type Rnd = () => number;
/** How far a torn edge reaches beyond the box that people stand on. */
const TORN = 0.38;

/** The torn outline of a sheet as seen from above, in x and z. It covers its box, all but the very corners. */
export function rimOf(w: number, d: number, rnd: Rnd): V2[] {
  const a = w / 2, b = d / 2, out: V2[] = [];
  for (const [x0, z0, x1, z1] of [[-a, b, a, b], [a, b, a, -b], [a, -b, -a, -b], [-a, -b, -a, b]]) {
    const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(l / 1.7)), nx = Math.sign(x0 + x1), nz = Math.sign(z0 + z1);
    for (let i = 0; i <= n; i++) {
      const t = i === 0 ? 0.32 / l : i === n ? 1 - 0.32 / l : (i + (rnd() - 0.5) * 0.55) / n, o = i % n ? rnd() * TORN : 0;
      out.push([x0 + (x1 - x0) * t + nx * o, z0 + (z1 - z0) * t + nz * o]);
    }
  }
  return out;
}

/** A black line round `rim`, `wide` metres, with short cracks running off it. Flat, at height y. */
export function crackAlong(pen: Pen, rim: readonly V2[], y: number, wide: number, rnd: Rnd, closed = true): void {
  const n = rim.length;
  pen.ink('main', -0.5);
  pen.one(() => {
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const [ax, az] = rim[i], [bx, bz] = rim[(i + 1) % n], l = Math.hypot(bx - ax, bz - az) || 1, px = -(bz - az) / l, pz = (bx - ax) / l, w0 = wide * (0.3 + rnd() * 0.7), w1 = wide * (0.3 + rnd() * 0.7);
      flatQuad(pen, [ax, az], [bx, bz], px, pz, w0, w1, y);
      if (rnd() < 0.4) { const s = rnd() < 0.5 ? 1 : -1, r = 0.5 + rnd() * 1.6, k = (rnd() - 0.5) * 1.4; flatQuad(pen, [bx, bz], [bx + (px * s + (k * (bx - ax)) / l) * r, bz + (pz * s + (k * (bz - az)) / l) * r], pz, -px, w1 * 0.7, 0.01, y); }
    }
  });
}
function flatQuad(pen: Pen, a: V2, b: V2, px: number, pz: number, w0: number, w1: number, y: number): void {
  const p: V3[] = [[a[0] + px * w0, y, a[1] + pz * w0], [b[0] + px * w1, y, b[1] + pz * w1], [b[0] - px * w1, y, b[1] - pz * w1], [a[0] - px * w0, y, a[1] - pz * w0]];
  const up = (p[1][2] - p[0][2]) * (p[2][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[2][2] - p[0][2]) > 0;
  pen.fan(up ? p : p.reverse());
}

/** A sheet of ice that floats: a piece of the floor with its paint still on it, a bright broken edge, and dark under water. */
export const floe: Look = (pen, { w, h, d, rnd }) => {
  const rim = rimOf(w, d, rnd), lip = 0.1, ring = (y: number, k: number): V3[] => rim.map(([x, z]) => [x * k, y, z * k]), under = 1 + 0.5 / Math.max(w, d);
  const top = ring(h, 1), bright = ring(h - lip, 1 + 0.12 / Math.max(w, d)), low = ring(h - 0.42, 1), deep = ring(0, under * 0.9);
  pen.ink('ground');
  pen.as(1, () => pen.fan(top));
  for (let i = 0; i < rim.length; i++) {
    const j = (i + 1) % rim.length, side = (part: number, value: number, a: readonly V3[], b: readonly V3[]): void => { pen.ink('main', value); pen.as(part, () => pen.quad(a[i], a[j], b[j], b[i])); };
    side(6010, 0.4, bright, top);
    side(6011, i % 3 ? 0.12 : 0.0, low, bright);
    side(6012, -0.24, deep, low);
  }
  // Cracks that did not go all the way through.
  pen.ink('main', -0.34);
  for (let k = 0; k < Math.max(1, Math.round((w * d) / 28)); k++) {
    let x = (rnd() - 0.5) * w * 0.8, z = (rnd() < 0.5 ? -1 : 1) * d * 0.5, way = Math.atan2(-z, -x) + (rnd() - 0.5), wide = 0.09;
    pen.one(() => {
      for (let s = 0; s < 4; s++) {
        const l = 0.4 + rnd() * 0.9, nx = x + Math.cos(way) * l, nz = z + Math.sin(way) * l;
        if (Math.abs(nx) > w / 2 - 0.2 || Math.abs(nz) > d / 2 - 0.1) break;
        flatQuad(pen, [x, z], [nx, nz], -Math.sin(way), Math.cos(way), wide, wide * 0.6, h + 0.012);
        x = nx; z = nz; wide *= 0.6; way += (rnd() - 0.5) * 1.4;
      }
    });
  }
};

/** A block of a berg: hewn faces in several blues, a dark line where the sea has eaten into it, snow on top and a clear edge to jump for. */
export const berg: Look = (pen, { w, h, d, rnd }) => {
  const rim = rimOf(w, d, rnd), n = rim.length, big = Math.max(w, d), levels = [0, 0.75, 1.15, h * 0.55, h - 0.45, h - 0.12], out = [0.02, -0.06, 0.1, 0.16, 0.05, 0.1];
  if (h < 3) levels[3] = (1.15 + h - 0.45) / 2;
  const rings = levels.map((y, k) => rim.map(([x, z]): V3 => { const o = 1 + (out[k] + (k === 3 ? rnd() * 0.25 : 0)) / (big / 2), cut = k === 3 ? (rnd() - 0.5) * h * 0.24 : 0; return [x * o, y + cut, z * o]; }));
  const cell = (k: number) => pen.atlas.cell(`ice${k}`);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, tone = Math.floor(rnd() * 2);
    pen.ink('main', -0.34);
    pen.as(6020, () => pen.quad(rings[0][i], rings[0][j], rings[1][j], rings[1][i]));
    pen.ink('main', -0.1);
    pen.as(6021, () => pen.quad(rings[1][i], rings[1][j], rings[2][j], rings[2][i]));
    pen.as(6022 + (i % 2), () => pen.quad(rings[2][i], rings[2][j], rings[3][j], rings[3][i], cell(tone)));
    pen.as(6024 + ((i + tone) % 2), () => pen.quad(rings[3][i], rings[3][j], rings[4][j], rings[4][i], cell(tone + 1 + (i % 2))));
    pen.ink('main', 0.42);
    pen.as(6026, () => pen.quad(rings[4][i], rings[4][j], rings[5][j], rings[5][i]));
  }
  pen.as(6026, () => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; pen.quad(rings[5][i], rings[5][j], [rim[j][0] * 0.96, h, rim[j][1] * 0.96], [rim[i][0] * 0.96, h, rim[i][1] * 0.96]); } });
  pen.ink('main', 0.32);
  pen.as(6027, () => pen.fan(rim.map(([x, z]): V3 => [x * 0.96, h, z * 0.96])));
};
