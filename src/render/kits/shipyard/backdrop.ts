import { WINTER } from '../industrial';
import { frost, plating, railing, snowcap } from '../shapes';
import type { Pen } from '../pen';
import type { BackdropContext, Prop, V2 } from '../types';
import { crane } from './yard';
import { curvedBow, flank, gunwale, ship, superstructure } from './ships';

/** Dock wall facing +z, its front exactly on the arena's edge. */
function quay(pen: Pen, x0: number, x1: number, h: number, rnd: () => number): void {
  const l = x1 - x0;
  if (l < 1) return;
  pen.at((x0 + x1) / 2, 0, 0, () => {
    plating(pen, l, h - 0.6, Array(8).fill(1.7), () => 'concrete', rnd, 5);
    pen.ink('main', 0.08);
    pen.box(l, 0.6, 3, 0, h - 0.6, -1.35, { bevel: 0.1, skip: 'y' });
    pen.ink('main', -0.34);
    for (let x = -l / 2 + 2; x < l / 2 - 1; x += 7 + rnd() * 2) {
      pen.box(0.5, h - 0.4, 0.14, x, 0, 0.04, { skip: 'zy' });
      pen.box(0.7, 0.3, 0.7, x, h, -0.6, { bevel: 0.08 });
    }
    pen.ink('main', 0.36);
    frost(pen, l - 1, h * 0.55, rnd, 0.05);
    pen.at(0, 0, -1.4, () => { pen.ink('main', 0.28); snowcap(pen, l, 2.6, h, rnd, 0.12); });
    pen.at(0, 0, -1.4, () => { pen.ink('main', -0.3); railing(pen, -l / 2, l / 2, -1.2, h, 1.1, 2.6); });
  });
}

/** Steel dock gate: ribbed, darker and taller than the quay. */
function gate(pen: Pen, l: number, h: number, rnd: () => number): void {
  plating(pen, l, h, [2.6, 3, 3, 3], (r) => (r ? `plate${Math.floor(rnd() * 6)}` : 'low1'), rnd, 6);
  pen.ink('main', -0.24);
  for (let x = -l / 2 + 0.3; x <= l / 2; x += (l - 0.6) / Math.round(l / 6)) pen.box(0.45, h, 0.14, x, 0, 0.05, { skip: 'zyY' });
  pen.box(l, 0.4, 0.14, 0, h * 0.52, 0.05, { skip: 'zxX' });
  pen.ink('main', -0.1);
  pen.box(l, 0.5, 2.6, 0, h, -1.15, { bevel: 0.1 });
  pen.ink('main', 0.28);
  pen.at(0, 0, -1.15, () => snowcap(pen, l, 2.4, h + 0.5, rnd, 0.1));
  pen.ink('main', -0.32);
  railing(pen, -l / 2, l / 2, -2.2, h + 0.5, 1.2, 2.6);
  WINTER.foot(pen, l - 2, h * 0.45, rnd);
}

/** A moored ship filling the long edge, plus the quay where its bow curves away. Faces +z. */
function moored(pen: Pen, l: number, h: number, number: string, rnd: () => number): void {
  const bow = Math.min(34, l * 0.34), from = -l / 2 - 14, to = l / 2 - bow * 0.72, w = to - from;
  pen.at((from + to) / 2, 0, 0, () => flank(pen, w, h, rnd, { ice: Math.min(7, h * 0.34), number }));
  gunwale(pen, from, to, h, rnd);
  pen.at(to, 0, 0, () => curvedBow(pen, bow, h, 13, rnd));
  pen.ink('main', 0.2);
  pen.quad([from, h, 0], [to, h, 0], [to, h, -24], [from, h, -24]);
  // Seen from above and behind, the hull must still be a hull
  pen.ink('main', -0.12);
  pen.quad([to, 0, -24], [from, 0, -24], [from, h, -24], [to, h, -24]);
  pen.at(from + w * 0.5, h, -12, () => superstructure(pen, 1.15, rnd));
  // From exactly where the flat side ends: both lie on the arena's edge, and any overlap flickers.
  quay(pen, to, l / 2 + 3, 5.5, rnd);
}

function mountains(pen: Pen, radius: number, height: number, value: number, rnd: () => number): void {
  const n = 9;
  pen.ink('main', value);
  for (let i = 0; i < n; i++) {
    const a = ((i + rnd() * 0.5) / n) * Math.PI * 2, w = (radius * Math.PI * 2.5) / n;
    if (rnd() < 0.2) continue;
    pen.at(-Math.sin(a) * radius, 0, -Math.cos(a) * radius, () => {
      const ridge: V2[] = [[w / 2, -2], [-w / 2, -2]], steps = 9, peak = 0.3 + rnd() * 0.4;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, slope = t < peak ? t / peak : (1 - t) / (1 - peak);
        ridge.push([-w / 2 + w * t, height * (0.1 + 0.9 * Math.pow(slope, 1.3)) * (0.75 + rnd() * 0.45)]);
      }
      pen.shape(ridge);
    }, a);
  }
}

/** About how wide one section of the dock gate is, metres. Named 'gate.0' on, from the left as seen from inside. */
const SPAN = 9;
const spansOf = (long: number): { parts: number; l: number } => { const parts = Math.round((long + 4) / SPAN); return { parts, l: (long + 4) / parts }; };
/** The sections of the gate between two places along it, in an arena that is longer from west to east. */
export function gateBetween(size: { z: number }, z0: number, z1: number): string[] {
  const { parts, l } = spansOf(size.z), first = (size.z + 4) / 2;
  return Array.from({ length: parts }, (_, i) => i).filter((i) => first - i * l > z0 && first - (i + 1) * l < z1).map((i) => `gate.${i}`);
}

export function* backdrop({ id, size, rnd, near, far }: BackdropContext): Generator<void> {
  const hx = size.x / 2, hz = size.z / 2, long = size.x >= size.z;
  // Four edges, each drawn facing +z and then turned to face inwards.
  const edges = [
    { x: 0, z: -hz, yaw: 0, l: size.x }, { x: 0, z: hz, yaw: Math.PI, l: size.x },
    { x: -hx, z: 0, yaw: Math.PI / 2, l: size.z }, { x: hx, z: 0, yaw: -Math.PI / 2, l: size.z },
  ];
  const [a, b, c, d] = long ? edges : [edges[2], edges[3], edges[0], edges[1]];
  const on = (name: string, e: (typeof edges)[number], draw: (pen: Pen) => void) => { const pen = near(name); pen.at(e.x, 0, e.z, () => draw(pen), e.yaw); };
  on('ship1', a, (pen) => moored(pen, a.l, 19, '58', rnd));
  yield;
  on('ship2', b, (pen) => moored(pen, b.l, 23, '04', rnd));
  yield;
  // In sections, so that a ship or the sea can come in through some of them: see SPAN.
  const { parts, l } = spansOf(c.l);
  for (let i = 0; i < parts; i++) on(`gate.${i}`, c, (pen) => pen.at((i + 0.5) * l - (c.l + 4) / 2, 0, 0, () => gate(pen, l, 7.5, rnd)));
  yield;
  on('quay', d, (pen) => quay(pen, -d.l / 2 - 2, d.l / 2 + 2, 8, rnd));
  yield;

  // Frozen harbour out to the horizon
  far.ink('ground');
  far.quad([-330, -0.35, 330], [330, -0.35, 330], [330, -0.35, -330], [-330, -0.35, -330]);

  const out = (e: (typeof edges)[number], x: number, away: number, yaw: number, draw: () => void) => far.at(e.x, 0, e.z, () => far.at(x, 0, -away, draw, yaw), e.yaw);
  // Two bows loom over the gate, the picture this place is remembered by
  // In the harbour it lies between the two lanes that an icebreaker can come in by.
  out(c, id === 'shipyard.harbour' ? -1.5 : -c.l * 0.2, 17, 0.12, () => ship(far, { length: 90, beam: 24, height: 25, rake: 9, value: -0.34, ice: 12, tower: 1.3 }, rnd));
  yield;
  out(c, c.l * 0.42, 40, -0.35, () => ship(far, { length: 85, beam: 20, height: 20, rake: 7, value: -0.16, ice: 9, tower: 1.2 }, rnd));
  yield;
  out(c, -c.l * 0.62, 15, 0.5, () => crane(far, 15, 24, 17, 15));
  yield;
  // Behind the exits: cranes and a broadside
  out(d, d.l * 0.3, 22, 2.6, () => crane(far, 17, 27, 20, 17));
  yield;
  out(d, -d.l * 0.36, 34, 0.5, () => crane(far, 13, 22, 16, 13));
  yield;
  out(d, 4, 62, 1.25, () => ship(far, { length: 95, beam: 22, height: 17, rake: 8, value: -0.2, ice: 8, tower: 1.4 }, rnd));
  yield;
  // Between the moored bows and the corners
  out(a, a.l * 0.44, 44, 0.7, () => crane(far, 14, 24, 18, 14));
  yield;
  out(b, b.l * 0.46, 40, -0.4, () => ship(far, { length: 80, beam: 20, height: 18, rake: 7, value: -0.24, ice: 8, tower: 1.1 }, rnd));
  yield;
  mountains(far, 205, 34, -0.12, rnd);
  mountains(far, 250, 58, 0.06, rnd);
}

/** Doorway width and height, and the housings either side that swallow the leaves. */
const OPEN = 3.4, TALL = 3.8, POST = 1.3;
export const doorFrame: Prop = (pen) => {
  const half = OPEN / 2;
  // Dark way out behind the leaves, until the light comes on
  pen.ink('main', -0.5);
  pen.quad([half, 0, 0.42], [-half, 0, 0.42], [-half, TALL, 0.42], [half, TALL, 0.42]);
  pen.ink('main', -0.3);
  for (const s of [-1, 1]) pen.box(POST, TALL + 0.9, 1.5, s * (half + POST / 2), 0, 0.35, { bevel: 0.12, skip: 'y' });
  pen.box(OPEN, 0.9, 1.4, 0, TALL, 0.35, { skip: 'xX' });
  pen.ink('main', -0.12);
  pen.box(OPEN + POST * 2 + 0.6, 0.4, 1.9, 0, TALL + 0.9, 0.3, { bevel: 0.1 });
  for (const x of [half + 0.3, -half - 1]) pen.quad([x + 0.7, 2.2, -0.42], [x, 2.2, -0.42], [x, 3.2, -0.42], [x + 0.7, 3.2, -0.42], pen.atlas.cell('stripes'));
  pen.ink('main', 0.3);
  pen.at(0, 0, 0.3, () => snowcap(pen, OPEN + POST * 2 + 0.5, 1.8, TALL + 1.3, () => 0.5, 0.14));
};
/** A lit band round the doorway. Dark glass while shut, so it only ever means "you can leave". */
export const doorSign: Prop = (pen) => {
  const half = OPEN / 2;
  pen.ink('lamp');
  pen.one(() => {
    pen.box(OPEN + 0.5, 0.42, 0.08, 0, TALL + 0.24, -0.39, { skip: 'Z' });
    for (const s of [-1, 1]) pen.box(0.22, TALL - 0.2, 0.08, s * (half + 0.14), 0.2, -0.43, { skip: 'Z' });
  });
};
/** Daylight from behind the leaves, and where it falls on the ground outside. */
export const doorLight: Prop = (pen, { rnd }) => {
  const half = OPEN / 2;
  pen.ink('lamp');
  pen.quad([half, 0, 0.4], [-half, 0, 0.4], [-half, TALL, 0.4], [half, TALL, 0.4]);
  // It falls on the ground as one broad brush stroke that runs dry
  const wide = (z: number) => half * (0.95 + z * 0.13), n = 13;
  pen.at(0, 0.03, 0, () => pen.one(() => {
    pen.shape([[-wide(0.4), 0.4], [wide(0.4), 0.4], [wide(2), 2], [-wide(2), 2]]);
    for (let i = 0; i < n; i++) {
      const far = 2.5 + rnd() * 1.1 + (i % 3 ? 0 : 0.6), x = (k: number, z: number) => ((k / n) * 2 - 1) * wide(z);
      pen.shape([[x(i, 2), 2], [x(i + 1, 2), 2], [x(i + 0.95, far), far], [x(i + 0.55, far + 0.12), far + 0.12], [x(i + 0.05, far - 0.2), far - 0.2]]);
    }
  }), 0, -Math.PI / 2);
};
export const doorLeaf: Prop = (pen) => {
  pen.ink('main', 0.02);
  pen.box(OPEN / 2, TALL, 0.2, OPEN / 4, 0, 0, { skip: 'yY' });
  pen.ink('main', -0.22);
  for (const y of [0.1, TALL * 0.5, TALL - 0.35]) pen.box(OPEN / 2 - 0.05, 0.25, 0.32, OPEN / 4, y, 0, {});
  pen.box(0.12, TALL, 0.3, 0.06, 0, 0, { skip: 'yY' });
  const cell = pen.atlas.cell('hazard');
  pen.box(OPEN / 2 - 0.12, 0.62, 0.24, OPEN / 4 + 0.05, TALL * 0.5 + 0.35, 0, { skip: 'yYxX', cell });
};
export const DOOR_TRAVEL = POST - 0.1;
