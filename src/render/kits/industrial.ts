import type { Atlas } from './atlas';
import { frost, icicles, plating, railing, sides, snowcap, stencil, strokes } from './shapes';
import type { Pen } from './pen';
import type { Breakable, Look, LookContext, V2 } from './types';

// Steel, concrete and cargo: looks any industrial biome can share. A kit picks
// the ones it wants and passes its own weather.

export interface Weather {
  /** Drawn on top of flat things: snow, moss, ash, nothing. */
  top(pen: Pen, w: number, d: number, y: number, rnd: () => number): void;
  /** Hangs from the underside of walkways. */
  under(pen: Pen, x0: number, x1: number, y: number, z: number, rnd: () => number): void;
  /** Creeps up walls. */
  foot(pen: Pen, w: number, h: number, rnd: () => number): void;
}

export const WINTER: Weather = {
  top: (pen, w, d, y, rnd) => { pen.ink('main', 0.28); snowcap(pen, w, d, y, rnd); },
  under: (pen, x0, x1, y, z, rnd) => { pen.ink('main', 0.34); icicles(pen, x0, x1, y, z, rnd); },
  foot: (pen, w, h, rnd) => { pen.ink('main', 0.36); frost(pen, w, h, rnd); },
};

/** Cells the looks below print. Call from a kit's paintAtlas. */
export function paintIndustrial(atlas: Atlas, rnd: () => number): void {
  const dark = (v: number) => { const c = Math.round(255 * Math.max(0, 0.5 + v)); return `rgb(${c},${c},${c})`; };
  for (let i = 0; i < 6; i++) {
    const base = [-0.2, -0.15, -0.24, -0.1, -0.21, -0.17][i];
    atlas.paint(`plate${i}`, 288, 176, base, (g, w, h) => {
      // Old repairs: a slightly different rectangle, never outlined.
      if (i % 2) { g.fillStyle = dark(base - 0.05); g.fillRect(w * 0.1 + rnd() * 60, h * 0.15, 40 + rnd() * 70, 30 + rnd() * 60); }
      g.fillStyle = dark(base - 0.26);
      strokes(g, rnd() * w * 0.6, 0, 5 + Math.floor(rnd() * 7), h * 0.5, 7, 0.05, 3, rnd);
      if (i % 3 === 0) strokes(g, w * 0.55 + rnd() * 50, h * 0.4, 6, h * 0.3, 6, 0.25, 2.5, rnd);
      g.fillStyle = dark(base + 0.2);
      strokes(g, w * 0.2 + rnd() * w * 0.5, h * 0.25, 4, h * 0.35, 9, 0.3, 4, rnd);
    });
  }
  for (let i = 0; i < 2; i++) {
    atlas.paint(`low${i}`, 288, 112, -0.34, (g, w, h) => {
      g.fillStyle = dark(-0.48);
      strokes(g, rnd() * w * 0.4, 0, 14, h * 0.7, 9, 0.02, 4, rnd);
      g.fillStyle = dark(-0.16);
      strokes(g, w * 0.5 + rnd() * 40, h * 0.4, 7, h * 0.4, 8, 0.1, 3, rnd);
    });
  }
  // The band people run on, 2.1 m of it: clean, pale and unmistakable from afar. Close up it is worn by
  // boots: scrapes, tread prints and rivets, all thin enough to melt away with distance.
  for (let i = 0; i < 4; i++) {
    atlas.paint(`run${i}`, 320, 240, 0.4, (g, w, h) => {
      g.fillStyle = dark(-0.3);
      for (let x = 20; x < w; x += 56) { g.beginPath(); g.arc(x, h - 9, 4.2, 0, 7); g.fill(); }
      // Long scrapes along the way people run
      for (let k = 0; k < 6; k++) {
        const l = 16 + rnd() * rnd() * 90, x = 6 + rnd() * (w - l - 12), y = 44 + rnd() * (h - 60), t = 0.8 + rnd() * 1.2;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + l * 0.7, y - l * 0.26 - t); g.lineTo(x + l, y - l * 0.33); g.lineTo(x + l * 0.65, y - l * 0.2 + 1); g.fill();
      }
      if (i === 1 || i === 2) strokes(g, w * (0.12 + rnd() * 0.4), h * 0.2, 8, h * 0.4, 7, 0.4, 3, rnd);
      if (i) {
        // Two boot prints: rows of tread, a gap, then the heel
        for (const [px, py] of [[w * 0.2, h * 0.66], [w * 0.66, h * 0.42]]) {
          g.save();
          g.translate(px, py);
          g.rotate(-0.35);
          for (let b = 0; b < 9; b++) if (b !== 5 && b !== 6 && rnd() < 0.85) g.fillRect(b * 5.4, -7 + rnd() * 2, 3, (b > 6 ? 11 : 14) - rnd() * 3);
          g.restore();
        }
      }
    });
  }
  atlas.paint('hazard', 256, 48, 0.24, (g, w, h) => {
    g.fillStyle = dark(-0.42);
    for (let x = -h; x < w + h; x += 42) {
      g.beginPath(); g.moveTo(x, h); g.lineTo(x + 21, h); g.lineTo(x + 21 + h, 0); g.lineTo(x + h, 0); g.fill();
    }
  });
  atlas.paint('stripes', 96, 96, 0.2, (g, w, h) => {
    g.fillStyle = dark(-0.42);
    for (const x of [-w * 0.5, w * 0.17, w * 0.84]) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + w * 0.33, h); g.lineTo(x + w * 0.83, 0); g.lineTo(x + w * 0.5, 0); g.fill(); }
  });
  atlas.paint('grate', 192, 96, -0.12, (g, w, h) => {
    g.fillStyle = dark(-0.3);
    for (let x = 4; x < w; x += 24) g.fillRect(x, 6, 10, h - 12);
  });
  atlas.paint('vent', 96, 96, -0.2, (g, w, h) => {
    g.fillStyle = dark(-0.45);
    for (let y = 8; y < h - 6; y += 18) g.fillRect(8, y, w - 16, 9);
  });
  atlas.paint('window', 160, 96, -0.1, (g, w, h) => {
    g.fillStyle = dark(-0.46);
    g.fillRect(10, 12, w - 20, h - 30);
    g.fillStyle = dark(0.25);
    g.beginPath(); g.moveTo(w * 0.2, h - 18); g.lineTo(w * 0.32, h - 18); g.lineTo(w * 0.62, 12); g.lineTo(w * 0.5, 12); g.fill();
  });
  for (const n of ['04', '17', '32', '58']) {
    atlas.paint(`no${n}`, 128, 104, -0.17, (g, w, h) => { g.fillStyle = dark(0.34); stencil(g, n, 12, 12, h - 24); });
  }
  atlas.paint('concrete', 288, 144, 0.04, (g, w, h) => {
    g.fillStyle = dark(-0.12);
    strokes(g, 10, 0, 12, h * 0.55, 20, 0.02, 5, rnd);
    for (let i = 0; i < 8; i++) g.fillRect(rnd() * w, h * (0.4 + rnd() * 0.6), 4 + rnd() * 26, 2.5);
  });
}

const plate = (rnd: () => number) => () => `plate${Math.floor(rnd() * 6)}`;

/** Riveted bulkhead: plates between posts, a dark foot and a cap rail. */
export const bulkhead = (weather: Weather): Look => (pen, { w, h, d, rnd }) => {
  const foot = Math.min(0.5, h * 0.2), cap = Math.min(0.35, h * 0.15);
  pen.at(0, foot, 0, () => sides(pen, w, d, (l) => plating(pen, l, h - foot - cap, h > 7 ? [3.6, 3.6, 3.6, 3.6, 3.6, 3.6] : [h], plate(rnd), rnd, 5)));
  pen.ink('main', -0.3);
  pen.box(w, foot, d, 0, 0, 0, { skip: 'yY' });
  pen.box(w, cap, d, 0, h - cap, 0, { skip: 'y' });
  pen.ink('main', -0.12);
  sides(pen, w, d, (l) => {
    if (l < 3) return;
    const n = Math.max(1, Math.round(l / 5));
    for (let i = 0; i <= n; i++) pen.box(0.28, h - foot - cap, 0.12, -l / 2 + 0.14 + ((l - 0.28) * i) / n, foot, 0.05, { skip: 'zyY' });
  });
  if (h > 4) sides(pen, w, d, (l) => { if (l > 6) weather.foot(pen, l - 1, Math.min(2.6, h * 0.35), rnd); });
  weather.top(pen, w, d, h, rnd);
};

/** Dock masonry: big stone courses with a lip. */
export const masonry = (weather: Weather): Look => (pen, { w, h, d, rnd }) => {
  const lip = Math.min(0.4, h * 0.3);
  sides(pen, w, d, (l) => plating(pen, l, h - lip, Array(12).fill(1.5), () => 'concrete', rnd, 4));
  pen.ink('main', 0.1);
  pen.box(w, lip, d, 0, h - lip, 0, { bevel: 0.08, skip: 'y' });
  if (h > 3) sides(pen, w, d, (l) => { if (l > 5) weather.foot(pen, l - 1, Math.min(2, h * 0.4), rnd); });
  weather.top(pen, w - 0.3, d - 0.3, h, rnd);
};

/** How high the runnable band of a wall-run piece starts and ends, rails included. */
export interface Band { low: number; high: number }
/** The band is the same size everywhere. `at` is where its middle sits, as a share of the height. */
export const bandOf = (h: number, at = 0.5): Band => {
  const half = Math.min(3.7, h * 0.56) / 2, mid = Math.max(half, Math.min(h - half, h * at));
  return { low: mid - half, high: mid + half };
};

/** The two long sides of a wall-run piece, which always runs along z: each faces +z with x along it. */
export function runSides(pen: Pen, w: number, d: number, draw: (l: number, side: 1 | -1) => void): void {
  for (const side of [1, -1] as const) pen.at((side * w) / 2, 0, 0, () => draw(d, side), (side * Math.PI) / 2);
}

/**
 * The promise "you can run on this", the one mark all four biomes share: a pale clean band with
 * chevrons between two heavy dark rails. What carries it is each biome's own: a ship's plate, a bank
 * of pipes, a billboard, a dead titan's armour. Chevrons and rails carry light of their own, because
 * in shade pale and dark print nearly the same. Nothing else may be drawn on the band.
 * `way`: 1 or -1 where only one direction is right, and then every chevron points there.
 */
export function runBand(pen: Pen, l: number, { low, high }: Band, rnd: () => number, surface: 'main' | 'accent' = 'main', way: 1 | -1 | 0 = 0): void {
  const rail = 0.3, tall = high - low - rail * 2, cy = (low + high) / 2, s = tall * 0.34;
  const n = Math.max(1, Math.round(l / 7)), step = l / n, cell = () => pen.atlas.cell(`run${Math.floor(rnd() * 4)}`);
  for (let i = 0; i < n; i++) {
    const x = -l / 2 + i * step, mid = x + step / 2;
    pen.ink(surface);
    pen.tiled([x, low + rail, 0.02], [x + step, low + rail, 0.02], [x + step, high - rail, 0.02], [x, high - rail, 0.02], 2.1, cell, rnd);
    // Chevrons lean away from the middle of the wall, so either way along it reads as "go".
    const a = way ? way * s : mid < -0.01 ? -s : s;
    for (const k of [-0.75, 0.75]) {
      const cx = mid + k * s * 1.3, arrow = (t: number, z: number): void => {
        pen.shape([[cx - a * (0.8 - t), cy + s - Math.abs(t)], [cx - a * (0.05 + t), cy + s - Math.abs(t)], [cx + a * (0.85 - t * 1.6), cy], [cx - a * (0.05 + t), cy - s + Math.abs(t)], [cx - a * (0.8 - t), cy - s + Math.abs(t)], [cx + a * (0.1 + t * 0.9), cy]], z);
      };
      pen.ink(surface, -0.5);
      arrow(0, 0.04);
      pen.ink('lamp');
      arrow(0.17, 0.055);
    }
  }
  pen.ink(surface, -0.45);
  for (const y of [low, high - rail]) pen.box(l, rail, 0.14, 0, y, 0.05, { skip: 'z' });
  pen.ink('lamp');
  for (const y of [low + rail, high - rail - 0.09]) pen.box(l - 0.5, 0.09, 0.05, 0, y, 0.05, { skip: 'zxX' });
}

/**
 * The chevrons of a wall-run, painted on something to walk on: the same mark for the same promise. They run along z and point to -z,
 * the high end of a ramp, or with `back` to +z, the high end of something `flat`. `y` is the height of the surface.
 */
export function arrows(pen: Pen, w: number, d: number, y: number, back = false, step = 4.4): void {
  const s = Math.min(1.15, w * 0.24), n = Math.max(1, Math.floor((d - 2) / step));
  for (let i = 0; i < n; i++) pen.at(0, y, ((i + 0.5) / n - 0.5) * (d - 1.6), () => {
    // Drawn long, because you see them from low down.
    const arrow = (t: number, z: number): void => pen.shape(([[-s + t, -s * 0.9 + t], [0, s * 0.75 + t], [s - t, -s * 0.9 + t], [s - t, s * 0.1 - t * 0.9], [0, s * 1.75 - t * 1.3], [-s + t, s * 0.1 - t * 0.9]] as V2[]), z);
    pen.ink('main', -0.5); arrow(-0.16, 0.02);
    // They carry light of their own, as on the walls: in shade pale and dark print nearly the same.
    pen.ink('lamp'); arrow(0.08, 0.035);
  }, back ? Math.PI : 0, -Math.PI / 2);
}

/** Steel ramp: grated tread with cleats between two stringers. Runs along z. */
export const ramp: Look = (pen, { w, h, d }) => {
  const n = Math.max(1, Math.round(d / 2)), cell = pen.atlas.cell('grate');
  pen.one(() => { for (let i = 0; i < n; i++) { const z = d / 2 - (d * i) / n, e = d / n; pen.quad([-w / 2, h, z], [w / 2, h, z], [w / 2, h, z - e], [-w / 2, h, z - e], cell); } });
  pen.ink('main', 0.2);
  for (let i = 1; i < d / 1.2; i++) pen.box(w - 0.5, 0.05, 0.12, 0, h, -d / 2 + i * 1.2, { skip: 'y' });
  pen.ink('main', -0.25);
  pen.box(w, h, d, 0, 0, 0, { skip: 'Y' });
  for (const s of [-1, 1]) pen.box(0.22, h + 0.14, d, s * (w / 2 - 0.11), 0, 0, { skip: 'y' });
};

/** Raised steel deck. `rails` puts handrails along the open edges; you run straight through them. */
export const deck = (weather: Weather, rails: boolean): Look => (pen, box: LookContext) => {
  const { w, h, d, rnd } = box, long = w >= d;
  pen.at(0, 0, 0, () => {
    const L = long ? w : d, W = long ? d : w;
    const n = Math.max(1, Math.round(L / 3)), cell = pen.atlas.cell('grate');
    pen.one(() => { for (let i = 0; i < n; i++) { const x = -L / 2 + (L * i) / n, e = L / n; pen.quad([x, h, W / 2], [x + e, h, W / 2], [x + e, h, -W / 2], [x, h, -W / 2], cell); } });
    pen.ink('main', -0.3);
    pen.box(L, h, W, 0, 0, 0, { skip: 'Y' });
    // I-beam edges and joists below
    pen.ink('main', -0.16);
    for (const s of [-1, 1]) pen.box(L, 0.1, 0.1, 0, h - 0.1, s * (W / 2 + 0.03), { skip: '' });
    pen.ink('main', -0.4);
    for (let i = 0; i <= n; i++) pen.box(0.16, 0.24, W * 0.96, -L / 2 + 0.1 + ((L - 0.2) * i) / n, -0.14, 0, { skip: 'Y' });
    // Trodden snow along the edges only, so the grating shows where people walk.
    pen.ink('main', 0.28);
    for (const s of [-1, 1]) {
      for (let x = -L / 2 + rnd() * 3; x < L / 2 - 2; x += 3 + rnd() * 6) {
        const l = Math.min(L / 2 - x, 1.5 + rnd() * 3);
        pen.at(0, h, s * (W / 2 - 0.22), () => pen.slab([[x, -0.2], [x + l, -0.2], [x + l * 0.8, 0.12 + rnd() * 0.2], [x + l * 0.3, 0.2]], 0, 0.07), 0, -Math.PI / 2);
      }
      weather.under(pen, -L / 2, L / 2, 0, s * (W / 2 - 0.05), rnd);
    }
    if (!rails) return;
    const local = (x: number, z: number): [number, number] => (long ? [x, z] : [z, -x]);
    const post = 2, m = Math.max(1, Math.round(L / post));
    pen.ink('main', -0.32);
    for (const s of [-1, 1]) {
      let from: number | null = null;
      for (let i = 0; i <= m; i++) {
        const x = -L / 2 + (L * (i + 0.5)) / m, [px, pz] = local(x, s * (W / 2 + 0.4));
        const open = i < m && !box.occupied(px, h - 0.05, pz) && !box.occupied(px, h + 0.7, pz);
        if (open && from === null) from = -L / 2 + (L * i) / m;
        if (!open && from !== null) { railing(pen, from, -L / 2 + (L * i) / m, s * (W / 2 - 0.06), h); from = null; }
      }
    }
  }, long ? 0 : Math.PI / 2);
};

/** Square steel column with gussets, for holding walkways up. */
export const pillar: Look = (pen, { w, h, d }) => {
  const a = Math.max(w * 0.82, w - 0.16), b = Math.max(d * 0.82, d - 0.16);
  pen.ink('main', -0.22);
  pen.box(a, h, b, 0, 0, 0, { skip: 'yY', bevel: Math.min(0.08, w * 0.08) });
  pen.ink('main', -0.34);
  for (const y of [0, h - 0.35]) pen.box(w, 0.35, d, 0, y, 0, {});
  for (let y = 2.2; y < h - 1; y += 2.4) pen.box(w - 0.04, 0.18, d - 0.04, 0, y, 0, {});
  if (h > 3.5) sides(pen, a, b, (l) => pen.at(0, 0, 0.012, () => pen.quad([-l / 2 + 0.05, 0.7, 0], [l / 2 - 0.05, 0.7, 0], [l / 2 - 0.05, 1.3, 0], [-l / 2 + 0.05, 1.3, 0], pen.atlas.cell('stripes'))));
};

/** Low wall with a sloped face, striped so it reads as cover. */
export const barrier: Look = (pen, { w, h, d }) => {
  pen.ink('main', 0.06);
  const long = w >= d, L = long ? w : d, W = long ? d : w;
  // Only slightly narrower at the top, because bullets meet the full box.
  const mid = W / 2 - Math.min(0.1, W * 0.14), top = mid - Math.min(0.03, W * 0.04);
  pen.at(0, 0, 0, () => {
    const side: V2[] = [[-W / 2, 0], [W / 2, 0], [W / 2, h * 0.28], [mid, h * 0.5], [top, h], [-top, h], [-mid, h * 0.5], [-W / 2, h * 0.28]];
    pen.at(0, 0, 0, () => pen.slab(side, -L / 2, L / 2, true), Math.PI / 2);
    const cell = pen.atlas.cell('hazard');
    for (const s of [0, Math.PI]) pen.at(0, 0, 0, () => pen.quad([-L / 2 + 0.1, h * 0.62, mid + 0.01], [L / 2 - 0.1, h * 0.62, mid + 0.01], [L / 2 - 0.1, h * 0.9, mid - 0.005], [-L / 2 + 0.1, h * 0.9, mid - 0.005], cell), s);
  }, long ? 0 : Math.PI / 2);
};

/** Shipping container of any size: heavy frame, recessed sides, doors on the short ends. */
export const container = (weather: Weather): Look => (pen, { w, h, d, rnd }) => {
  // Three liveries: navy, steel blue, bare pale metal.
  const pick = rnd(), ink = pick < 0.45 ? (v: number) => pen.ink('accent', v) : pick < 0.75 ? (v: number) => pen.ink('main', v - 0.14) : (v: number) => pen.ink('main', v + 0.03);
  const long = w >= d, L = long ? w : d, W = long ? d : w, post = Math.min(0.36, h * 0.14), inset = 0.1;
  pen.at(0, 0, 0, () => {
    ink(-0.1);
    pen.box(L - inset * 2, h - 0.1, W - inset * 2, 0, 0.05, 0, { skip: 'y' });
    ink(0.05);
    for (const x of [-1, 1]) for (const z of [-1, 1]) pen.box(post, h, post, x * (L / 2 - post / 2), 0, z * (W / 2 - post / 2), { bevel: 0.1, skip: 'y' });
    for (const y of [0.02, h - post * 0.8]) {
      for (const z of [-1, 1]) pen.box(L - post * 2, post * 0.8, post * 0.7, 0, y, z * (W / 2 - post * 0.35), { bevel: 0.09, skip: 'xX' });
      for (const x of [-1, 1]) pen.box(post * 0.7, post * 0.8, W - post * 2, x * (L / 2 - post * 0.35), y, 0, { bevel: 0.09, skip: 'zZ' });
    }
    const ribs = Math.max(2, Math.round((L - 1) / 1.5)), y0 = post, tall = h - post * 1.9;
    for (const s of [0, Math.PI]) {
      pen.at(0, 0, 0, () => {
        ink(0);
        for (let i = 0; i < ribs; i++) pen.box(0.34, tall, inset * 0.8, -L / 2 + post + ((L - post * 2) * (i + 0.5)) / ribs, y0, W / 2 - inset * 0.6, { skip: 'zyY' });
        // Number panel, painted straight on
        const pw = 1.5, ph = Math.min(1.1, tall * 0.5), px = L / 2 - post - 1.1;
        if (L > 4 && pick >= 0.45) pen.at(0, 0, W / 2 - 0.012, () => pen.quad([px - pw / 2, h * 0.5 - ph / 2, 0], [px + pw / 2, h * 0.5 - ph / 2, 0], [px + pw / 2, h * 0.5 + ph / 2, 0], [px - pw / 2, h * 0.5 + ph / 2, 0], pen.atlas.cell(`no${['04', '17', '32', '58'][Math.floor(rnd() * 4)]}`)));
      }, s);
      pen.at(0, 0, 0, () => {
        // Door leaves and locking bars
        ink(-0.06);
        for (const k of [-1, 1]) pen.box(W / 2 - post, tall, 0.04, k * (W / 4 - post / 2), y0, L / 2 - inset + 0.01, { skip: 'z' });
        ink(0.12);
        for (const k of [-0.62, -0.25, 0.25, 0.62]) pen.box(0.07, tall, 0.07, (k * W) / 2, y0, L / 2 - 0.05, { skip: 'yY' });
      }, s + Math.PI / 2);
    }
  }, long ? 0 : Math.PI / 2);
  weather.top(pen, w - 0.06, d - 0.06, h, rnd);
};

/** Cargo box with a braced frame. */
export const crate: Look = (pen, { w, h, d, rnd }) => {
  const t = Math.min(w, h, d) * 0.13, pick = rnd() < 0.5;
  pen.ink(pick ? 'accent' : 'main', pick ? 0 : -0.16);
  pen.box(w - t * 0.7, h - t * 0.5, d - t * 0.7, 0, t * 0.2, 0, { skip: 'y' });
  pen.ink(pick ? 'accent' : 'main', pick ? 0.14 : 0.02);
  sides(pen, w, d, (l) => {
    const z = -t * 0.35, o = { skip: 'z', bevel: t * 0.15 };
    for (const y of [0, h - t]) pen.box(l, t, t * 0.7, 0, y, z, o);
    for (const x of [-1, 1]) pen.box(t, h - t * 2, t * 0.7, x * (l / 2 - t / 2), t, z, { ...o, skip: 'zyY' });
    pen.bar([-l / 2 + t, t, z], [l / 2 - t, h - t, z], t * 0.8, t * 0.45);
  });
  pen.quad([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]);
};

/** Fuel drums standing in the box. */
export const drums: Look = (pen, { w, h, d, rnd }) => {
  const r0 = Math.min(w, d, h * 0.72) / 2, nx = Math.max(1, Math.round(w / (r0 * 2))), nz = Math.max(1, Math.round(d / (r0 * 2)));
  const r = Math.min(w / nx, d / nz) / 2;
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    pen.ink(rnd() < 0.6 ? 'accent' : 'main', rnd() * 0.16 - 0.06);
    pen.at((i + 0.5) * (w / nx) - w / 2, 0, (k + 0.5) * (d / nz) - d / 2, () => {
      pen.lathe([[r * 0.93, 0], [r, 0.04], [r, h * 0.31], [r * 0.93, h * 0.34], [r, h * 0.37], [r, h * 0.64], [r * 0.93, h * 0.67], [r, h * 0.7], [r, h * 0.97], [r * 0.9, h]], 12);
    });
  }
};

/** Site office: windows, a door and a roof lip. Breaks. */
export const cabin = (weather: Weather): Look => (pen, { w, h, d, rnd }) => {
  pen.ink('main', 0.02);
  pen.box(w - 0.16, h - 0.2, d - 0.16, 0, 0, 0, { skip: 'yY', bevel: 0 });
  pen.ink('main', -0.28);
  pen.box(w, 0.35, d, 0, 0, 0, { skip: 'y' });
  pen.box(w, 0.28, d, 0, h - 0.28, 0, {});
  for (const x of [-1, 1]) for (const z of [-1, 1]) pen.box(0.2, h, 0.2, x * (w / 2 - 0.1), 0, z * (d / 2 - 0.1), { skip: 'yY' });
  const cell = pen.atlas.cell('window');
  sides(pen, w, d, (l, side) => {
    const n = Math.max(1, Math.floor(l / 2.1)), top = Math.min(h - 0.6, 2.3), low = top - 1.1;
    for (let i = 0; i < n; i++) {
      const x = -l / 2 + (l * (i + 0.5)) / n;
      if (side === 0 && i === 0) { pen.ink('main', -0.16); pen.box(0.95, 2, 0.1, x, 0.35, -0.03, { skip: 'z' }); continue; }
      pen.box(1.6, 0.1, 0.16, x, low - 0.1, -0.03, { skip: 'z' });
      pen.quad([x - 0.75, low, 0], [x + 0.75, low, 0], [x + 0.75, top, 0], [x - 0.75, top, 0], cell);
    }
  });
  weather.top(pen, w, d, h, rnd);
};

/** Generator or pump: a louvred block on skids. */
export const machine: Look = (pen, { w, h, d }) => {
  pen.ink('main', -0.34);
  pen.box(w, 0.25, d, 0, 0, 0, {});
  pen.ink('accent', 0.08);
  pen.box(w - 0.1, h - 0.45, d - 0.1, 0, 0.25, 0, { bevel: 0.12, skip: 'y' });
  const cell = pen.atlas.cell('vent');
  sides(pen, w - 0.1, d - 0.1, (l) => {
    const n = Math.max(1, Math.floor(l / 1.4)), s = Math.min(1, h - 1);
    for (let i = 0; i < n; i++) { const x = -l / 2 + (l * (i + 0.5)) / n; pen.quad([x - s / 2, 0.55, 0.02], [x + s / 2, 0.55, 0.02], [x + s / 2, 0.55 + s, 0.02], [x - s / 2, 0.55 + s, 0.02], cell); }
  });
  pen.ink('main', -0.2);
  pen.cyl(Math.min(w, d) * 0.16, 0.2, w * 0.2, h - 0.2, 0, 12);
};

export const industrialBreakables = (weather: Weather): Record<string, Breakable> => ({
  container: { draw: container(weather), chunks: 14, bits: 'metal' },
  crate: { draw: crate, chunks: 8, bits: 'metal' },
  drums: { draw: drums, chunks: 8, bits: 'metal' },
  barrier: { draw: barrier, chunks: 7, bits: 'concrete' },
  cabin: { draw: cabin(weather), chunks: 16, bits: 'metal' },
  machine: { draw: machine, chunks: 9, bits: 'metal' },
});
