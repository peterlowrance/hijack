import type { Pen } from '../pen';
import type { BackdropContext, Prop, V2, V3 } from '../types';
import { bigDune, buttes, fallen, greatSkull, greatSword, reaching, ribcage, siegeGun } from './giants';
import { cliff } from './sand';
import { between, boss, plated, slots, type Rnd } from './steel';
import { limb, skull, torso } from './wrecks';

/** Rock from x0 to x1 facing +z, its skyline rising and falling, with sand poured over it from behind. */
function crag(pen: Pen, x0: number, x1: number, low: number, high: number, rnd: Rnd): void {
  const l = x1 - x0, phase = rnd() * 6, size = 3, n = Math.max(1, Math.round(l / size));
  const top = (x: number) => { const t = Math.round(((x + l / 2) / l) * n) / n; return low + (high - low) * (0.5 + 0.3 * Math.sin(phase + t * l * 0.16) + 0.2 * Math.sin(phase * 2 + t * l * 0.41)); };
  pen.at((x0 + x1) / 2, 0, 0, () => {
    cliff(pen, l, high, rnd, { top, deep: 0.5, size });
    pen.ink('ground');
    pen.one(() => {
      for (let i = 0; i < n; i++) {
        const a = -l / 2 + (i * l) / n, b = a + l / n, ya = top(a), yb = top(b);
        pen.quad([a - 0.6, ya, 0.1], [b + 0.6, yb, 0.1], [b + 0.6, yb * 0.8, -9], [a - 0.6, ya * 0.8, -9]);
      }
    });
  });
}

/** One side of the arena: rock and giants shoulder to shoulder, with no gap to run through. Faces +z, front on the edge. */
function edge(pen: Pen, l: number, base: number, wrecks: readonly ('arm' | 'skull' | 'torso')[], rnd: Rnd): void {
  const gap = l / wrecks.length, solo = { rnd, atlas: pen.atlas, occupied: () => false };
  if (base) pen.at(0, 0, 0, () => cliff(pen, l, base, rnd));
  let x = -l / 2 - 2;
  wrecks.forEach((kind, i) => {
    const w = kind === 'arm' ? between(rnd, 24, 30) : kind === 'torso' ? 15 : 9.5, at = -l / 2 + gap * (i + 0.5) + between(rnd, -0.12, 0.12) * gap;
    crag(pen, x, at - w / 2, base + 3.6, base + 7.6, rnd);
    pen.at(at, base, 0, () => {
      if (kind === 'arm') pen.at(0, 0, -3.6, () => limb(pen, { ...solo, w, h: 6.4, d: 7.2 }));
      else if (kind === 'torso') pen.at(0, 0, -5, () => torso(pen, { ...solo, w, h: 9, d: 10 }));
      else pen.at(0, 0, -4.75, () => skull(pen, { ...solo, w: 9.5, h: 10, d: 9.5 }), Math.PI / 2);
    });
    x = at + w / 2;
  });
  crag(pen, x, l / 2 + 2, base + 3.6, base + 7.6, rnd);
}

/**
 * Behind the exits lies one enormous body, end to end, with a ridge of fins. The doors are hatches in it.
 * It stays low: the Colossus walks behind it, and its legs have to show.
 */
function carcass(pen: Pen, l: number, base: number, rnd: Rnd): void {
  const n = Math.max(4, Math.round(l / 17)), s = (l + 6) / n, tall = (t: number) => base + 5.7 + 1.3 * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
  for (let i = 0; i < n; i++) {
    const x = -l / 2 - 3 + (i + 0.5) * s, up = tall((i + 0.5) / n), a = s / 2 - 1.2;
    plated(pen, s - 1.4, up, 11, x, 0, -5.5, rnd, { bevel: 0.7, crown: 1.8, rooted: true });
    for (let k = 0; k < 4; k++) { pen.ink('accent', k % 2 ? 0.05 : -0.2); pen.box(0.36, up - (k % 2 ? 1 : 1.3), 9.6, x + s / 2 + (k - 1.5) * 0.36, 0, -5.4, { bevel: k % 2 ? 0.14 : 0, skip: 'y' }); }
    pen.at(x, 0, 0, () => {
      // Overlapping belly plates and a vent
      for (let k = 0; k < 3; k++) { const x0 = -a + (k * a * 2) / 3 + 0.2, w = (a * 2) / 3 - 0.4; pen.ink('main', [-0.1, -0.2, -0.14][(k + i) % 3]); pen.slab([[x0, base + 4.1], [x0 + w, base + 4.1], [x0 + w - 0.5, up - 1.75], [x0 + 0.4, up - 1.75]], -0.02, 0.13); }
      slots(pen, -a * 0.45, base + 1.2, a * 0.5, 2.6, 5);
      boss(pen, a * 0.72, base + 2.6, 1.3, -0.12, 0.16);
      boss(pen, a * 0.72, base + 2.6, 0.7, -0.5, 0.17);
    });
    pen.ink('main', -0.12);
    for (const k of [-0.27, 0.23]) pen.at(x + k * s, up - 0.3, -5.5, () => pen.slab([[-2.6, 0], [2, 0], [2.5, 0.7], [3, between(rnd, 1.5, 2.2)], [0.4, 1.1]], -0.7, 0.7, true));
  }
}

export function* backdrop({ size, doors, rnd, near, far }: BackdropContext): Generator<void> {
  const hx = size.x / 2, hz = size.z / 2, base = Math.max(0, ...doors.map((d) => d.at.y));
  // Drawn facing +z, then turned to look inwards. Exits are always in the east.
  const north = { x: 0, z: -hz, yaw: 0, l: size.x }, south = { x: 0, z: hz, yaw: Math.PI, l: size.x };
  const west = { x: -hx, z: 0, yaw: Math.PI / 2, l: size.z }, east = { x: hx, z: 0, yaw: -Math.PI / 2, l: size.z };
  type Edge = typeof north;
  const on = (name: string, e: Edge, draw: (pen: Pen) => void) => { const pen = near(name); pen.at(e.x, 0, e.z, () => draw(pen), e.yaw); };
  on('north', north, (pen) => edge(pen, north.l, base, ['arm', 'skull', 'torso'], rnd));
  yield;
  on('south', south, (pen) => edge(pen, south.l, base, ['torso', 'arm', 'skull'], rnd));
  yield;
  on('west', west, (pen) => edge(pen, west.l, base, ['skull', 'torso'], rnd));
  yield;
  on('east', east, (pen) => carcass(pen, east.l, base, rnd));
  yield;

  // Desert to the horizon
  far.ink('ground');
  far.quad([-400, -0.45, 400], [400, -0.45, 400], [400, -0.45, -400], [-400, -0.45, -400]);
  for (const e of [north, south, west, east]) far.at(e.x, 0, e.z, () => bank(far, e.l, base, rnd), e.yaw);
  yield;
  /** Beyond an edge: x along it, `away` metres out, `yaw` turned from looking inwards. */
  const out = (e: Edge, x: number, away: number, yaw: number, draw: () => void) => far.at(e.x, 0, e.z, () => far.at(x * e.l, 0, -away, draw, yaw), e.yaw);
  for (const [e, x, away, long, high] of [
    [north, -0.45, 70, 120, 11], [north, 0.3, 95, 150, 15], [north, 0.05, 160, 190, 20], [south, 0.4, 72, 130, 12], [south, -0.3, 110, 150, 16],
    [west, 0.1, 80, 140, 13], [west, -0.8, 130, 160, 17], [east, -0.55, 62, 110, 9], [east, 0.6, 78, 120, 11], [east, 0, 125, 200, 13], [east, -0.9, 170, 160, 19],
  ] as const) out(e, x, away, between(rnd, -0.5, 0.5), () => bigDune(far, long, high, high * 2.6, rnd));
  yield;
  // The dead. Nothing by the exits stands up: the only giant on that horizon is the Colossus.
  out(east, -0.62, 30, 0.12, () => far.at(0, 0, 0, () => fallen(far, rnd), 0, 0, 0, 1.25));
  yield;
  out(east, 0.56, 24, -0.5, () => reaching(far, 1.35, rnd));
  yield;
  out(north, 0.12, 44, 0.12, () => ribcage(far, 8, 30, rnd));
  yield;
  out(north, -0.36, 30, 0.2, () => greatSword(far, 2, 0.16, rnd));
  out(south, 0.1, 34, 2.7, () => siegeGun(far, rnd));
  yield;
  out(south, -0.34, 38, -0.35, () => greatSword(far, 2.3, -0.22, rnd));
  out(south, 0.44, 34, 0.3, () => greatSkull(far, 2.3, rnd));
  yield;
  out(west, 0.4, 34, 0.5, () => ribcage(far, 6, 24, rnd));
  yield;
  out(west, -0.42, 26, 0.4, () => reaching(far, 1.1, rnd));
  yield;
  buttes(far, 320, rnd);
  // The skyline is only drawn in the main ink, so dark parts move over to it
  const from = far.buckets.get('accent'), [u, v] = far.atlas.flat(-0.34);
  if (!from) return;
  const to = far.ink('main').buckets.get('main'), first = to.part.length;
  for (const k of ['p', 'n', 'part'] as const) for (const x of from[k]) to[k].push(x);
  for (let i = 0; i < from.part.length; i++) to.uv.push(u, v);
  for (const i of from.index) to.index.push(i + first);
  far.buckets.delete('accent');
}

/** Sand heaped against the outside of an edge, running out into the desert. */
function bank(pen: Pen, l: number, base: number, rnd: Rnd): void {
  const n = Math.round((l + 70) / 12), rows: [away: number, y: number, wobble: number][] = [[5, base + 2.4, 0.5], [15, base * 0.9 + 4.2, 2.2], [30, base * 0.45 + 1.6, 1.4], [58, -0.5, 0]];
  const at = rows.map(([away, y, wobble]) => Array.from({ length: n + 1 }, (_, i): V3 => {
    const x = (i / n - 0.5) * (l + 70), fade = Math.min(1, Math.max(0, (l / 2 + 34 - Math.abs(x)) / 26));
    return [x, y < 0 ? y : -0.5 + (y + 0.5 + (rnd() - 0.5) * 2 * wobble) * fade, -away - (rnd() - 0.5) * wobble * 2];
  }));
  pen.ink('ground');
  pen.one(() => { for (let k = 0; k + 1 < at.length; k++) for (let i = 0; i < n; i++) pen.quad(at[k][i], at[k][i + 1], at[k + 1][i + 1], at[k + 1][i]); });
}

/**
 * A hatch in the carcass. The opening, 3.4 by 3.8 m, and the 1.3 m housings are the
 * shipyard's, because leaves, sign and light are the same in every biome.
 */
export const doorFrame: Prop = (pen) => {
  const half = 1.7, tall = 3.8, post = 1.3, rnd = () => 0.5;
  // Dark way out behind the leaves, until the light comes on
  pen.ink('main', -0.5);
  pen.quad([half, 0, 0.42], [-half, 0, 0.42], [-half, tall, 0.42], [half, tall, 0.42]);
  for (const s of [-1, 1]) {
    plated(pen, post, tall + 0.7, 1.6, s * (half + post / 2), 0, 0.35, rnd, { bevel: 0.2, rooted: true });
    // Tusks of armour lean over it, so the exits stand out along the wall
    pen.at(0, 0, 0.3, () => {
      const out: V2[] = [[half + post, 0], [half + post + 0.9, 0], [half + post + 1.15, 3.2], [half + post + 0.3, 5.7], [half - 0.5, 6.7], [half + post - 0.35, 4.9]];
      pen.ink('main', -0.04);
      pen.slab(out.map(([x, y]) => [s * x, y] as V2), -0.8, 0.55, true);
    });
  }
  plated(pen, half * 2 + post * 2, 1, 1.7, 0, tall, 0.35, rnd, { bevel: 0.22, edge: 0.06 });
  for (const x of [half + 0.3, -half - 1]) pen.quad([x + 0.7, 2.2, -0.47], [x, 2.2, -0.47], [x, 3.2, -0.47], [x + 0.7, 3.2, -0.47], pen.atlas.cell('stripes'));
};
