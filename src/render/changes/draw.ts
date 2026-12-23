// What a change is drawn with when nobody has made anything special for it.
import type { PieceDef } from '../../game/core/types';
import type { Kit, Look } from '../kits';
import type { Pen } from '../kits/pen';
import type { V3 } from '../kits/types';
import { flat, lies } from './look';

/** The kit's own look for a piece, turned if it ends up on its side. */
export function lookOf(kit: Kit, def: PieceDef): Look {
  const look = kit.solids[def.look] ?? kit.breakables[def.look]?.draw ?? kit.solids.block;
  return lies(def) ? flat(look, def.to.pitch) : look;
}

/** Steps in which cracks grow over a floor before it falls. */
export const CRACKS = 3;
/** Black, jagged and branching from a few places to the edges. `step` 1 is where they begin. */
export function cracks(pen: Pen, w: number, d: number, y: number, step: number, rnd: () => number): void {
  const reach = Math.max(w, d) * 0.62, share = step / CRACKS, spots = Math.max(1, Math.round((w * d) / 110));
  const inside = (x: number, z: number): boolean => Math.abs(x) < w / 2 - 0.1 && Math.abs(z) < d / 2 - 0.1;
  const run = (x: number, z: number, way: number, long: number, wide: number, forks: number): void => {
    for (let gone = 0; gone < long * share && inside(x, z);) {
      const l = 0.5 + rnd() * 1.1, a = way + (rnd() - 0.5) * 1.3, bx = x + Math.cos(a) * l, bz = z + Math.sin(a) * l, w0 = wide * (1 - gone / long), w1 = wide * Math.max(0.12, 1 - (gone + l) / long);
      const nx = -Math.sin(a), nz = Math.cos(a), at = (px: number, pz: number, o: number): V3 => [Math.max(-w / 2, Math.min(w / 2, px + nx * o)), y, Math.max(-d / 2, Math.min(d / 2, pz + nz * o))];
      pen.quad(at(x, z, w0), at(bx, bz, w1), at(bx, bz, -w1), at(x, z, -w0));
      x = bx; z = bz; gone += l;
      if (forks && rnd() < 0.35) run(x, z, way + (rnd() < 0.5 ? 0.9 : -0.9), long * 0.45, w1 * 0.8, forks - 1);
    }
  };
  pen.ink('main', -0.5);
  pen.one(() => {
    for (let s = 0; s < spots; s++) {
      const x = (rnd() - 0.5) * w * 0.6, z = (rnd() - 0.5) * d * 0.6, turn = rnd() * 6, arms = 5;
      for (let i = 0; i < arms; i++) run(x, z, turn + (i / arms) * Math.PI * 2, reach * (0.6 + rnd() * 0.5), 0.12 + share * 0.12, 2);
    }
  });
}

/** Where steam comes out: the floor or the pipe burst open, dark inside. */
export function hole(pen: Pen, radius: number, rnd: () => number): void {
  const r = radius * 0.62, n = 11, rim = Array.from({ length: n }, (_, i): V3 => { const a = (i / n) * Math.PI * 2, k = r * (0.8 + rnd() * 0.35); return [Math.cos(a) * k, 0.035, -Math.sin(a) * k]; });
  pen.ink('main', -0.5);
  pen.fan(rim);
  // Torn plate, bent up and out.
  for (let i = 0; i < n; i++) {
    const p = rim[i], q = rim[(i + 1) % n], x = (p[0] + q[0]) * 0.72, z = (p[2] + q[2]) * 0.72, up = 0.25 + rnd() * 0.5;
    pen.ink('main', i % 3 ? -0.16 : 0.12);
    pen.one(() => { pen.fan([p, [x, up, z], q]); pen.fan([q, [x, up, z], p]); });
  }
}
