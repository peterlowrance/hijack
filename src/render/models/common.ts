// Shapes that boss parts and bosses share. All of them draw around the pen's current origin.
import * as THREE from 'three';
import type { Pen, SurfaceRole, V2, V3 } from '../titan';

/**
 * The bottom of every part, about the local y axis: a ring, the two handles the player
 * pulls (at x = ±GRIP.x), and the torn stubs that hang out of it.
 */
export function coupling(pen: Pen, r = 0.34): void {
  pen.lathe('frame', [[r * 0.55, -0.06], [r * 0.9, -0.05], [r, 0], [r, 0.06]], 14);
  // White-hot where it tore, with the ends of its cables. All of it is inside the body while bolted on.
  pen.at([0, -0.066, 0], [Math.PI / 2, 0, 0], () => {
    const star: V2[] = Array.from({ length: 14 }, (_, i) => { const t = (i / 14) * Math.PI * 2, k = i % 2 ? 0.5 + 0.1 * (i % 3) : 0.86; return [Math.cos(t) * r * k, Math.sin(t) * r * k]; });
    pen.decal('signal', star, 0);
  });
  for (const [x, z, bend] of [[0.12, 0.08, 0.06], [-0.13, 0.03, -0.08], [0.02, -0.14, 0.05]]) {
    pen.hose('frame', [[x, 0, z], [x * 1.2, -0.09, z], [x * 1.3 + bend, -0.17, z * 1.4]], 0.032, 4, 5);
  }
  pen.lathe('signal', [[r, 0.02], [r + 0.07, 0.05], [r + 0.07, 0.15], [r, 0.18]], 14);
  pen.lathe('frame', [[r * 0.96, 0.17], [r * 0.96, 0.3], [r * 0.7, 0.34]], 14);
  pen.both(() => pen.hose('signal', [[r - 0.02, 0.07, 0], [0.58, 0.06, 0], [0.64, 0.2, 0], [0.58, 0.34, 0], [r - 0.06, 0.32, 0]], 0.046, 10, 6));
}

/** The same for parts that grow along +z. */
export const couplingZ = (pen: Pen, r?: number): void => pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => coupling(pen, r));

/** A round boss on both flanks of an arm: big enough to be the target from 60 m. */
export function targets(pen: Pen, x: number, at: V3, r: number): void {
  pen.both(() => pen.acrossX([x + at[0], at[1], at[2]], () => {
    pen.lathe('frame', [[r * 1.16, -0.12], [r * 1.16, 0.02], [r * 1.02, 0.06]], 14);
    pen.lathe('signal', [[r, 0.0], [r, 0.07], [r * 0.86, 0.12], [r * 0.52, 0.12]], 14);
    pen.lathe('frame', [[r * 0.5, 0.08], [r * 0.5, 0.15], [r * 0.3, 0.17]], 10);
  }));
}

/** Closed chain through points; `size` is the length of a link. */
export function chain(pen: Pen, points: readonly V3[], size: number, role: SurfaceRole = 'frame'): void {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const n = Math.max(2, Math.round(curve.getLength() / (size * 0.72)));
  const w = size * 0.32, outer: V2[] = [[w, -size * 0.3], [w, size * 0.3], [0, size * 0.52], [-w, size * 0.3], [-w, -size * 0.3], [0, -size * 0.52]];
  const inner: V2[] = outer.map(([x, y]) => [x * 0.42, y * 0.62]);
  for (let i = 0; i < n; i++) {
    const a = curve.getPointAt(i / n), b = curve.getPointAt((i + 1) / n);
    pen.along([a.x, a.y, a.z], [b.x, b.y, b.z], (len) => pen.at([0, -len / 2, 0], [0, i % 2 ? Math.PI / 2 : 0, 0], () => pen.frame(role, outer, inner, -size * 0.11, size * 0.11, 0)));
  }
}

/** Icicles hanging from a line, each a different length. */
export function icicles(pen: Pen, from: V3, to: V3, count: number, length: number, role: SurfaceRole = 'armour'): void {
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count, l = length * (0.45 + 0.55 * Math.abs(Math.sin(i * 2.4 + 0.9 + count))), r = 0.045 + l * 0.13;
    pen.at([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t], [0, i, 0], () => {
      pen.lathe(role, [[0, -l], [r * 0.45, -l * 0.5], [r, 0], [r * 0.7, 0.05]], 5);
    });
  }
}

/** One long crystal standing on the origin along +y. */
export function shard(pen: Pen, r: number, length: number, role: SurfaceRole = 'armour', sides = 5): void {
  const ring = (k: number, y: number, lean: number) => Array.from({ length: sides }, (_, i) => {
    const t = (-i / sides) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(t) * r * k + lean, y, Math.sin(t) * r * k);
  });
  pen.loft(role, [ring(0.55, 0, 0), ring(1, length * 0.42, 0), ring(0.62, length * 0.74, r * 0.1), ring(0.02, length, r * 0.35)], false, false);
}
