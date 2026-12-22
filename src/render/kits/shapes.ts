import type { Pen } from './pen';
import type { V2, V3 } from './types';

// Shapes every biome can use. Each draws in the pen's current ink unless it says otherwise.

type Rnd = () => number;
const between = (rnd: Rnd, a: number, b: number) => a + rnd() * (b - a);

/** Cuts a length into spans of about `step`, with random widths. Returns the cut points, ends included. */
export function spans(length: number, step: number, rnd: Rnd, jitter = 0.3): number[] {
  const n = Math.max(1, Math.round(length / step)), cuts = [-length / 2];
  for (let i = 1; i < n; i++) cuts.push(-length / 2 + (length * (i + (rnd() - 0.5) * jitter)) / n);
  return [...cuts, length / 2];
}

/** A flat side facing +z, made of plates. Neighbours that draw the same number out of `seams` print without a line between them. */
export function plating(pen: Pen, w: number, h: number, rows: readonly number[], cells: (row: number) => string, rnd: Rnd, step = 7, seams = 3): void {
  let y = 0;
  rows.forEach((r, k) => {
    const top = k === rows.length - 1 ? h : Math.min(h, y + r);
    if (top - y < 0.05) return;
    const cuts = spans(w, step, rnd);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const cell = pen.atlas.cell(cells(k));
      pen.as(9000 + Math.floor(rnd() * seams) + (k % 2) * 3, () => pen.quad([cuts[i], y, 0], [cuts[i + 1], y, 0], [cuts[i + 1], top, 0], [cuts[i], top, 0], cell));
    }
    y = top;
  });
}

/** Runs `draw` on each upright side of a box: +z out of the face, origin at its bottom middle. */
export function sides(pen: Pen, w: number, d: number, draw: (width: number, side: 0 | 1 | 2 | 3) => void): void {
  pen.at(0, 0, d / 2, () => draw(w, 0));
  pen.at(w / 2, 0, 0, () => draw(d, 1), Math.PI / 2);
  pen.at(0, 0, -d / 2, () => draw(w, 2), Math.PI);
  pen.at(-w / 2, 0, 0, () => draw(d, 3), -Math.PI / 2);
}

/** Two rails on posts along x, standing at y 0. Reads as a line drawing from any distance. */
export function railing(pen: Pen, x0: number, x1: number, z: number, y = 0, h = 1.05, step = 1.8): void {
  const n = Math.max(1, Math.round((x1 - x0) / step));
  pen.one(() => {
    for (let i = 0; i <= n; i++) pen.box(0.06, h, 0.06, x0 + ((x1 - x0) * i) / n, y, z, { skip: 'yY' });
    for (const [at, t] of [[h, 0.08], [h * 0.52, 0.05]] as const) pen.box(x1 - x0 + 0.06, t, t, (x0 + x1) / 2, y + at - t, z, { skip: 'xX' });
  });
}

/** Four-legged lattice between two points, for crane jibs and masts. */
export function lattice(pen: Pen, a: V3, b: V3, w0: number, w1: number, bays: number, thick = 0.12): void {
  pen.between(a, b, (l) => {
    const corner = (k: number, t: number): V3 => {
      const r = (w0 + (w1 - w0) * t) / 2;
      return [k === 0 || k === 3 ? -r : r, l * t, k < 2 ? r : -r];
    };
    for (let k = 0; k < 4; k++) pen.bar(corner(k, 0), corner(k, 1), thick);
    pen.one(() => {
      for (let i = 0; i < bays; i++) {
        for (let k = 0; k < 4; k++) {
          const j = (k + 1) % 4, up = (i + k) % 2 === 0;
          pen.bar(corner(up ? k : j, i / bays), corner(up ? j : k, (i + 1) / bays), thick * 0.55);
        }
      }
    });
  });
}

/** Chain hanging from the origin. Links are oversized so they read as chain in silhouette. */
export function chain(pen: Pen, length: number, link = 0.6, thick = 0.11): void {
  const pitch = link * 0.74, n = Math.max(1, Math.floor(length / pitch)), r = link * 0.3, half = link / 2;
  const loop: V2[] = [[r * 0.55, half], [r, half - r * 0.6], [r, -half + r * 0.6], [r * 0.55, -half], [-r * 0.55, -half], [-r, -half + r * 0.6], [-r, half - r * 0.6], [-r * 0.55, half]];
  for (let i = 0; i < n; i++) {
    pen.at(0, -half - i * pitch, 0, () => pen.one(() => {
      for (let k = 0; k < loop.length; k++) {
        const p = loop[k], q = loop[(k + 1) % loop.length];
        pen.bar([p[0], p[1], 0], [q[0], q[1], 0], thick);
      }
    }), (i % 2) * (Math.PI / 2));
  }
}

/** A cable that sags between two points. */
export function cable(pen: Pen, a: V3, b: V3, sag: number, r = 0.05, steps = 10): void {
  const points: V3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    points.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]);
  }
  pen.tube(points, r, 4);
}

/** Snow lying on a flat top at height y, with a ragged edge that drips over the sides. */
export function snowcap(pen: Pen, w: number, d: number, y: number, rnd: Rnd, depth = 0.14, drips = true): void {
  const edge: V2[] = [];
  const side = (from: V2, to: V2) => {
    const l = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.max(2, Math.round(l / 1.6));
    for (let i = 0; i < n; i++) {
      const t = (i + (i ? (rnd() - 0.5) * 0.6 : 0)) / n, pull = 1 - (0.02 + rnd() * 0.1) / Math.max(1, Math.min(w, d) / 2);
      edge.push([(from[0] + (to[0] - from[0]) * t) * pull, (from[1] + (to[1] - from[1]) * t) * pull]);
    }
  };
  const a = w / 2, b = d / 2;
  side([-a, -b], [a, -b]); side([a, -b], [a, b]); side([a, b], [-a, b]); side([-a, b], [-a, -b]);
  pen.at(0, y, 0, () => pen.slab(edge, -0.02, depth), 0, -Math.PI / 2);
  if (!drips) return;
  // Melted and refrozen lips: mostly a thin edge, now and then one long drip.
  sides(pen, w, d, (width) => {
    let x = -width / 2 + rnd() * 0.6;
    while (x < width / 2 - 0.5) {
      const end = Math.min(width / 2 - 0.02, x + between(rnd, 0.9, 3.4)), out: V2[] = [[end, y + depth * 0.7], [x, y + depth * 0.7]];
      for (let at = x; at < end - 0.12; ) {
        const step = Math.min(end - at, between(rnd, 0.12, 0.55)), long = rnd() < 0.22;
        out.push([at + step * 0.25, y - 0.03 - rnd() * 0.05], [at + step * 0.55, y - (long ? between(rnd, 0.3, 0.75) : between(rnd, 0.08, 0.2))]);
        at += step;
      }
      out.push([end, y - 0.02]);
      pen.shape(out, 0.035);
      x = end + between(rnd, 0.1, 2.6);
    }
  });
}

/**
 * Frozen spray climbing a wall that faces +z: clumps of tall curved blades, all
 * bent by the same wind. Everything stays between x -w/2 and w/2.
 */
export function frost(pen: Pen, w: number, height: number, rnd: Rnd, z = 0.05, lean = 0.2): void {
  pen.one(() => {
    let x = -w / 2;
    while (x < w / 2 - 1) {
      const l = Math.min(w / 2 - x, between(rnd, 3, 9)), blades = Math.max(3, Math.round(l * 0.9));
      for (let i = 0; i < blades; i++) {
        const t = (i + rnd()) / blades, big = Math.pow(Math.sin(Math.PI * Math.min(0.98, t * 0.85 + 0.1)), 1.3);
        const h = height * Math.max(0.12, big * between(rnd, 0.3, 1)), r = Math.min(1.1, 0.28 + h * between(rnd, 0.09, 0.16));
        const cx = Math.min(w / 2 - r, Math.max(-w / 2 + r, x + l * t)), room = lean > 0 ? w / 2 - cx : cx + w / 2;
        const bend = Math.sign(lean) * Math.min(room, Math.abs(lean) * h * between(rnd, 0.6, 1.2));
        const at = (u: number, side: number): V2 => [cx + bend * u * u + side * r * Math.pow(1 - u, 0.8) * (side < 0 ? 1 : 0.8), h * u];
        // Each blade sits a hair further out, so overlaps never flicker.
        pen.shape([at(0, 1), at(0.3, 1), at(0.62, 1), [cx + bend, h], at(0.62, -1), at(0.3, -1), at(0, -1)], z + i * 0.0015);
      }
      // A low ragged skirt ties the clump together.
      const skirt: V2[] = [[x + l, 0], [x, 0]];
      for (let k = 0; k <= 8; k++) skirt.push([x + (l * k) / 8, k % 8 ? between(rnd, 0.35, 0.9) * Math.min(1.6, height * 0.4) : 0.05]);
      pen.shape(skirt, z - 0.002);
      x += l + between(rnd, 0, 3.5);
    }
  });
}

/** Icicles hanging from y along x. */
export function icicles(pen: Pen, x0: number, x1: number, y: number, z: number, rnd: Rnd, longest = 1.1): void {
  // Clusters with bare stretches between them; an even row looks like teeth.
  for (let x = x0 + rnd() * 3; x < x1; x += between(rnd, 1.5, 7)) {
    const n = 2 + Math.floor(rnd() * 5), tall = longest * between(rnd, 0.4, 1);
    for (let i = 0; i < n && x < x1; i++, x += between(rnd, 0.1, 0.3)) {
      const l = tall * between(rnd, 0.2, 1), r = 0.03 + l * 0.05;
      pen.at(x, y - l, z, () => pen.lathe([[0.005, 0], [r, l]], 4, false));
    }
  }
}

/** Low heap of snow around the origin: a squashed, lumpy dome. */
export function drift(pen: Pen, w: number, d: number, h: number, rnd: Rnd, seg = 11): void {
  const rings = [[1, 0], [0.72, 0.5], [0.4, 0.86]] as const;
  const wobble = Array.from({ length: seg }, () => between(rnd, 0.72, 1.12));
  const ox = between(rnd, -0.12, 0.12) * w, oz = between(rnd, -0.12, 0.12) * d;
  const at = (k: number, i: number): V3 => {
    const [r, y] = rings[k], t = ((i % seg) / seg) * Math.PI * 2, s = (r * wobble[i % seg]) / 2;
    return [Math.cos(t) * s * w + ox * y, k ? y * h * (0.85 + 0.15 * wobble[(i + 3) % seg]) : -0.03, -Math.sin(t) * s * d + oz * y];
  };
  pen.one(() => {
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < seg; i++) pen.quad(at(k, i), at(k, i + 1), at(k + 1, i + 1), at(k + 1, i));
    for (let i = 0; i < seg; i++) pen.fan([at(2, i), at(2, i + 1), [ox, h, oz]]);
  });
}

/** Numbers and capitals built from straight strokes, so no font is needed. Returns the width drawn. */
export function stencil(g: CanvasRenderingContext2D, text: string, x: number, y: number, h: number): number {
  const w = h * 0.56, t = h * 0.17;
  // Segments: top, upper left, upper right, middle, lower left, lower right, bottom.
  const seg: Record<string, string> = {
    '0': '1110111', '1': '0010010', '2': '1011101', '3': '1011011', '4': '0111010', '5': '1101011', '6': '1101111', '7': '1010010', '8': '1111111', '9': '1111011',
    A: '1111110', C: '1100101', E: '1101101', F: '1101100', H: '0111110', L: '0100101', P: '1111100', U: '0110111', '-': '0001000', ' ': '0000000',
  };
  let at = x;
  for (const ch of text) {
    const on = seg[ch] ?? seg['8'];
    const bars = [
      [0, 0, w, t], [0, t * 0.35, t, h / 2 - t * 0.7], [w - t, t * 0.35, t, h / 2 - t * 0.7], [t * 0.5, h / 2 - t / 2, w - t, t],
      [0, h / 2 + t * 0.35, t, h / 2 - t * 0.7], [w - t, h / 2 + t * 0.35, t, h / 2 - t * 0.7], [0, h - t, w, t],
    ];
    bars.forEach(([bx, by, bw, bh], i) => { if (on[i] === '1') g.fillRect(at + bx, y + by, bw, bh); });
    at += w + t * 1.1;
  }
  return at - x;
}

/** A clump of parallel brush strokes, the comic's shorthand for wear. Paints on a canvas. */
export function strokes(g: CanvasRenderingContext2D, x: number, y: number, count: number, length: number, gap: number, slant: number, width: number, rnd: Rnd): void {
  for (let i = 0; i < count; i++) {
    const l = length * between(rnd, 0.35, 1), sx = x + i * gap, sy = y + between(rnd, 0, length * 0.25);
    g.beginPath();
    g.moveTo(sx - width / 2, sy);
    g.lineTo(sx + width / 2, sy);
    g.lineTo(sx + slant * l + width * 0.12, sy + l);
    g.closePath();
    g.fill();
  }
}
