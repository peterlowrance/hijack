// What grows on the Distiller and on everything torn off it, and the round things a still is made of.
import * as THREE from 'three';
import type { Pen, SurfaceRole, V2, V3 } from '../../../titan';

/** A root that tapers from `thick` to `thin`, with knots in it. */
export function root(pen: Pen, points: readonly V3[], thick: number, thin: number, steps = 7, role: SurfaceRole = 'frame', sides = 5): void {
  if (pen.coarse) { steps = Math.ceil(steps / 2); sides = 4; }
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), { normals, binormals } = curve.computeFrenetFrames(steps, false);
  pen.loft(role, normals.map((n, s) => {
    const t = s / steps, c = curve.getPointAt(t), r = (thick + (thin - thick) * t) * (1 + 0.16 * Math.sin(s * 2.3 + points.length));
    return Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * Math.PI * 2;
      return c.clone().addScaledVector(n, Math.cos(a) * r).addScaledVector(binormals[s], Math.sin(a) * r);
    });
  }));
}

const LEAF: V2[] = [[0, 0], [0.2, 0.2], [0.27, 0.45], [0.17, 0.74], [0, 1], [-0.17, 0.74], [-0.27, 0.45], [-0.2, 0.2]];

/** A twig along +y with leaves either side and one on the end. */
export function sprig(pen: Pen, at: V3, rot: V3, size: number, pairs = 2, role: SurfaceRole = 'armourDark'): void {
  pen.at(at, rot, () => {
    pen.hose('frame', [[0, -0.05, 0], [0.03, 0.4, 0.04], [0, 0.35 + pairs * 0.4, 0]], 0.045, 4, 4);
    const leaf = (p: V3, r: V3, s: number) => pen.at(p, r, () => pen.prism(role, LEAF, -0.02, 0.02, 0), s);
    for (let i = 0; i < pairs; i++) for (const s of [1, -1]) leaf([0, 0.28 + i * 0.4 + (s > 0 ? 0.12 : 0), 0], [0.35 * s, 0.3 * s, s * -1.0], 0.85 - i * 0.12);
    leaf([0, 0.32 + pairs * 0.4, 0], [0.3, 0, 0.15], 0.8);
  }, size);
}

/** A ring of pipe about the local y axis. */
export function ring(pen: Pen, role: SurfaceRole, r: number, thick: number, steps = 18, seg = 6): void {
  pen.hose(role, Array.from({ length: 13 }, (_, i): V3 => [Math.sin((i / 12) * Math.PI * 2) * r, 0, Math.cos((i / 12) * Math.PI * 2) * r]), thick, steps, seg);
}

/** A band round something of radius `r`, about the local y axis. */
export const hoop = (pen: Pen, role: SurfaceRole, r: number, y: number, h = 0.1, out = 0.045, seg = 16): void =>
  pen.lathe(role, [[r, y - h / 2], [r + out, y - h * 0.3], [r + out, y + h * 0.3], [r, y + h / 2]], seg);

/** Rivets on a circle about the local y axis, heads up. */
export function rivets(pen: Pen, r: number, y: number, count: number, size = 0.045, role: SurfaceRole = 'frame'): void {
  for (let i = 0; i < count; i++) {
    const t = ((i + 0.5) / count) * Math.PI * 2;
    pen.at([Math.sin(t) * r, y, Math.cos(t) * r], [-Math.PI / 2, 0, 0], () => pen.bolt(0, 0, size, role));
  }
}

/** Acid hanging off an edge: the bottom of the drop is `length` below the origin. */
export const drip = (pen: Pen, at: V3, r: number, length: number, role: SurfaceRole = 'glow'): void =>
  pen.at(at, [0, 0, 0], () => pen.lathe(role, [[0, -length], [r * 0.8, -length + r * 0.5], [r, -length + r * 1.1], [r * 0.5, -length + r * 2.4], [r * 0.45, 0]], 7));
