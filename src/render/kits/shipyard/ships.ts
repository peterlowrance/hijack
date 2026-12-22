import { WINTER } from '../industrial';
import { cable, frost, plating, railing, sides, snowcap } from '../shapes';
import type { Pen } from '../pen';
import type { Look, V2, V3 } from '../types';

type Rnd = () => number;
const rows = [2.8, 4.2, 4.2, 4.2, 4.2, 4.2, 4.2];
const cells = (rnd: Rnd) => (row: number) => (row === 0 ? `low${Math.floor(rnd() * 2)}` : `plate${Math.floor(rnd() * 6)}`);

/** One flat flank of a ship facing +z: dark boot-top, big plates, rubbing strakes, portholes and climbing ice. */
export function flank(pen: Pen, w: number, h: number, rnd: Rnd, o: { ice?: number; number?: string } = {}): void {
  plating(pen, w, h, rows, cells(rnd), rnd, 8.5, 2);
  pen.ink('main', -0.3);
  const strakes = h > 9 ? [2.8, h * 0.74] : [Math.min(2.8, h * 0.5)];
  for (const y of strakes) pen.box(w, 0.22, 0.14, 0, y - 0.11, 0.05, { skip: 'zxX' });
  if (h > 9) {
    // Portholes in small groups, high enough never to be mistaken for something to use
    const y = h * 0.74 + 1.3;
    for (let x = -w / 2 + 4; x < w / 2 - 6; x += 9 + rnd() * 7) {
      for (let i = 0; i < 3; i++) {
        pen.at(x + i * 1.3, y, 0.02, () => { pen.ink('main', 0.05); pen.lathe([[0.4, 0], [0.34, 0.08]], 10); pen.ink('main', -0.48); pen.lathe([[0.25, 0.085], [0.24, 0.095]], 8); }, 0, Math.PI / 2);
      }
    }
    // Draught marks: a ladder of ticks near one end
    pen.ink('main', 0.3);
    pen.one(() => { for (let i = 0; i < 9; i++) pen.quad([w / 2 - 2.2, 3.4 + i * 0.6, 0.015], [w / 2 - (i % 2 ? 1.8 : 1.5), 3.4 + i * 0.6, 0.015], [w / 2 - (i % 2 ? 1.8 : 1.5), 3.55 + i * 0.6, 0.015], [w / 2 - 2.2, 3.55 + i * 0.6, 0.015]); });
    if (w > 25) {
      const s = Math.min(5, h * 0.36), x = -w * 0.24;
      pen.quad([x - s * 0.62, h * 0.32, 0.02], [x + s * 0.62, h * 0.32, 0.02], [x + s * 0.62, h * 0.32 + s, 0.02], [x - s * 0.62, h * 0.32 + s, 0.02], pen.atlas.cell(`no${o.number ?? '17'}`));
    }
  }
  if (o.ice) { pen.ink('main', 0.36); frost(pen, w - 1, o.ice, rnd, 0.06); }
}

/** A ship's section as one solid box: plated on all sides with a snowed deck. */
export const hull: Look = (pen, { w, h, d, rnd }) => {
  sides(pen, w, d, (l, side) => flank(pen, l, h - 0.5, rnd, { ice: l > 5 ? Math.min(6.5, h * 0.48) : 0, number: side ? '32' : '17' }));
  pen.ink('main', -0.12);
  pen.box(w + 0.1, 0.5, d + 0.1, 0, h - 0.5, 0, { bevel: 0.1, skip: '' });
  pen.ink('main', 0.28);
  snowcap(pen, w - 0.5, d - 0.5, h, rnd, 0.08, false);
};

/** Superstructure block with a row of bridge windows on every storey. */
export const deckhouse: Look = (pen, { w, h, d, rnd }) => {
  const floors = Math.max(1, Math.round(h / 3.2)), each = h / floors, cell = pen.atlas.cell('window');
  for (let f = 0; f < floors; f++) {
    const y = f * each;
    pen.at(0, y, 0, () => sides(pen, w, d, (l) => {
      plating(pen, l, each - 0.25, [each], () => `plate${Math.floor(rnd() * 6)}`, rnd, 6);
      const n = Math.floor((l - 1) / 1.9);
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 1.9;
        pen.quad([x - 0.72, each * 0.42, 0.025], [x + 0.72, each * 0.42, 0.025], [x + 0.72, each * 0.82, 0.025], [x - 0.72, each * 0.82, 0.025], cell);
      }
    }));
    pen.ink('main', -0.24);
    pen.box(w + 0.16, 0.25, d + 0.16, 0, y + each - 0.25, 0, {});
  }
  WINTER.top(pen, w, d, h, rnd);
};

/** A mast with yards, a radar and stays. Stands at the origin, about `h` tall. */
export function mast(pen: Pen, h: number): void {
  pen.ink('main', -0.26);
  pen.cyl(0.55, h * 0.55, 0, 0, 0, 8, 0.4);
  pen.cyl(0.28, h * 0.45, 0, h * 0.55, 0, 6, 0.08);
  pen.box(h * 0.5, 0.3, 0.3, 0, h * 0.52, 0);
  pen.box(h * 0.32, 0.22, 0.22, 0, h * 0.7, 0);
  pen.box(2.6, 0.9, 1.4, 0, h * 0.36, 0.4, { bevel: 0.2 });
  pen.box(3.4, 1.1, 0.3, 0.2, h * 0.58, 0.5);
  for (const s of [-1, 1]) {
    pen.bar([0, h * 0.4, 0], [s * h * 0.24, h * 0.52, 0], 0.16);
    cable(pen, [s * h * 0.25, h * 0.53, 0], [0, h * 0.95, 0], 0, 0.05, 1);
    pen.box(0.12, 1.6, 0.12, s * h * 0.22, h * 0.54, 0);
  }
}

/** Stepped bridge tower with funnel and guns, for ships' decks out of reach. Faces +x. */
export function superstructure(pen: Pen, s: number, rnd: Rnd): void {
  const tier = (w: number, h: number, d: number, x: number, y: number, v: number) => {
    pen.ink('main', v);
    pen.box(w, h, d, x, y, 0, { bevel: 0.25 * s, skip: 'y' });
    pen.ink('main', -0.4);
    pen.box(w * 0.86, h * 0.2, d + 0.08, x, y + h * 0.6, 0, { skip: 'yYxX' });
    pen.box(w + 0.08, h * 0.2, d * 0.8, x, y + h * 0.6, 0, { skip: 'yYzZ' });
    pen.ink('main', 0.3);
    pen.box(w * 1.06, 0.18 * s, d * 1.06, x, y + h, 0, {});
  };
  tier(20 * s, 3 * s, 8 * s, 0, 0, -0.2);
  tier(13 * s, 3.2 * s, 7 * s, 1 * s, 3 * s, -0.12);
  tier(7 * s, 3 * s, 6 * s, 3 * s, 6.2 * s, -0.22);
  tier(4.5 * s, 2.4 * s, 8.4 * s, 3.8 * s, 9.2 * s, -0.1);
  pen.at(3 * s, 11.6 * s, 0, () => mast(pen, 14 * s), Math.PI / 2);
  pen.ink('main', -0.2);
  pen.at(-5.5 * s, 6 * s, 0, () => { pen.lathe([[2 * s, 0], [1.7 * s, 5 * s]], 12); pen.ink('main', -0.42); pen.at(0, 5 * s, 0, () => pen.lathe([[1.8 * s, 0], [1.8 * s, 1 * s]], 12)); }, 0, 0, 0.14);
  // Twin turret
  pen.ink('main', -0.1);
  pen.at(14.5 * s, 0, 0, () => {
    pen.box(5 * s, 2 * s, 4.4 * s, 0, 0.6 * s, 0, { bevel: 0.5 * s });
    pen.cyl(1.8 * s, 0.7 * s, 0, 0, 0, 10);
    for (const z of [-0.9, 0.9]) pen.bar([2 * s, 1.7 * s, z * s], [8 * s, 2.6 * s, z * s], 0.42 * s);
  });
  if (rnd() < 2) pen.at(-9 * s, 3 * s, 0, () => mast(pen, 9 * s), Math.PI / 2);
}

/**
 * A whole ship seen from the front: a flared bow over a bulb, with the hull
 * running back along -z. The stem stands at the origin.
 */
export function ship(pen: Pen, o: { length: number; beam: number; height: number; rake: number; value?: number; ice?: number; tower?: number }, rnd: Rnd): void {
  const { length, beam, height: h, rake, value = -0.2 } = o;
  const stations = [0, 0.03, 0.08, 0.15, 0.24, 0.36, 0.6, 1], levels = [0, 0.16, 0.34, 0.54, 0.76, 1];
  // Narrow at the waterline and wide at the deck, the way a bow throws spray aside.
  const at = (i: number, k: number, side: number): V3 => {
    const t = stations[i], y = levels[k], sheer = 1 + 0.16 * Math.pow(1 - Math.min(1, t * 2.2), 2);
    const full = Math.min(1, Math.pow(t / (0.5 - 0.3 * y), 0.62 - 0.2 * y));
    const belly = 0.62 + 0.38 * Math.pow(y, 0.55);
    return [side * (beam / 2) * full * belly + side * 0.05, y * h * (k === levels.length - 1 ? sheer : 1 + (sheer - 1) * y * y), rake * Math.pow(y, 1.6) * (1 - t) - t * length];
  };
  for (const s of [-1, 1]) {
    for (let i = 0; i + 1 < stations.length; i++) for (let k = 0; k + 1 < levels.length; k++) {
      const a = at(i, k, s), b = at(i + 1, k, s), c = at(i + 1, k + 1, s), d = at(i, k + 1, s);
      pen.ink('main', value + (k === 0 ? -0.18 : 0) + (rnd() - 0.5) * 0.05);
      pen.as(7000 + (k > 0 ? 1 : 0) + (s > 0 ? 10 : 0), () => (s > 0 ? pen.quad(a, b, c, d) : pen.quad(b, a, d, c)));
    }
    // Bulwark rail, anchor, frozen spray
    const top = levels.length - 1;
    pen.ink('main', 0.12);
    for (let i = 0; i + 1 < stations.length - 2; i++) pen.bar(at(i, top, s), at(i + 1, top, s), 0.5, 0.35);
    const p = at(2, 3, s), q = at(3, 3, s);
    pen.ink('main', -0.42);
    pen.between(p, q, () => { pen.box(2.2, 0.5, 0.5, 0, 0, 0); pen.box(0.5, 3.2, 0.5, 0, -1.6, 0); });
  }
  // Deck
  pen.ink('main', 0.25);
  pen.one(() => {
    const top = levels.length - 1;
    for (let i = 0; i + 1 < stations.length; i++) pen.quad(at(i, top, -1), at(i, top, 1), at(i + 1, top, 1), at(i + 1, top, -1));
  });
  // Bulb
  pen.ink('main', value - 0.16);
  pen.at(0, h * 0.14, -h * 0.1, () => {
    const r = Math.min(beam * 0.2, h * 0.15);
    pen.lathe([[r * 0.75, -r * 2.6], [r, -r], [r * 1.02, 0], [r * 0.86, r * 0.62], [r * 0.5, r * 1.02], [0.05, r * 1.2]], 14, false);
  }, 0, Math.PI / 2);
  if (o.ice) {
    pen.ink('main', 0.34);
    for (const s of [-1, 1]) {
      const a = at(1, 0, s), b = at(5, 0, s), l = Math.hypot(b[0] - a[0], b[2] - a[2]);
      // A panel of frozen spray leaning on the hull, facing out from it.
      pen.at((a[0] + b[0]) / 2 + s * 1.4, 0, (a[2] + b[2]) / 2, () => frost(pen, l, o.ice, rnd, 0, s * 0.3), Math.atan2(-s * (b[2] - a[2]), s * (b[0] - a[0])), 0.12);
    }
  }
  if (o.tower) pen.at(0, h, -length * 0.5, () => superstructure(pen, o.tower, rnd), -Math.PI / 2);
}

/** Bow of a ship moored along the arena's edge: the flank's flat side curves away and rises to a point. */
export function curvedBow(pen: Pen, length: number, h: number, depth: number, rnd: Rnd): void {
  const n = 6, levels = [0, 2.8, h * 0.4, h * 0.74, h];
  const at = (i: number, k: number): V3 => {
    const t = i / n, y = levels[k] / h, reach = length * (0.72 + 0.28 * Math.pow(y, 1.4));
    return [t * reach, levels[k] * (1 + 0.16 * t * t * y), -depth * Math.pow(t, 2.1 - 0.5 * y)];
  };
  for (let i = 0; i < n; i++) for (let k = 0; k + 1 < levels.length; k++) {
    pen.as(8000 + Math.floor(rnd() * 2) + (k % 2) * 3, () => pen.quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), pen.atlas.cell(k ? `plate${Math.floor(rnd() * 6)}` : 'low0')));
  }
  pen.ink('main', 0.1);
  for (let i = 0; i < n; i++) pen.bar(at(i, 4), at(i + 1, 4), 0.5, 0.4);
  // Far side, so the bow is solid when seen from the end
  pen.ink('main', -0.1);
  const tip = at(n, 0), top = at(n, 4);
  pen.quad(tip, [tip[0] - length * 0.7, 0, -depth * 2], [top[0] - length * 0.7, h, -depth * 2], top);
}

/** Rail and snow along a deck edge that nobody reaches. */
export function gunwale(pen: Pen, x0: number, x1: number, h: number, rnd: Rnd): void {
  pen.ink('main', -0.2);
  pen.box(x1 - x0, 0.7, 0.5, (x0 + x1) / 2, h - 0.35, 0.05, {});
  pen.ink('main', 0.3);
  const top: V2[] = [];
  for (let x = x0; x <= x1; x += 2.2) top.push([x, h + 0.35 + rnd() * 0.25]);
  pen.slab([...top, [x1, h + 0.3], [x1, h + 0.25], [x0, h + 0.25]], -0.5, 0.32);
  pen.ink('main', -0.3);
  railing(pen, x0, x1, -0.3, h + 0.3, 1.2, 2.6);
}
