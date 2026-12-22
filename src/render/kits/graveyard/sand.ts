import { grey } from '../atlas';
import type { Pen } from '../pen';
import { sides, strokes } from '../shapes';
import type { ArenaPlan, Look, LookContext, V2, V3 } from '../types';
import { between, cells, dusting, type Rnd } from './steel';

/** Where the sun stands. Low, so crests have a dark side; over the right shoulder of somebody heading for the exits, so wrecks turn a dark side to them and wall-run plates a bright one. */
export const SUN = [-0.3, 0.6, 0.64] as const;

/** Slopes this wide are the two faces of a dune. Narrower ones are slabs you can walk under, so they are drawn as steel. */
const isDune = (w: number): boolean => w >= 20;

export const floor: Look = (pen, { w, h, d, rnd, occupied }) => {
  pen.ink('ground');
  pen.as(1, () => pen.quad([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]));
  litter(pen, w, d, h, rnd, occupied);
};

/** Dry grass, stones and scraps of plate on open sand. All of it too low or too thin to stop anybody. */
function litter(pen: Pen, w: number, d: number, y: number, rnd: Rnd, occupied: LookContext['occupied']): void {
  for (let i = 0; i < (w * d) / 130; i++) {
    const x = (rnd() - 0.5) * (w - 3), z = (rnd() - 0.5) * (d - 3), what = rnd();
    if ([[0, 0], [1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].some(([a, b]) => occupied(x + a, y + 0.15, z + b))) continue;
    pen.at(x, y, z, () => {
      if (what < 0.45) {
        pen.ink('main', rnd() < 0.5 ? -0.42 : -0.2);
        pen.one(() => {
          for (let k = 0, n = 8 + Math.floor(rnd() * 7); k < n; k++) {
            const a = (k / n) * 6.283 + rnd(), l = between(rnd, 0.35, 1), lean = between(rnd, 0.15, 0.75), c = Math.cos(a), s = Math.sin(a), tip: V3 = [c * l * lean, l * (1.1 - lean * 0.6), s * l * lean];
            pen.fan([[-s * 0.05, -0.02, c * 0.05], [s * 0.05, -0.02, -c * 0.05], tip]); pen.fan([[s * 0.05, -0.02, -c * 0.05], [-s * 0.05, -0.02, c * 0.05], tip]);
          }
        });
      } else if (what < 0.8) {
        pen.ink('main', between(rnd, -0.25, 0));
        for (let k = 0; k < 3; k++) { const s = between(rnd, 0.15, 0.5); pen.at(k * 0.6 + rnd() * 0.3, -0.05, rnd() * 0.9, () => pen.box(s * 1.5, s * 0.5, s, 0, 0, 0, { bevel: s * 0.18, skip: 'y' }), rnd() * 6); }
      } else {
        pen.ink('main', between(rnd, -0.3, -0.1));
        pen.at(0, 0, 0, () => pen.slab([[-0.9, -0.5], [0.4, -0.7], [1.1, 0.1], [0.5, 0.6], [-0.7, 0.45]], -0.1, 0.07), rnd() * 6, -Math.PI / 2 + between(rnd, -0.1, 0.1));
      }
    });
  }
}

/**
 * Wind-cut sandstone facing +z: wavy bands of rock, each set a little in or out.
 * `hidden` leaves out columns nobody can see; `top` is the skyline along x.
 */
export function cliff(pen: Pen, l: number, h: number, rnd: Rnd, o: { hidden?: (x: number) => boolean; top?: (x: number) => number; deep?: number; size?: number } = {}): void {
  const size = o.size ?? 2.6, n = Math.max(1, Math.round(l / size)), cell = cells(pen, 'rock', rnd), top = o.top ?? (() => h), deep = o.deep ?? 0.32;
  const xs = Array.from({ length: n + 1 }, (_, i) => -l / 2 + ((i + (i && i < n && !o.top ? (rnd() - 0.5) * 0.5 : 0)) * l) / n);
  let y = 0, low = xs.map(() => 0), under: number[] | null = null;
  for (let k = 0; y < h - 0.02; k++) {
    const last = h - y < 2, up = last ? h : y + between(rnd, 0.7, 2.1), out = last ? 0.08 : k % 2 ? -deep * between(rnd, 0.5, 1) : 0.08, print = cell();
    // Ends stay on the box, or two walls would not meet at the corner.
    const zs = xs.map((_, i) => (i === 0 || i === n ? 0 : Math.min(0.12, out + (rnd() - 0.5) * 0.16)));
    const high = xs.map((x) => Math.min(top(x), last ? h : up + (rnd() - 0.5) * 0.5));
    for (let i = 0; i < n; i++) {
      const j = i + 1;
      if (o.hidden?.((xs[i] + xs[j]) / 2)) continue;
      pen.as(7000 + (k % 9), () => pen.quad([xs[i], low[i], zs[i]], [xs[j], low[j], zs[j]], [xs[j], high[j], zs[j]], [xs[i], high[i], zs[i]], rnd() < 0.8 ? print : cell()));
      if (!under) continue;
      // The shelf between this band and the one under it
      const was = under;
      pen.ink('main', 0);
      pen.as(7000 + (k % 9), () => {
        if (zs[i] + zs[j] < was[i] + was[j]) pen.quad([xs[i], low[i], was[i]], [xs[j], low[j], was[j]], [xs[j], low[j], zs[j]], [xs[i], low[i], zs[i]]);
        else pen.quad([xs[i], low[i], zs[i]], [xs[i], low[i], was[i]], [xs[j], low[j], was[j]], [xs[j], low[j], zs[j]]);
      });
    }
    under = zs;
    low = high;
    y = up;
  }
}

/** Canyon rock with the desert lying on top of it. */
export const mesa: Look = (pen, { w, h, d, rnd, occupied }) => {
  pen.ink('ground');
  pen.as(1, () => pen.quad([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]));
  litter(pen, w, d, h, rnd, occupied);
  sides(pen, w, d, (l, side) => {
    const out = (side % 2 ? w : d) / 2 + 0.4;
    const hidden = (x: number): boolean => {
      const [px, pz] = [[x, out], [out, -x], [-x, -out], [-out, x]][side];
      return occupied(px, 0.6, pz) && occupied(px, h - 0.6, pz);
    };
    cliff(pen, l, h, rnd, { hidden, size: 3.4 });
    // Sand hanging over the lip
    pen.ink('ground');
    for (let x = -l / 2 + rnd() * 2; x < l / 2 - 1; x += between(rnd, 1.5, 6)) {
      const e = Math.min(l / 2, x + between(rnd, 1.2, 5)), out: V2[] = [[e, h + 0.02], [x, h + 0.02]], n = 4;
      if (hidden((x + e) / 2)) continue;
      for (let k = 1; k < n; k++) out.push([x + ((e - x) * k) / n, h - between(rnd, 0.15, k % 2 ? 1.1 : 0.4)]);
      pen.shape(out, 0.14);
    }
  });
};

/** Metres in from each end where a dune starts to round off. `slope` leaves that part to `dune`. */
const NOSE = 2.6;
/**
 * The slump at a dune's end, from its crest to the plain: [how far out, height left]. Heights are shares of the
 * dune's, and so are distances beyond the end; inside it they are shares of NOSE. Every step turns less than the
 * angle at which ink draws a line.
 */
const SLUMP = [[-1, 1], [-0.6, 0.95], [-0.22, 0.83], [0.05, 0.66], [0.2, 0.38], [0.36, 0.2], [0.55, 0.08], [0.8, 0]] as const;

/**
 * The block inside a dune. It draws the two ends of the hill, where the sand has slumped onto the plain.
 * The collision stops dead at the end, so the slump is kept steep down to eye level.
 */
export const dune: Look = (pen, { w, h, d, rnd }) => {
  const run = w / 0.94, high = h * 2, end = d / 2 + 0.2, n = 20;
  pen.ink('ground');
  for (const turn of [0, Math.PI]) pen.at(0, 0, 0, () => pen.one(() => {
    const phase = rnd() * 6;
    const at = SLUMP.map(([out, left], r) => Array.from({ length: n + 1 }, (_, i): V3 => {
      const t = (i / n) * 2 - 1, soft = 0.05 * r, share = Math.max(0, 1 - Math.sqrt(t * t + soft * soft)), lobe = 0.88 + 0.14 * Math.sin(phase + i * 0.9) + 0.08 * Math.sin(phase * 2 + i * 2.1);
      // The first row lies on the faces of the hill, and has to match them exactly
      return [run * t, r === SLUMP.length - 1 ? -0.05 : high * share * left + (r ? 0 : 0.01), end + out * (out > 0 ? high * Math.sqrt(1 - Math.abs(t) * 0.93) * lobe : NOSE)];
    }));
    // Tucked under the faces, so no gap shows at a flat angle
    at.unshift(at[0].map(([x, y, z]) => [x, y - 0.06, z - 0.5]));
    for (let r = 0; r + 1 < at.length; r++) for (let i = 0; i < n; i++) pen.quad(at[r + 1][i], at[r + 1][i + 1], at[r][i + 1], at[r][i]);
    // What you see with your nose in the slump
    pen.fan([[-run * 0.95, -0.05, end - 0.05], [run * 0.95, -0.05, end - 0.05], [0, high * 0.64, end - 0.05]]);
  }), turn);
};

/** Dune faces are bare sand. Anything narrower is a slab of somebody's armour with cleats welded on. */
export const slope: Look = (pen, { w, h, d, rnd }) => {
  if (isDune(w)) {
    const a = w / 2 - NOSE; // `dune` draws the rest
    pen.ink('ground');
    pen.quad([-a, h, d / 2], [a, h, d / 2], [a, h, -d / 2], [-a, h, -d / 2]);
    return;
  }
  const cell = cells(pen, 'rust', rnd);
  pen.tiled([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2], 3, cell, rnd);
  // Cleats in arrows, so the way up reads from far off
  const step = w > 5 ? 2.6 : 1.4, half = w / 2 - 0.5;
  pen.ink('main', 0.12);
  for (let z = -d / 2 + 1; z < d / 2 - step * 0.6; z += step) {
    pen.at(0, h, z, () => pen.slab([[-half, -half * 0.35], [0, 0], [half, -half * 0.35], [half, -half * 0.35 - 0.3], [0, -0.3], [-half, -half * 0.35 - 0.3]], 0, 0.06), 0, -Math.PI / 2);
  }
  pen.ink('main', -0.24);
  pen.box(w, h, d, 0, 0, 0, { skip: 'Y' });
  pen.ink('main', -0.04);
  for (const s of [-1, 1]) pen.box(0.3, h + 0.12, d, s * (w / 2 - 0.12), 0, 0, { skip: 'y', bevel: 0.06 });
  dusting(pen, w - 0.8, d - 1, h + 0.06, rnd, 0.5);
};

/** Pale sand combed by one wind: broad bands, dry black dashes, and a hatched dark side on every dune. */
export function paintGround(g: CanvasRenderingContext2D, plan: ArenaPlan, rnd: Rnd): void {
  const w = plan.size.x, d = plan.size.z, R = (a: number, b: number) => between(rnd, a, b), area = (w * d) / 1000;
  g.fillStyle = grey(-0.03);
  g.fillRect(-w / 2 - 8, -d / 2 - 8, w + 16, d + 16);
  const X = () => R(-w / 2, w / 2), Z = () => R(-d / 2, d / 2);
  /** A tapering brush stroke that bends once. */
  const ribbon = (x: number, z: number, l: number, t: number, value: number, bend: number) => {
    g.save();
    g.translate(x, z);
    g.rotate(-0.3 + R(-0.15, 0.15));
    g.fillStyle = grey(value);
    g.beginPath();
    const n = 14, mid = (u: number) => Math.sin(u * Math.PI) * bend, half = (u: number) => t * 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.05)), 0.7);
    for (let i = 0; i <= n; i++) g.lineTo((i / n - 0.5) * l, mid(i / n) - half(i / n));
    for (let i = n; i >= 0; i--) g.lineTo((i / n - 0.5) * l + (i > n - 4 && i % 2 ? l * 0.06 : 0), mid(i / n) + half(i / n) * (i % 2 ? 1 : 0.8));
    g.fill();
    g.restore();
  };
  /** Wind ripples: a family of thin strokes that bend together. */
  const ripples = (x: number, z: number, l: number, n: number, value: number) => { const bend = R(-2.5, 2.5); for (let k = 0; k < n; k++) ribbon(x + k * R(0.3, 1.1), z + k * 0.85, l * R(0.5, 1), R(0.16, 0.4), value, bend); };
  for (let i = 0; i < area * 5; i++) ribbon(X(), Z(), R(14, 40), R(1.5, 5), -0.18, R(-4, 4));
  for (let i = 0; i < area * 2; i++) ribbon(X(), Z(), R(10, 30), R(0.8, 2.6), 0.04, R(-3, 3));
  for (let i = 0; i < area * 3; i++) ribbon(X(), Z(), R(6, 20), R(0.3, 1), -0.34, R(-2, 2));
  for (let i = 0; i < area * 2.5; i++) ripples(X(), Z(), R(5, 13), 3 + Math.floor(R(0, 5)), rnd() < 0.7 ? -0.2 : -0.36);

  // Dunes: `turn` puts the crest at the top of the canvas and the foot at the bottom
  plan.solids.forEach((s, i) => {
    if (plan.looks[i] !== 'ramp' || !isDune(s.h.x * 2)) return;
    const yaw = s.yaw ?? 0, l = s.h.x * 2, run = s.h.z * Math.cos(s.pitch ?? 0), away = Math.sin(yaw) * SUN[0] + Math.cos(yaw) * SUN[2] < 0;
    g.save();
    g.translate(s.c.x, s.c.z);
    g.rotate(-yaw);
    g.beginPath(); g.rect(-l / 2, -run, l, run * 2); g.clip();
    g.fillStyle = grey(away ? -0.16 : 0.02);
    g.fillRect(-l / 2, -run, l, run * 2);
    if (away) {
      // The wind drags ink down from the crest in long torn strokes
      g.fillStyle = grey(-0.36);
      for (let x = -l / 2 - 2; x < l / 2; ) {
        const width = R(1.5, 6), long = run * R(0.25, 1.3);
        g.beginPath(); g.moveTo(x, -run - 0.1); g.lineTo(x + width, -run - 0.1);
        for (let k = 5; k >= 0; k--) g.lineTo(x + (width * k) / 5 + long * 0.35 * (k % 2 ? 1 : 0.5), -run + long * (k % 2 ? R(0.7, 1) : R(0.25, 0.5)));
        g.fill();
        x += width * R(0.7, 1.9);
      }
      g.fillStyle = grey(-0.5);
      for (let k = 0; k < l / 5; k++) strokes(g, R(-l / 2, l / 2), -run, 5 + Math.floor(R(0, 6)), run * R(0.4, 1), 0.42, 0.35, 0.2, rnd);
      g.fillRect(-l / 2, -run - 0.1, l, 0.28);
    } else {
      for (let k = 0; k < l / 1.6; k++) {
        g.fillStyle = grey(k % 3 ? -0.18 : -0.34);
        const z = R(-run, run), long = R(3, 12), x = R(-l / 2, l / 2);
        g.beginPath(); g.moveTo(x, z); g.quadraticCurveTo(x + long / 2, z - R(0.2, 0.9), x + long, z + R(-0.3, 0.3)); g.quadraticCurveTo(x + long / 2, z + R(0, 0.5), x, z); g.fill();
      }
      g.fillStyle = grey(-0.5);
      for (let k = 0; k < l / 9; k++) strokes(g, R(-l / 2, l / 2), -run, 4 + Math.floor(R(0, 4)), run * R(0.1, 0.3), 0.5, -0.3, 0.16, rnd);
    }
    g.restore();
  });

  // Short dashes that run with the wind, and grit
  for (let i = 0; i < area * 9; i++) {
    g.save();
    g.translate(X(), Z());
    g.rotate(-0.3 + R(-0.12, 0.12));
    g.fillStyle = grey(-0.5);
    for (let k = 0, n = 1 + Math.floor(R(0, 4)); k < n; k++) { const l = R(0.5, 2.6), t = R(0.07, 0.16); g.beginPath(); g.moveTo(k * R(0.4, 1.4), k * 0.45); g.lineTo(k + l, k * 0.45 - t); g.lineTo(k + l * 0.8, k * 0.45 + t); g.fill(); }
    g.restore();
  }
  g.fillStyle = grey(-0.42);
  for (let i = 0; i < area * 9; i++) { g.beginPath(); g.ellipse(X(), Z(), R(0.05, 0.2), R(0.04, 0.12), R(0, 3), 0, 7); g.fill(); }

  // Scoured hollows round everything that stands in the wind, longest on the lee
  plan.solids.forEach((s, i) => {
    if (plan.looks[i] === 'floor' || plan.looks[i] === 'mesa' || plan.looks[i] === 'dune' || s.pitch || Math.min(s.h.x, s.h.z) < 0.5 || s.c.y - s.h.y > 10) return;
    g.save();
    g.translate(s.c.x, s.c.z);
    g.rotate(-(s.yaw ?? 0));
    g.fillStyle = grey(-0.24);
    g.beginPath();
    const a = s.h.x + 0.2, b = s.h.z + 0.2;
    for (const [x0, z0, x1, z1] of [[-a, -b, a, -b], [a, -b, a, b], [a, b, -a, b], [-a, b, -a, -b]]) {
      const n = Math.max(3, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.8)), nx = Math.sign(z0 === z1 ? 0 : x0), nz = Math.sign(z0 === z1 ? z0 : 0);
      for (let k = 0; k < n; k++) { const o = k % 2 ? R(0.5, 1.9) : R(0, 0.5); g.lineTo(x0 + ((x1 - x0) * k) / n + nx * o, z0 + ((z1 - z0) * k) / n + nz * o); }
    }
    g.fill();
    g.restore();
  });
}
