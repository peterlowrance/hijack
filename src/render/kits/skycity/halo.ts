import { cable, plating, sides } from '../shapes';
import { createSeededRandom } from '../../../game/random';
import type { Pen } from '../pen';
import type { Look, LookContext, V2, V3 } from '../types';
import { BLACK, walls } from './deck';

// What the change in Halo is made of: the ring that held things down, and pieces of city that float.

type Rnd = () => number;

/** A piece of the great ring, `sweep` radians of it round the origin, lying flat. Gold, ribbed in black, with light on the inside. */
export function arc(pen: Pen, r: number, sweep: number, broken: Rnd): void {
  const n = Math.max(3, Math.round(sweep / 0.13)), wide = 1.5, tall = 1.9;
  const at = (i: number, out: number, y: number): V3 => { const a = (i / n - 0.5) * sweep; return [Math.cos(a) * (r + out), y, -Math.sin(a) * (r + out)]; };
  const band = (o0: number, y0: number, o1: number, y1: number): void => pen.one(() => { for (let i = 0; i < n; i++) pen.quad(at(i, o0, y0), at(i + 1, o0, y0), at(i + 1, o1, y1), at(i, o1, y1)); });
  const w = wide / 2, t = tall / 2;
  pen.ink('accent', 0.08); band(w, -t * 0.6, w, t * 0.6);
  pen.ink('accent', -0.1); band(w * 0.5, -t, w, -t * 0.6);
  pen.ink('accent', 0.18); band(w, t * 0.6, w * 0.5, t);
  pen.ink('main', 0.2); band(w * 0.5, t, -w, t);
  pen.ink('main', -0.3); band(-w, -t, w * 0.5, -t);
  pen.ink('main', BLACK); band(-w, t, -w, -t);
  pen.ink('lamp'); band(-w - 0.03, t * 0.5, -w - 0.03, -t * 0.5);
  // Clamps round it
  pen.ink('main', -0.42);
  for (let i = 1; i < n; i += 3) { const a = (i / n - 0.5) * sweep; pen.at(Math.cos(a) * r, -t - 0.12, -Math.sin(a) * r, () => pen.box(wide + 0.34, tall + 0.24, 0.7, 0, 0, 0, { bevel: 0.1 }), a); }
  // Snapped off at both ends
  for (const [i, s] of [[0, -1], [n, 1]] as const) {
    const a = (i / n - 0.5) * sweep;
    pen.ink('main', BLACK);
    pen.at(Math.cos(a) * r, 0, -Math.sin(a) * r, () => {
      pen.quad([-w * s, -t, 0], [w * s, -t, 0], [w * s, t, 0], [-w * s, t, 0]);
      for (let k = 0; k < 5; k++) { const x = (broken() - 0.5) * wide, y = (broken() - 0.5) * tall; pen.bar([x, y, 0], [x + (broken() - 0.5) * 0.8, y + (broken() - 0.5) * 0.8, -s * (0.6 + broken() * 1.6)], 0.16); }
    }, a);
  }
}

/** A piece of street that floats: whole on top, its edge lit all round so that it stands out against any sky, and broken off to a point below. */
export const slab: Look = (pen, { w, h, d, rnd }: LookContext) => {
  const deep = Math.min(4, w * 0.34), lip = 0.45, n = 7, hazard = pen.atlas.cell('hazard');
  pen.ink('main');
  pen.tiled([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2], 3, () => pen.atlas.cell(`deck${Math.floor(rnd() * 3)}`), rnd);
  sides(pen, w, d, (l) => {
    const m = Math.max(1, Math.round(l / 2.6));
    pen.at(0, 0, 0, () => { pen.ink('main'); plating(pen, l, h - lip, [h], walls(rnd), rnd, 4, 2); });
    pen.ink('main', 0.26);
    pen.box(l, lip, 0.12, 0, h - lip, 0.04, { skip: 'z', bevel: 0.05 });
    pen.ink('lamp');
    pen.box(l - 0.5, 0.12, 0.06, 0, h - lip - 0.14, 0.05, { skip: 'zxX' });
    pen.ink('accent');
    pen.one(() => { for (let i = 0; i < m; i++) { const a = -l / 2 + (l * i) / m, b = a + l / m; pen.quad([a, h + 0.018, -0.06], [b, h + 0.018, -0.06], [b, h + 0.018, -0.6], [a, h + 0.018, -0.6], hazard); } });
  });
  // A ring to land in, if it is big enough for a titan
  if (w > 11) {
    pen.ink('main', -0.42);
    pen.at(0, h + 0.016, 0, () => pen.one(() => { for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, b = a + 0.22, at = (t: number, r: number): V2 => [Math.cos(t) * r, Math.sin(t) * r]; pen.shape([at(a, 3.4), at(a, 3.9), at(b, 3.9), at(b, 3.4)]); } }), 0, -Math.PI / 2);
  }
  // Below: big plain facets, so that it reads from far away
  const rim = (k: number, y: number, seed: number): V3[] => { const own = createSeededRandom(seed); return Array.from({ length: n }, (_, i): V3 => { const a = (i / n) * Math.PI * 2, r = k * (0.8 + own() * 0.3); return [Math.cos(a) * r * w * 0.5, y, -Math.sin(a) * r * d * 0.5]; }); };
  const top = rim(0.96, 0, 3), mid = rim(0.6, -deep * 0.5, 4), tip: V3 = [w * 0.06, -deep, -d * 0.04];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    pen.ink('main', [0.1, -0.08, 0.2][i % 3]);
    pen.quad(mid[i], mid[j], top[j], top[i]);
    pen.ink('main', [-0.1, 0.12, -0.2][i % 3]);
    pen.fan([tip, mid[j], mid[i]]);
  }
  pen.ink('main', -0.34);
  pen.quad([-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2]);
  for (const s of [-1, 1]) cable(pen, [s * w * 0.3, -0.2, s * d * 0.2], [s * w * 0.34, -deep - 1.4, s * d * 0.1], 0.3, 0.08, 4);
};

/** What the block over the island tears out with it: its foundations. Hangs below y 0, `w` metres wide. */
export function roots(pen: Pen, w: number, rnd: Rnd): void {
  pen.ink('main', BLACK);
  pen.box(w, 0.5, w, 0, -0.5, 0, { skip: 'Y' });
  for (let i = 0; i < 9; i++) {
    const x = ((i % 3) - 1) * w * 0.34, z = (Math.floor(i / 3) - 1) * w * 0.34, l = i === 4 ? 2.6 : 0.7 + rnd() * 1.4, t = i === 4 ? 1.7 : 0.7 + rnd() * 0.5;
    pen.ink(i === 4 ? 'accent' : 'main', i % 2 ? -0.24 : -0.05);
    pen.at(x, -0.4 - l, z, () => pen.box(t, l, t, 0, 0, 0, { bevel: 0.14, skip: 'Y' }));
    pen.ink('main', -0.42);
    pen.bar([x, -0.4 - l, z], [x + (rnd() - 0.5), -1 - l - rnd() * 1.4, z + (rnd() - 0.5)], 0.12);
  }
}
