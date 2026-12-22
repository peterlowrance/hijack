// High-voltage hardware the Stormcaller and its parts are built from. All of it draws around
// the pen's current origin.
import type { Pen, SurfaceRole, V2, V3 } from '../../../titan';

/** The bolt everybody knows, 2 tall, middle on the origin. */
export const BOLT: V2[] = [[0.34, 1], [-0.1, 1], [-0.46, -0.06], [-0.1, -0.06], [-0.26, -1], [0.46, 0.24], [0.08, 0.24]];
export const boltShape = (s: number, wide = s): V2[] => BOLT.map(([x, y]) => [x * wide, y * s]);

/** Glazed porcelain sheds on a rod along y, `r0` wide at y0 and `r1` at y1. */
export function insulator(pen: Pen, y0: number, y1: number, r0: number, r1: number, count: number, role: SurfaceRole = 'frame', seg = 12): void {
  const step = (y1 - y0) / count, profile: V2[] = [];
  for (let i = 0; i < count; i++) {
    const r = r0 + ((r1 - r0) * (i + 0.5)) / count, y = y0 + i * step;
    profile.push([r * 0.5, y], [r, y + step * 0.22], [r * 0.92, y + step * 0.5]);
  }
  pen.lathe(role, [...profile, [r1 * 0.5, y1]], seg);
}

/** A closed tube around the z axis: what keeps sparks from jumping off early. */
export function corona(pen: Pen, role: SurfaceRole, big: number, thin: number, steps = 28, seg = 7): void {
  const points: V3[] = Array.from({ length: 17 }, (_, i) => { const t = (i / 16) * Math.PI * 2; return [Math.sin(t) * big, Math.cos(t) * big, 0]; });
  pen.hose(role, points, thin, steps, seg);
}

/** Rod along y from y0, ending in a ball and a point at y1. */
export function rod(pen: Pen, role: SurfaceRole, r: number, y0: number, y1: number, ball: number): void {
  pen.lathe(role, [[r, y0], [r * 0.8, y1 - ball * 4.4], [ball, y1 - ball * 3.6], [ball, y1 - ball * 2.7], [r * 0.7, y1 - ball * 2], [0, y1]], 8);
}

/** A crooked line of sparks from a to b. Always the same one for the same `seed`. */
export function arc(pen: Pen, a: V3, b: V3, seed: number, wild = 0.22, r = 0.045, steps = 5): void {
  const at = (i: number): V3 => {
    const t = i / steps, k = i % steps ? wild : 0;
    return [0, 1, 2].map((n) => a[n] + (b[n] - a[n]) * t + Math.sin(seed * 7.3 + i * 2.6 + n * 2.1) * k) as V3;
  };
  for (let i = 0; i < steps; i++) pen.hose('glow', [at(i), at(i + 1)], r, 1, 3);
}

/** Skirt or sawblade: a band about the y axis whose lower edge is a zigzag. */
export function zigzagHem(pen: Pen, role: SurfaceRole, r: number, y: number, teeth: number, length: number, out = 0.16): void {
  const wide = (Math.PI * r) / teeth;
  for (let i = 0; i < teeth; i++) pen.at([0, y, 0], [0, (i / teeth) * Math.PI * 2, 0], () => pen.at([0, 0, r], [-out, 0, 0], () => {
    pen.prism(role, [[wide, 0.06], [-wide, 0.06], [-wide, 0], [-wide * 0.1, -length], [wide, 0]], -0.03, 0.03, 0.012);
  }));
}
