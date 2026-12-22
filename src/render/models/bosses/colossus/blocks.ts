// What its city is built from.
import type { Pen, SurfaceRole, V3 } from '../../../titan';
import { rect } from '../../../titan/pen';
import { chance } from './layout';

type Walls = 'front' | 'back' | 'left' | 'right';
const TURN: Record<Walls, number> = { front: 0, back: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 };

/** Lit windows on a wall facing +z, in broken rows as in a tower block at night. */
export function windows(p: Pen, w: number, h: number, seed: number, fill = 0.34, z = 0.05, role: SurfaceRole = 'glow'): void {
  const cols = Math.floor((w - 0.5) / 0.62), rows = Math.floor((h - 0.4) / 0.85);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (chance(seed + r * 17.3 + Math.floor(c / 3) * 5.1) > fill || chance(seed * 3 + r * 7 + c * 1.7) > 0.8) continue;
    p.decal(role, rect(0.4, 0.2, 0, (c - (cols - 1) / 2) * 0.62, (r - (rows - 1) / 2) * 0.85), z);
  }
}

export interface Block { role?: SurfaceRole; lit?: number; seed?: number; walls?: readonly Walls[]; cut?: number; cap?: boolean; /** Walls faced with white, their windows dark. */ pale?: readonly Walls[] }
const ALL: readonly Walls[] = ['front', 'back', 'left', 'right'];

/** A building: `at` is the middle of its foot. */
export function block(p: Pen, [w, h, d]: V3, [x, y, z]: V3, o: Block = {}): void {
  const { role = 'armourDark', lit = 0.34, seed = x * 3.1 + y * 1.7 + z * 2.3, walls = ALL, cut = 0.16, cap = true, pale = [] } = o;
  p.hull(role, [{ y, w, d, x, z, c: cut }, { y: y + h, w, d, x, z, c: cut }], 0);
  // A pale parapet: the light on every roof edge is what makes it a city
  if (cap) p.hull('armour', [{ y: y + h - 0.12, w: w + 0.16, d: d + 0.16, x, z, c: cut }, { y: y + h + 0.24, w: w + 0.16, d: d + 0.16, x, z, c: cut }], 0);
  for (const wall of walls) {
    const side = wall === 'left' || wall === 'right', across = side ? d : w, deep = (side ? w : d) / 2, t = TURN[wall];
    p.at([x + Math.sin(t) * deep, y + h / 2, z + Math.cos(t) * deep], [0, t, 0], () => {
      if (pale.includes(wall)) {
        p.prism('armour', rect(across - 0.5, h - 0.5, 0.2, 0, -0.1), 0, 0.12, 0);
        windows(p, across - 0.5, h - 0.6, seed + t, 0.6, 0.17, 'frame');
        return;
      }
      if (lit) windows(p, across, h - 0.3, seed + t, lit);
      // One pilaster, off centre
      if (across > 2.4 && h > 2) p.box(role, 0.34, h - 0.3, 0.22, [(chance(seed + t * 2) - 0.5) * across * 0.6, -0.1, 0.06], [0, 0, 0], 0);
    });
  }
}

/** A flat slab of armour on a wall facing +z, with seams and scratches. */
export function slab(p: Pen, w: number, h: number, cut = 0.3, thick = 0.3, role: SurfaceRole = 'armour'): void {
  p.prism(role, rect(w, h, cut), 0, thick, 0.07);
  p.seam([[-w * 0.42, h * 0.18], [w * 0.1, h * 0.18], [w * 0.2, h * 0.02], [w * 0.42, h * 0.02]], 0.06, thick + 0.03);
  p.ticks(-w * 0.36, -h * 0.38, 4, Math.min(0.7, h * 0.25), 0.26, 0.14, 0.05);
}

/** A cell of glowing discs about the local y axis, from 0 up to `tall`: everything on it you can destroy. */
export function cell(p: Pen, r: number, tall: number, discs: number): void {
  const step = tall / discs;
  p.cyl('frame', r * 0.62, 0, tall, 12);
  for (let i = 0; i < discs; i++) p.lathe('signal', [[r * 0.72, i * step + step * 0.12], [r, i * step + step * 0.26], [r, i * step + step * 0.72], [r * 0.72, i * step + step * 0.86]], 14);
}

/** What is left of one: a burst casing with torn staves, black all through. */
export function burnt(p: Pen, r: number, tall: number): void {
  p.lathe('frame', [[r * 1.05, 0], [r * 0.95, tall * 0.3], [r * 0.4, tall * 0.42]], 9);
  for (let i = 0; i < 7; i++) {
    const h = tall * (0.45 + 0.55 * chance(i * 3.3 + r));
    p.at([0, 0, 0], [0, i * 0.9, 0], () => p.at([0, 0.1, r * 0.86], [0.3 + chance(i) * 0.5, 0, (chance(i + 9) - 0.5) * 0.5], () => p.prism('armourDark', [[-r * 0.3, 0], [r * 0.3, 0], [r * 0.22, h * 0.7], [r * 0.02, h], [-r * 0.12, h * 0.62], [-r * 0.24, h * 0.8]], -0.06, 0.06, 0.02)));
  }
}
