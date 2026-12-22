import { grey, type Atlas } from '../atlas';
import { cable, chain, drift, frost, lattice, railing, snowcap, strokes } from '../shapes';
import type { Pen } from '../pen';
import type { Look, Prop, V2, V3 } from '../types';

// Everything standing around in a frozen dock.

/** Harbour crane on a pedestal. `reach` is the jib's horizontal run, along +x. */
export function crane(pen: Pen, base: number, reach: number, rise: number, hook: number): void {
  pen.ink('main', -0.24);
  pen.lathe([[2.4, 0], [1.7, 1.2], [1.45, base * 0.55], [1.45, base - 1.2], [2.1, base]], 10);
  for (const y of [base * 0.45, base * 0.8]) {
    pen.lathe([[2.6, y], [2.8, y + 0.25], [1.4, y + 0.25]], 10, false);
    pen.one(() => { for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, b = ((i + 1) / 10) * Math.PI * 2; for (const r of [0.6, 1.15]) pen.bar([Math.sin(a) * 2.7, y + r, Math.cos(a) * 2.7], [Math.sin(b) * 2.7, y + r, Math.cos(b) * 2.7], 0.08); pen.bar([Math.sin(a) * 2.7, y, Math.cos(a) * 2.7], [Math.sin(a) * 2.7, y + 1.2, Math.cos(a) * 2.7], 0.08); } });
  }
  // House, counterweight, A-frame
  pen.ink('main', -0.14);
  pen.box(7, 3.4, 4.2, -1.2, base, 0, { bevel: 0.3 });
  pen.ink('main', -0.4);
  pen.box(2.6, 1.3, 4.3, 1.1, base + 1.4, 0, { skip: 'yYx' });
  pen.box(2.2, 2.4, 4.6, -5, base - 0.4, 0, { bevel: 0.2 });
  pen.ink('main', 0.28);
  pen.box(7.2, 0.18, 4.4, -1.2, base + 3.4, 0);
  const foot: V3 = [2, base + 1, 0], tip: V3 = [reach, base + rise, 0], peak: V3 = [-1.8, base + 9.5, 0];
  pen.ink('main', -0.3);
  for (const z of [-1.4, 1.4]) { pen.bar([0.6, base + 3.4, z], [peak[0], peak[1], z * 0.3], 0.3); pen.bar([-4, base + 3.4, z], [peak[0], peak[1], z * 0.3], 0.24); }
  lattice(pen, foot, tip, 2.4, 0.9, Math.round(Math.hypot(reach, rise) / 2.6), 0.24);
  for (const z of [-0.5, 0.5]) {
    pen.tube([[peak[0], peak[1], z], [tip[0], tip[1] + 0.4, z]], 0.07, 4);
    pen.tube([[peak[0], peak[1], z], [reach * 0.55, base + 1 + (rise - 1) * 0.55 + 1, z]], 0.06, 4);
    pen.tube([[tip[0], tip[1], z * 0.4], [tip[0], hook + 2, z * 0.4]], 0.05, 4);
  }
  hookBlock(pen, tip[0], hook, 0);
}

function hookBlock(pen: Pen, x: number, y: number, z: number): void {
  pen.ink('main', -0.36);
  pen.at(x, y, z, () => {
    pen.box(0.9, 1.5, 0.6, 0, 0.9, 0, { bevel: 0.18 });
    pen.one(() => { const r = 0.55; for (let i = 0; i < 6; i++) { const a = -0.6 + i * 0.75, b = a + 0.75; pen.bar([Math.cos(a) * r - 0.1, 0.2 - Math.sin(a) * r, 0], [Math.cos(b) * r - 0.1, 0.2 - Math.sin(b) * r, 0], 0.22); } });
  });
}

/** Rail-mounted gantry. The legs stand at x -15 and 15, z -4 and 4; make them pillars in the arena if they should block. */
export const gantry: Prop = (pen, { rnd }) => {
  const h = 19, half = 15;
  pen.ink('main', -0.12);
  for (const x of [-half, half]) {
    for (const z of [-4, 4]) {
      pen.ink('main', -0.3);
      pen.box(1.6, 1.1, 2.6, x, 0, z, { bevel: 0.2 });
      pen.ink('main', -0.1);
      pen.bar([x, 1, z], [x, h, z * 0.55], 0.9, 0.9);
    }
    pen.ink('main', -0.26);
    for (const [y0, y1] of [[2, 8], [8, 14]]) { pen.bar([x, y0, -3.7], [x, y1, 2.9], 0.26); pen.bar([x, y0, 3.7], [x, y1, -2.9], 0.26); pen.box(0.5, 0.5, 6.6, x, y1, 0); }
  }
  pen.ink('main', -0.04);
  for (const z of [-2, 2]) {
    pen.box(half * 2 + 14, 1.7, 0.8, 0, h, z, { bevel: 0.12 });
    pen.ink('main', 0.3);
    pen.at(0, 0, z, () => snowcap(pen, half * 2 + 13.6, 0.8, h + 1.7, rnd, 0.14));
    pen.ink('main', -0.04);
  }
  pen.ink('main', -0.3);
  for (let x = -half - 6; x <= half + 6; x += 3) pen.box(0.3, 0.4, 3.4, x, h + 0.3, 0);
  // Trolley, cab and hook
  pen.ink('main', -0.2);
  pen.box(4, 1.2, 5, 4, h + 1.9, 0, { bevel: 0.2 });
  pen.box(2.2, 2.4, 2.2, 7.2, h - 2.6, 0, { bevel: 0.25 });
  pen.ink('main', -0.46);
  pen.box(2.26, 1, 1.7, 7.2, h - 1.8, 0, { skip: 'yYzZ' });
  pen.box(1.7, 1, 2.26, 7.2, h - 1.8, 0, { skip: 'yYxX' });
  pen.ink('main', -0.36);
  for (const z of [-0.4, 0.4]) pen.tube([[4, h + 1.9, z], [4, 11.6, z]], 0.06, 4);
  hookBlock(pen, 4, 9.4, 0);
  pen.at(-9, h, 0, () => chain(pen, 8));
  pen.ink('main', -0.3);
  railing(pen, -half - 6, half + 6, 2.5, h + 1.7, 1.1, 2.4);
};

/** Tall light mast. The lamps are pale, never warm, so only enemies are warm. */
export const floodlight: Prop = (pen) => {
  pen.ink('main', -0.34);
  pen.box(1.5, 0.7, 1.5, 0, 0, 0, { bevel: 0.15 });
  lattice(pen, [0, 0.6, 0], [0, 10, 0], 0.9, 0.55, 6, 0.11);
  pen.at(0, 10.2, 0.2, () => {
    pen.ink('main', -0.3);
    pen.box(4, 0.22, 0.3, 0, -0.2, -0.2);
    for (const y of [0.15, 1.35]) for (const x of [-1.4, 0, 1.4]) {
      pen.ink('main', -0.3);
      pen.box(1.15, 1, 0.5, x, y, -0.1, { bevel: 0.1 });
      pen.ink('lamp');
      pen.quad([x - 0.42, y + 0.14, 0.17], [x + 0.42, y + 0.14, 0.17], [x + 0.42, y + 0.86, 0.17], [x - 0.42, y + 0.86, 0.17]);
    }
  }, 0, 0.42);
};

/** Chains hang down from the point they are placed at. */
export const chains: Prop = (pen, { rnd }) => {
  pen.ink('main', -0.42);
  chain(pen, 7 + rnd() * 2);
  pen.at(1.1, 0, 0.4, () => chain(pen, 3.5 + rnd() * 2), 1);
};

// Big finds lie frozen into the ground, ankle deep: props have no collision, so nothing on the
// floor that is thicker than a pole may look solid at body height.

export const anchor: Prop = (pen, { rnd }) => {
  pen.at(0, 0, 1.6, () => {
    pen.ink('main', -0.34);
    pen.box(0.5, 4.2, 0.4, 0, 0, 0, { bevel: 0.1 });
    pen.box(2.6, 0.4, 0.34, 0, 3.4, 0, { bevel: 0.1 });
    for (const s of [-1, 1]) {
      pen.bar([0, 0.25, 0], [s * 1.3, 0.7, 0], 0.5, 0.36, true);
      pen.bar([s * 1.2, 0.55, 0], [s * 1.75, 1.7, 0], 0.44, 0.34, true);
      pen.slab([[s * 1.2, 1.2], [s * 2.15, 1.35], [s * 1.95, 2.3]], -0.2, 0.22, true);
    }
    pen.at(0, 4.5, 0, () => pen.one(() => { for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, b = ((i + 1) / 8) * Math.PI * 2; pen.bar([Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0], [Math.cos(b) * 0.45, Math.sin(b) * 0.45, 0], 0.16); } }));
  }, 0, -Math.PI / 2);
  pen.ink('ground', 0.1);
  pen.at(1.5, 0, 0.7, () => drift(pen, 3, 2, 0.24, rnd));
};

/** Ship's screw, face up. */
export const propeller: Prop = (pen, { rnd }) => {
  pen.ink('main', -0.16);
  pen.lathe([[1.05, 0], [0.98, 0.16], [0.6, 0.27], [0.05, 0.32]], 12);
  const blade: V2[] = [[0, -0.5], [1, -1.15], [2.2, -1.1], [2.9, -0.2], [2.6, 0.7], [1.4, 0.95], [0, 0.45]];
  for (let i = 0; i < 4; i++) {
    pen.ink('main', i % 2 ? -0.02 : -0.14);
    pen.at(0, 0, 0, () => pen.at(0.7, 0.06, 0, () => pen.slab(blade, -0.1, 0.06), 0, -Math.PI / 2 + 0.12), 0.4 + (i / 4) * Math.PI * 2);
  }
  pen.ink('ground', 0.1);
  pen.at(2, 0, 1.7, () => drift(pen, 3.4, 2.4, 0.26, rnd));
};

export const snowdrift: Prop = (pen, { rnd }) => {
  pen.ink('ground', 0.12);
  drift(pen, 5 + rnd() * 3, 2.6 + rnd(), 0.35 + rnd() * 0.15, rnd);
  pen.at(1.8, 0, 0.9, () => drift(pen, 3, 1.7, 0.25, rnd));
};

export const bollard: Prop = (pen) => {
  pen.ink('main', -0.34);
  pen.box(1.1, 0.12, 1.1, 0, 0, 0);
  pen.lathe([[0.34, 0.1], [0.28, 0.6], [0.44, 0.72], [0.44, 0.92], [0.3, 1]], 10);
};

/** What is left of a cable reel: one flange in the snow with the last turns of cable on it. */
export const cableReel: Prop = (pen, { rnd }) => {
  pen.ink('main', -0.1);
  pen.lathe([[1.1, 0], [1.1, 0.13]], 14);
  pen.ink('accent', -0.1);
  for (const [r, y] of [[0.86, 0.13], [0.74, 0.21]]) pen.lathe([[r, y], [r + 0.05, y + 0.04], [r, y + 0.09], [r - 0.2, y + 0.09]], 12, false);
  pen.ink('main', -0.36);
  pen.lathe([[0.3, 0.13], [0.26, 0.3]], 8);
  pen.tube([[0.84, 0.18, 0.2], [1.3, 0.06, 0.8], [2.2, 0.05, 0.9], [2.9, 0.05, 0.3]], 0.05, 5);
  pen.ink('ground', 0.1);
  pen.at(-0.9, 0, 0.5, () => drift(pen, 1.9, 1.4, 0.22, rnd));
};

/** Cables slung overhead along x, 24 m long, hanging from the point they are placed at. */
export const cables: Prop = (pen, { rnd }) => {
  pen.ink('main', -0.44);
  for (let i = 0; i < 3; i++) cable(pen, [-12, i * 0.2, i * 0.5 - 0.5], [12, i * 0.3, 0.4 - i * 0.4], 1.6 + rnd() * 1.4, 0.05, 12);
};

/** Icicles for the underside of anything, 6 m along x. */
export const icicleRow: Prop = (pen, { rnd }) => {
  pen.ink('main', 0.34);
  for (let x = -3; x < 3; x += 0.25 + rnd() * 0.5) { const l = 0.4 + rnd() * rnd() * 2.2; pen.at(x, -l, (rnd() - 0.5) * 0.3, () => pen.lathe([[0.005, 0], [0.05 + l * 0.06, l]], 4, false)); }
};

/** The paint values ice facets come in, dark to light. Each has a cell of its own. */
const ICE = [-0.24, -0.1, 0.06, 0.22];
export function paintIce(atlas: Atlas, rnd: () => number): void {
  /** One crack wandering off from a point, with a few side branches. */
  const crack = (g: CanvasRenderingContext2D, x: number, y: number, turn: number, steps: number, width: number): void => {
    for (let i = 0; i < steps; i++) {
      const l = 14 + rnd() * 26, a = turn + (rnd() - 0.5) * 0.9, nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l;
      g.lineWidth = Math.max(0.8, width * (1 - i / steps));
      g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      if (steps > 3 && rnd() < 0.4) crack(g, nx, ny, a + (rnd() < 0.5 ? 0.9 : -0.9), 3, width * 0.6);
      x = nx; y = ny;
    }
  };
  ICE.forEach((v, i) => atlas.paint(`ice${i}`, 232, 232, v, (g, w, h) => {
    g.fillStyle = grey(v + 0.2);
    strokes(g, w * (0.1 + rnd() * 0.5), h * 0.08, 6, h * 0.45, 13, 0.35, 6, rnd);
    g.fillStyle = g.strokeStyle = grey(v - 0.3);
    crack(g, w * rnd(), 0, 1.2 + rnd() * 0.7, 9, 3.4);
    crack(g, w * (0.2 + rnd() * 0.5), h * 0.6, rnd() * 6, 5, 2.4);
    // Air trapped while it froze, rising in strings
    for (let k = 0; k < 3; k++) {
      const x = w * (0.12 + rnd() * 0.76), y = h * (0.35 + rnd() * 0.5);
      for (let b = 0; b < 5; b++) { g.beginPath(); g.arc(x + (rnd() - 0.5) * 7, y - b * 13, 4.4 - b * 0.7, 0, 7); g.fill(); }
    }
  }));
  // One row of rivets, 2.4 m of it: a lapped seam as it looks from a ladder
  atlas.paint('rivets', 260, 44, -0.24, (g, w, h) => {
    g.fillStyle = grey(-0.44);
    g.fillRect(0, h - 5, w, 5);
    for (let x = 13; x < w; x += 26) { g.fillStyle = grey(-0.5); g.beginPath(); g.arc(x + 1.5, h * 0.48 + 2, 8.5, 0, 7); g.fill(); g.fillStyle = grey(0.12); g.beginPath(); g.arc(x, h * 0.45, 7, 0, 7); g.fill(); }
  });
  // Lake ice from above, 3 m of it
  for (let i = 0; i < 3; i++) {
    atlas.paint(`sheet${i}`, 300, 300, -0.16, (g, w, h) => {
      g.fillStyle = grey(0.1);
      strokes(g, w * rnd() * 0.5, h * 0.1, 5, h * 0.75, 22, 0.45, 13, rnd);
      g.fillStyle = g.strokeStyle = grey(-0.44);
      crack(g, w * rnd(), h * 0.05, 0.8 + rnd() * 1.4, 10, 3.6);
      if (i) crack(g, w * 0.1, h * rnd(), -0.3 + rnd() * 0.6, 7, 2.6);
      for (let k = 0; k < 14; k++) { g.beginPath(); g.arc(w * rnd(), h * rnd(), 1.2 + rnd() * 3, 0, 7); g.fill(); }
      g.lineWidth = 1.4;
      for (let k = 0; k < 4; k++) { const x = w * rnd(), y = h * rnd(); g.beginPath(); g.arc(x, y, 60 + rnd() * 120, rnd() * 6, rnd() * 6 + 0.5); g.stroke(); }
    });
  }
}

/** Glacier ice filling its box: vertical facets, bright edges, a ragged top. Thin boxes are frozen puddles. */
export const ice: Look = (pen, { w, h, d, rnd }) => {
  if (h < 0.3) return sheet(pen, w, h, d, rnd);
  const inset = Math.min(0.3, Math.min(w, d) * 0.12), cap = Math.min(0.4, h * 0.2);
  // Only the corners are cut, by less than a hand's width at the sides, because shots meet the full box.
  // The middle of each side stands proud instead, and that is what makes it look hewn.
  const a = w / 2, b = d / 2, c = Math.min(0.32, Math.min(a, b) * 0.4), out = Math.min(0.13, Math.min(a, b) * 0.1), skew = () => (rnd() - 0.5) * 0.9;
  const plan: V2[] = [[-a + c, b], [skew() * a, b + out], [a - c, b], [a, b - c], [a + out, skew() * b], [a, -b + c], [a - c, -b], [skew() * a, -b - out], [-a + c, -b], [-a, -b + c], [-a - out, skew() * b], [-a, b - c]];
  const ring = (y: number, pull: number): V3[] => plan.map(([x, z]) => [x * (1 - pull / a), y, z * (1 - pull / b)]);
  const low = ring(0, 0), high = ring(h - cap, 0), top = ring(h, inset);
  const n = low.length, cell = (k: number) => () => pen.atlas.cell(`ice${k}`);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, v = Math.floor(rnd() * 3), part = 6000 + (i % 3);
    // A slanted split gives every facet a second tone.
    const t0 = 0.15 + rnd() * 0.7, t1 = 0.15 + rnd() * 0.7, mid = (k: number, t: number): V3 => [low[k][0], (h - cap) * t, low[k][2]];
    pen.as(part, () => pen.tiled(low[i], low[j], mid(j, t1), mid(i, t0), 1.7, cell(v), rnd));
    pen.as(part, () => pen.tiled(mid(i, t0), mid(j, t1), high[j], high[i], 1.7, cell(v + 1), rnd));
    pen.ink('main', 0.36);
    pen.as(6010, () => pen.quad(high[i], high[j], top[j], top[i]));
  }
  pen.ink('main', 0.3);
  pen.fan(top);
};

function sheet(pen: Pen, w: number, h: number, d: number, rnd: () => number): void {
  pen.tiled([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2], 2.6, () => pen.atlas.cell(`sheet${Math.floor(rnd() * 3)}`), rnd);
  pen.ink('main', 0.3);
  pen.box(w, h, d, 0, 0, 0, { skip: 'yY' });
  // Snow blown across it in tongues, all by the same wind, thickest at the rim
  pen.ink('ground', 0.1);
  for (let i = 0; i < (w * d) / 26; i++) {
    const l = Math.min(w * 0.45, 2 + rnd() * 6), t = 0.4 + rnd() * 1.1, edge = rnd() < 0.6;
    const x = (rnd() - 0.5) * (w - l), z = edge ? (rnd() < 0.5 ? -1 : 1) * (d / 2 - t * 0.6) : (rnd() - 0.5) * (d - t * 2);
    const tongue: V2[] = [];
    for (let k = 0; k <= 5; k++) tongue.push([-l / 2 + (l * k) / 5, -t * (k % 5 ? 0.3 + rnd() * 0.25 : 0.05)]);
    for (let k = 5; k >= 0; k--) tongue.push([-l / 2 + (l * k) / 5 - (k % 2 ? l * 0.09 : 0), t * (k % 5 ? 0.2 + rnd() * 0.35 : 0.06)]);
    pen.at(x, h + 0.012, z, () => pen.shape(tongue), 0, -Math.PI / 2);
  }
}

/** Rows of timber and concrete blocks a hull rests on. */
export const keelblock: Look = (pen, { w, h, d, rnd }) => {
  const layers = Math.max(1, Math.round(h / 0.7)), each = h / layers;
  for (let i = 0; i < layers; i++) {
    const cross = i % 2 === 0, n = Math.max(2, Math.round((cross ? w : d) / 0.9));
    pen.ink('main', -0.16 + (i % 2) * 0.12 + (rnd() - 0.5) * 0.06);
    for (let k = 0; k < n; k++) {
      const s = (cross ? w : d) / n, at = (k + 0.5) * s - (cross ? w : d) / 2;
      if (cross) pen.box(s - 0.06, each, d, at, i * each, 0, { skip: 'yY' });
      else pen.box(w, each, s - 0.06, 0, i * each, at, { skip: 'yY' });
    }
  }
  pen.ink('main', 0.28);
  pen.quad([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]);
  pen.ink('main', 0.34);
  if (w > 3) pen.at(0, 0, d / 2, () => frost(pen, w - 0.4, h * 0.7, rnd, 0.03));
};
