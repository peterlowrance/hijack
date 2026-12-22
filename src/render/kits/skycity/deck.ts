import { wallrun, type Weather } from '../industrial';
import { cable, plating, railing } from '../shapes';
import type { Pen } from '../pen';
import type { Look, LookContext, V2 } from '../types';
import { joints } from './paint';

// What you walk on in Sky City, and what keeps it up.

type Rnd = () => number;
/** Too high for snow, moss or dust. */
export const CLEAR: Weather = { top() {}, under() {}, foot() {} };
/**
 * Paint for solid black. Not lower: under about -0.3 in total the ink shader's shadow curve
 * flips over and prints white, which happens first on faces turned away from the sun.
 */
export const BLACK = -0.36;
/** Sides 0, 1 and 3 see enough sun to need, and stand, more. Only for things that are never turned. */
export const black = (side: number): number => (side === 2 ? BLACK : -0.5);
export const walls = (rnd: Rnd) => () => `wall${Math.floor(rnd() * 4)}`;
export const golds = (rnd: Rnd) => () => `gold${Math.floor(rnd() * 2)}`;

interface Run { from: number; to: number; railed: boolean }

/** The stretches of one side of a floor that hang over nothing. Side numbers are those of `sides`. */
function openRuns({ w, d, h, occupied }: LookContext, side: number): Run[] {
  const turn = [0, Math.PI / 2, Math.PI, -Math.PI / 2][side], c = Math.cos(turn), s = Math.sin(turn);
  const long = side % 2 ? d : w, half = (side % 2 ? w : d) / 2, n = Math.max(1, Math.round(long / 0.5));
  const taken = (u: number, y: number, o: number) => occupied(u * c + (half + o) * s, y, -u * s + (half + o) * c);
  const out: Run[] = [];
  for (let i = 0; i < n; i++) {
    const from = -long / 2 + (long * i) / n, to = from + long / n, u = (from + to) / 2;
    if (taken(u, h - 0.5, 0.3)) continue;
    const railed = taken(u, h + 0.7, -0.3), last = out[out.length - 1];
    if (last && last.railed === railed && Math.abs(last.to - from) < 0.01) last.to = to;
    else out.push({ from, to, railed });
  }
  return out;
}

/** Side of a deck that was built to end here: cladding under a pale cornice. */
function fascia(pen: Pen, l: number, h: number, rnd: Rnd): void {
  pen.ink('main');
  pen.at(0, 0.1, 0, () => plating(pen, l, h - 0.55, [h], walls(rnd), rnd, 6, 2));
  pen.ink('main', BLACK);
  pen.box(l, 0.12, 0.08, 0, 0, 0.01, { skip: 'zxX' });
  pen.ink('main', 0.16);
  pen.box(l, 0.42, 0.14, 0, h - 0.45, 0.05, { skip: 'z', bevel: 0.05 });
}

/** Side of a deck that was not: broken layers, bent bars, plates hanging by a thread. */
function torn(pen: Pen, l: number, h: number, rnd: Rnd): void {
  pen.ink('main');
  pen.one(() => {
    const n = Math.max(1, Math.round(l / 4));
    for (let i = 0; i < n; i++) pen.quad([-l / 2 + (l * i) / n, 0, 0], [-l / 2 + (l * (i + 1)) / n, 0, 0], [-l / 2 + (l * (i + 1)) / n, h, 0], [-l / 2 + (l * i) / n, h, 0], pen.atlas.cell(`torn${i % 2}`));
  });
  // The road's skin, snapped off in teeth
  const teeth = (y: number, deep: number, z: number, value: number) => {
    const edge: V2[] = [[l / 2, y], [-l / 2, y]];
    for (let x = -l / 2; x < l / 2 - 0.2; ) { const s = 0.35 + rnd() * 0.9; edge.push([Math.min(l / 2, x + s * 0.4), y - deep * (0.25 + rnd() * 0.75)], [Math.min(l / 2, x + s), y - deep * 0.15 * rnd()]); x += s; }
    pen.ink('main', value);
    pen.shape(edge, z);
  };
  teeth(h, 0.5, 0.07, 0.24);
  teeth(0.02, 1.5, -0.02, -0.4);
  pen.ink('main', BLACK);
  for (let x = -l / 2 + 0.2 + rnd() * 0.4; x < l / 2; x += 0.35 + rnd() * 1.1) {
    const y = h * (0.25 + rnd() * 0.5), o = 0.35 + rnd() * 0.75, bend = (rnd() - 0.5) * 0.7, x1 = Math.max(-l / 2, Math.min(l / 2, x + bend * 0.4));
    pen.one(() => { pen.bar([x, y, -0.05], [x1, y - 0.05, o * 0.6], 0.06); pen.bar([x1, y - 0.05, o * 0.6], [x1 + bend * 0.3, y - 0.45 - rnd() * 0.5, o], 0.06); });
  }
}

/** Shaft that carries a deck, from its underside down into the clouds. */
function pylon(pen: Pen, size: number, rnd: Rnd): void {
  pen.ink('main', -0.2);
  for (const [k, y, t] of [[1.5, -3.2, 1.4], [1.24, -4.8, 1.6]]) pen.box(size * k, t, size * k, 0, y, 0, { bevel: 0.3, skip: 'Y' });
  const tier = (w: number, top: number, low: number) => {
    const h = top - low;
    for (let side = 0; side < 4; side++) pen.at(0, low, 0, () => pen.at(0, 0, w / 2, () => {
      pen.ink(side ? 'main' : 'accent', side ? 0 : -0.05);
      pen.tiled([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0], 9, () => pen.atlas.cell(side ? `facade${Math.floor(rnd() * 3)}` : golds(rnd)()), rnd);
      pen.ink('main', black(side));
      pen.quad([-w * 0.1, 0, 0.03], [w * 0.1, 0, 0.03], [w * 0.1, h, 0.03], [-w * 0.1, h, 0.03]);
    }), side * (Math.PI / 2));
  };
  tier(size, -4.8, -17);
  pen.ink('main', 0.05);
  pen.box(size * 1.3, 1.1, size * 1.3, 0, -18, 0, { bevel: 0.2 });
  tier(size * 1.12, -18, -44);
  pen.ink('main', -0.1);
  pen.box(size * 1.4, 1.6, size * 1.4, 0, -45, 0, { bevel: 0.3 });
  tier(size * 1.22, -45, -72);
}

export const floor: Look = (pen, box) => {
  const { w, h, d, rnd } = box, long = Math.max(w, d), short = Math.min(w, d);
  pen.ink('ground');
  // A hair too big, so floors laid side by side show no pinholes where their corners do not meet
  const a = w / 2 + 0.02, b = d / 2 + 0.02;
  pen.as(1, () => pen.quad([-a, h, b], [a, h, b], [a, h, -b], [-a, h, -b]));
  pen.ink('main', -0.34);
  pen.as(2, () => pen.quad([-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2]));
  // Some plates are separate pieces of steel, so the outline pass draws their joints. Whole plates keep
  // a steady line at any distance, where thin painted lines would break up and crawl.
  const xs = joints(w), zs = joints(d), y = h + 0.014;
  for (let k = 0; k + 1 < zs.length; k++) for (let i = 0; i + 1 < xs.length; i++) {
    const x0 = xs[i] + 0.7, x1 = xs[i + 1] + 0.7, z0 = zs[k] + 0.7, z1 = zs[k + 1] + 0.7;
    if (rnd() < 0.42 && x1 < w / 2 - 0.6 && z1 < d / 2 - 0.6) {
      const wide = rnd() < 0.35 && x1 + 3 < w / 2 - 0.6 ? x1 + 3 : x1;
      pen.ink('main');
      pen.tiled([x0, y, z1], [wide, y, z1], [wide, y, z0], [x0, y, z0], 3, () => pen.atlas.cell(`deck${Math.floor(rnd() * 3)}`), rnd);
      if (wide > x1) { i++; continue; }
    }
    if (rnd() > 0.1) continue;
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    if (Math.abs(x) > w / 2 - 1.4 || Math.abs(z) > d / 2 - 1.4) continue;
    pen.ink('main', -0.5);
    pen.as(3, () => { for (let n = 0; n < 5; n++) { const o = n * 0.24 - 0.48; pen.quad([x + o - 0.06, y + 0.012, z + 0.5], [x + o + 0.06, y + 0.012, z + 0.5], [x + o + 0.06, y + 0.012, z - 0.5], [x + o - 0.06, y + 0.012, z - 0.5]); } });
  }
  const hazard = pen.atlas.cell('hazard');
  for (let side = 0; side < 4; side++) {
    const half = (side % 2 ? w : d) / 2;
    for (const run of openRuns(box, side)) pen.at(0, 0, 0, () => pen.at((run.from + run.to) / 2, 0, half, () => {
      const l = run.to - run.from;
      if (run.railed) {
        fascia(pen, l, h, rnd);
        // The gutter along every railing: a row of slots, gold where the drain covers are new
        for (let x = -l / 2 + 1; x < l / 2 - 1; x += 1.5) { const gold = rnd() < 0.22; if (rnd() < 0.12) continue; pen.ink(gold ? 'accent' : 'main', gold ? -0.1 : -0.5); pen.quad([x - 0.5, h + 0.014, -1.05], [x + 0.5, h + 0.014, -1.05], [x + 0.5, h + 0.014, -1.27], [x - 0.5, h + 0.014, -1.27]); }
        return;
      }
      torn(pen, l, h, rnd);
      // The one mark for "nothing beyond this": gold and black, right on the lip
      const n = Math.max(1, Math.round(l / 2.6));
      pen.ink('accent');
      pen.one(() => { for (let i = 0; i < n; i++) { const a = -l / 2 + (l * i) / n, b = a + l / n; pen.quad([a, h + 0.018, -0.06], [b, h + 0.018, -0.06], [b, h + 0.018, -0.6], [a, h + 0.018, -0.6], hazard); } });
    }), side * (Math.PI / 2));
  }
  // Girders below, far enough in that nobody falls through one
  const along = w >= d;
  pen.at(0, 0, 0, () => {
    pen.ink('main', -0.26);
    if (short > 5) for (const s of [-1, 1]) pen.box(long - 3, 1.5, 0.9, 0, -1.5, s * (short / 2 - 1.9), { skip: 'Y' });
    pen.ink('main', -0.36);
    for (let x = -long / 2 + 3; x <= long / 2 - 2.9; x += Math.max(4, (long - 6) / Math.max(1, Math.round((long - 6) / 9)))) pen.box(0.5, 0.9, short - 3, x, -0.9, 0, { skip: 'Y' });
    if (long < 30 && short < 10 && long > short * 1.5) for (const s of [-1, 1]) cable(pen, [-long / 2 + 1, -0.3, s * short * 0.3], [long / 2 - 1, -0.3, s * short * 0.3], 2.6, 0.07, 8);
    if (short < 8.9 || (long > short * 2 && short < 9.5)) return;
    const n = Math.max(1, Math.round(long / 52)), size = Math.min(9, short * 0.6);
    for (let i = 0; i < n; i++) pen.at(((i + 0.5) / n - 0.5) * long, 0, 0, () => pylon(pen, size, rnd));
  }, along ? 0 : Math.PI / 2);
};

/** Chest-high wall at the edge of a deck: panels between posts, one bright rail on top. */
export const parapet: Look = (pen, { w, h, d, rnd }) => {
  const long = w >= d, L = long ? w : d, W = long ? d : w;
  pen.at(0, 0, 0, () => {
    const n = Math.max(1, Math.round(L / 3)), step = L / n, low = h * 0.7, rail = 0.17;
    pen.ink('main', 0.14);
    pen.box(L, low, W - 0.1, 0, 0, 0, { skip: 'yxX' });
    pen.ink('main', BLACK);
    pen.box(L - 0.1, h - low - rail, W * 0.45, 0, low, 0, { skip: 'yY' });
    pen.ink('main', -0.2);
    pen.box(L, 0.2, W, 0, 0, 0, { skip: 'y' });
    // Posts stand in one part so they do not fill up with lines from afar
    pen.ink('main', -0.12);
    pen.one(() => { for (let i = 0; i <= n; i++) pen.box(0.22, h - rail, W, -L / 2 + 0.11 + ((L - 0.22) * i) / n, 0, 0, { skip: 'yY' }); });
    pen.ink('main', -0.3);
    pen.one(() => { for (let i = 0; i < n; i++) if (rnd() < 0.6) for (const s of [0, Math.PI]) pen.at(-L / 2 + step * (i + 0.5), 0, 0, () => pen.quad([-step * 0.32, low * 0.45, W / 2 - 0.035], [step * 0.32, low * 0.45, W / 2 - 0.035], [step * 0.32, low * 0.62, W / 2 - 0.035], [-step * 0.32, low * 0.62, W / 2 - 0.035]), s); });
    pen.ink('main', 0.28);
    pen.box(L, rail, W + 0.06, 0, h - rail, 0, { bevel: 0.05 });
  }, long ? 0 : Math.PI / 2);
};

/** The shared wall-run panel, hung out as a sign: where it has no deck below it, a truss carries it. */
export const sign: Look = (pen, box) => {
  wallrun(pen, box);
  const { d, h, occupied } = box, end = d / 2;
  const bare = (z: number) => !occupied(0, -0.4, z) && !occupied(0, 0.3, z);
  pen.ink('main', -0.36);
  let from: number | null = null;
  for (let z = -end; z <= end + 0.01; z += 1) {
    const free = z < end - 0.5 && bare(z + 0.5);
    if (free && from === null) from = z;
    if (free || from === null) continue;
    const a = from, b = Math.min(end, z), n = Math.max(1, Math.round((b - a) / 2.4));
    from = null;
    if (b - a < 2) continue;
    pen.one(() => {
      for (const y of [-0.12, -1.3]) pen.box(0.3, 0.2, b - a, 0, y - 0.1, (a + b) / 2);
      for (let i = 0; i < n; i++) { const p = a + ((b - a) * i) / n, q = a + ((b - a) * (i + 1)) / n; pen.bar([0, -0.1, i % 2 ? p : q], [0, -1.3, i % 2 ? q : p], 0.14); }
    });
  }
  // Two stubby masts, so it reads as a sign from the far end of the street
  for (const s of [-1, 1]) pen.box(0.2, 1.1, 0.2, 0, h, s * (end - 0.5), { skip: 'y' });
};

/** Way up between decks: pale tread plates, dark cleats, and the drop marked down both sides. Runs along z. */
export const ramp: Look = (pen, { w, h, d, rnd }) => {
  const n = Math.max(1, Math.round(d / 2.6)), hazard = pen.atlas.cell('hazard'), m = Math.max(1, Math.round(d / 1.3));
  pen.ink('main');
  pen.tiled([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2], 3, () => pen.atlas.cell(`deck${Math.floor(rnd() * 3)}`), rnd);
  pen.ink('main', -0.3);
  for (let i = 1; i < m; i++) pen.box(w - 1.5, 0.04, 0.12, 0, h, -d / 2 + (d * i) / m, { skip: 'y' });
  pen.ink('main', 0.04);
  pen.box(w, h, d, 0, 0, 0, { skip: 'Yy' });
  pen.ink('main', -0.3);
  pen.quad([-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2]);
  for (const s of [-1, 1]) {
    // A rib along each side, standing out so it never fights with the side itself
    pen.ink('main', 0.2);
    pen.box(0.1, Math.min(0.24, h * 0.4), d, s * (w / 2 + 0.02), h - Math.min(0.24, h * 0.4) + 0.05, 0);
    pen.ink('accent');
    pen.one(() => { for (let i = 0; i < n; i++) { const from = d / 2 - (d * i) / n, to = from - d / n, x = s * (w / 2 - 0.36); pen.at(x, h + 0.02, (from + to) / 2, () => pen.quad([(to - from) / 2, 0, 0.21], [(from - to) / 2, 0, 0.21], [(from - to) / 2, 0, -0.21], [(to - from) / 2, 0, -0.21], hazard), Math.PI / 2); } });
  }
};

/** Thin steel way through the air, with handrails you run straight through and a truss below. */
export const walkway: Look = (pen, box) => {
  const { w, h, d, occupied } = box, long = w >= d, L = long ? w : d, W = long ? d : w, n = Math.max(1, Math.round(L / 3));
  pen.at(0, 0, 0, () => {
    const cell = pen.atlas.cell('grate');
    pen.ink('main');
    pen.one(() => { for (let i = 0; i < n; i++) { const x = -L / 2 + (L * i) / n, e = L / n; pen.quad([x, h, W / 2], [x + e, h, W / 2], [x + e, h, -W / 2], [x, h, -W / 2], cell); } });
    pen.ink('main', -0.02);
    pen.box(L, h, W, 0, 0, 0, { skip: 'Yy' });
    pen.ink('main', -0.3);
    pen.quad([-L / 2, 0, -W / 2], [L / 2, 0, -W / 2], [L / 2, 0, W / 2], [-L / 2, 0, W / 2]);
    // Gold lip along both edges: the same warning as on every other drop
    pen.ink('accent', 0);
    for (const s of [-1, 1]) pen.box(L, 0.1, 0.14, 0, h - 0.08, s * (W / 2 - 0.02));
    if (L > 4) {
      pen.ink('main', -0.3);
      pen.one(() => {
        pen.box(L - 1.5, 0.12, 0.2, 0, -0.95, 0);
        for (let i = 0; i < n; i++) { const a = -L / 2 + 0.75 + ((L - 1.5) * i) / n, b = a + (L - 1.5) / n; pen.bar([i % 2 ? a : b, -0.05, 0], [i % 2 ? b : a, -0.9, 0], 0.1); }
      });
    }
    // Handrails wherever nothing joins on
    const m = Math.max(1, Math.round(L / 2));
    pen.ink('main', -0.2);
    for (const s of [-1, 1]) {
      let from: number | null = null;
      for (let i = 0; i <= m; i++) {
        const x = -L / 2 + (L * (i + 0.5)) / m, z = s * (W / 2 + 0.4), px = long ? x : z, pz = long ? z : -x;
        const open = i < m && !occupied(px, h - 0.05, pz) && !occupied(px, h + 0.7, pz);
        if (open && from === null) from = -L / 2 + (L * i) / m;
        if (!open && from !== null) { railing(pen, from, -L / 2 + (L * i) / m, s * (W / 2 - 0.06), h); from = null; }
      }
    }
  }, long ? 0 : Math.PI / 2);
};
