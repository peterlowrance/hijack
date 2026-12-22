import { cable, plating } from '../shapes';
import type { Pen } from '../pen';
import type { BackdropContext, Prop, V2 } from '../types';
import { BLACK, black, golds, walls } from './deck';

type Rnd = () => number;
/** Everything out there goes down past the top of the clouds. */
const DEEP = -74;

interface Tier { w: number; d: number; from: number; to: number }

/** One storey block: facades on four sides, gold where the sun is, a black service slot. */
function block(pen: Pen, { w, d, from, to }: Tier, rnd: Rnd, gold: boolean, tile = 12): void {
  const h = to - from;
  for (let side = 0; side < 4; side++) {
    const l = side % 2 ? d : w, half = (side % 2 ? w : d) / 2, sunny = gold && side === 0;
    pen.at(0, from, 0, () => pen.at(0, 0, half, () => {
      pen.ink(sunny ? 'accent' : 'main');
      pen.tiled([-l / 2, 0, 0], [l / 2, 0, 0], [l / 2, h, 0], [-l / 2, h, 0], tile, () => pen.atlas.cell(sunny ? golds(rnd)() : `facade${Math.floor(rnd() * 3)}`), rnd);
      if (l < 5 || h < 8) return;
      const x = (rnd() - 0.5) * l * 0.5, s = l * 0.07;
      pen.ink('main', black(side));
      pen.quad([x - s, h * rnd() * 0.3, 0.05], [x + s, 0, 0.05], [x + s, h, 0.05], [x - s, h, 0.05]);
    }), side * (Math.PI / 2));
  }
  pen.ink('main', 0.1);
  pen.box(w * 1.06, Math.min(1.4, h * 0.1), d * 1.06, 0, to - Math.min(1.4, h * 0.1), 0, { bevel: 0.2 });
}

function whips(pen: Pen, w: number, y: number, tall: number, rnd: Rnd): void {
  pen.ink('main', -0.4);
  pen.one(() => {
    for (let i = 0, n = 2 + Math.floor(rnd() * 3); i < n; i++) {
      const x = (rnd() - 0.5) * w * 0.7, z = (rnd() - 0.5) * w * 0.7, l = tall * (i ? 0.3 + rnd() * 0.4 : 1), t = Math.max(0.24, w * 0.035);
      pen.box(t * 3, l * 0.16, t * 3, x, y, z, { skip: 'y' });
      pen.at(x, y, z, () => pen.lathe([[t, 0], [t * 0.7, l * 0.5], [0.1, l]], 5, false));
    }
  });
}

/** Slender tower in two to four setbacks. */
function highrise(pen: Pen, w: number, top: number, rnd: Rnd, gold = rnd() < 0.7): void {
  const steps = 2 + Math.floor(rnd() * 2.4), d = w * (0.75 + rnd() * 0.4);
  let from = DEEP, k = 1;
  for (let i = 0; i < steps; i++) {
    const to = i === steps - 1 ? top : DEEP + (top - DEEP) * (0.42 + 0.5 * ((i + 1) / steps) + rnd() * 0.05);
    pen.at((1 - k) * w * (rnd() - 0.5) * 0.5, 0, 0, () => block(pen, { w: w * k, d: d * k, from, to }, rnd, gold));
    // Buttress running past the setback, the city's habit
    if (i < steps - 1) { pen.ink('main', -0.14); pen.box(w * 0.16, (to - from) * 0.5 + 5, d * k * 1.08, w * k * 0.38 * (rnd() < 0.5 ? -1 : 1), to - (to - from) * 0.5, 0, { skip: 'y', bevel: 0.2 }); }
    from = to; k *= 0.62 + rnd() * 0.2;
  }
  whips(pen, w * k, top, 8 + rnd() * w * 1.4, rnd);
}

/** A flyover that ends in the air. Runs along +x from the origin to its broken end. */
function flyover(pen: Pen, l: number, w: number, rnd: Rnd): void {
  const deep = (t: number) => 5.2 - t * 2.6;
  pen.ink('main', 0.02);
  // Box girder, thinner towards the end
  const side: V2[] = [[0, -deep(0)], [l * 0.55, -deep(0.6)], [l - 1, -deep(1) + 0.4], [l, 0], [0, 0]];
  pen.slab(side, -w / 2 + 1, w / 2 - 1, true);
  pen.ink('main', 0.18);
  pen.box(l, 0.8, w, l / 2, 0, 0, { skip: 'X' });
  pen.ink('accent', 0);
  pen.box(l * 0.94, 0.5, 0.2, l * 0.47, 0.8, w / 2 - 0.2);
  pen.ink('main', -0.35);
  pen.one(() => { for (let x = 2; x < l - 3; x += 4) for (const s of [-1, 1]) pen.box(0.2, 1.3, 0.2, x, 0.8, s * (w / 2 - 0.2), { skip: 'y' }); for (const s of [-1, 1]) pen.box(l - 4, 0.18, 0.18, l / 2 - 1, 2, s * (w / 2 - 0.2)); });
  // The break: a burst of black splinters, all pointing the way it tore
  pen.ink('main', BLACK);
  for (let k = 0; k < 4; k++) {
    const z = -w / 2 + 0.6 + (k / 3) * (w - 1.2), burst: V2[] = [[l - 2.2, -deep(1)], [l - 2.2, 1.1]];
    for (let i = 0; i <= 8; i++) { const t = i / 8, y = 1 - t * (deep(1) + 1); burst.push([l + 0.8 + rnd() * 4.5 * Math.sin(Math.PI * (0.15 + t * 0.7)), y + (rnd() - 0.5)], [l - 0.4 + rnd() * 0.8, y - 0.35]); }
    pen.slab(burst, z - 0.12, z + 0.12, true);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = l * (0.12 + i * 0.2); cable(pen, [a, -deep(a / l) + 0.2, s * (w / 2 - 1.5)], [a + l * 0.2, -deep(a / l + 0.2) + 0.2, s * (w / 2 - 1.5)], 2 + rnd() * 2.4, 0.12, 7); }
}

/** Shaft behind an exit: the lift that takes you out. Local +z points away from the arena. */
function lift(pen: Pen, rnd: Rnd): void {
  const w = 6.6, d = 5.4, z = 0.75 + d / 2, top = 10.5;
  for (let side = 0; side < 4; side++) {
    const l = side % 2 ? d : w, half = (side % 2 ? w : d) / 2;
    pen.at(0, 0, z, () => pen.at(0, 0, half, () => {
      pen.at(0, -2, 0, () => plating(pen, l, top + 0.4, [4.4, 4.4, 4], walls(rnd), rnd, 3.4, 3));
      pen.ink('main', side ? 0 : -0.05);
      pen.tiled([-l / 2, DEEP, 0], [l / 2, DEEP, 0], [l / 2, -2, 0], [-l / 2, -2, 0], 9, () => pen.atlas.cell(`facade${Math.floor(rnd() * 3)}`), rnd);
      pen.ink('main', BLACK);
      pen.quad([-l * 0.12, 5.6, 0.03], [l * 0.12, 5.6, 0.03], [l * 0.12, top - 1.6, 0.03], [-l * 0.12, top - 1.6, 0.03]);
      pen.quad([-l / 2, top - 1.6, 0.02], [l / 2, top - 1.6, 0.02], [l / 2, top - 1, 0.02], [-l / 2, top - 1, 0.02]);
    }), side * (Math.PI / 2));
  }
  pen.ink('main', 0.12);
  pen.box(w + 0.7, 1.3, d + 0.7, 0, top - 1, z, { bevel: 0.2 });
  pen.ink('accent', 0.05);
  pen.box(w - 1, 0.5, d + 0.84, 0, top - 0.62, z, { skip: 'yYxX' });
  pen.ink('main', -0.1);
  pen.box(w * 0.5, 2.6, d * 0.5, 0, top + 0.3, z, { bevel: 0.2, skip: 'y' });
  pen.at(0, 0, z, () => whips(pen, w * 0.6, top + 2.9, 11, rnd));
}

export function* backdrop({ size, doors, rnd, near, far }: BackdropContext): Generator<void> {
  const hx = size.x / 2, hz = size.z / 2;
  doors.forEach((d, i) => { const pen = near(`lift${i}`); pen.at(d.at.x, d.at.y, d.at.z, () => lift(pen, rnd), d.yaw); });
  yield;

  /** Metres out from the arena's edge at an angle, 0 = away from the pilot's start, turning towards the sun. */
  const spot = (deg: number, away: number): [number, number] => {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), reach = Math.min(hx / Math.max(1e-3, Math.abs(c)), hz / Math.max(1e-3, Math.abs(s)));
    return [c * (reach + away), s * (reach + away)];
  };
  // The broken flyover, left of the way in: two towers that used to be joined
  const hero = near('hero'), [ax, az] = spot(-68, 19), [bx, bz] = spot(-32, 30);
  const yaw = Math.atan2(-(bz - az), bx - ax), gap = Math.hypot(bx - ax, bz - az), arm = Math.max(16, gap / 2 - 9);
  hero.at(ax, 0, az, () => { highrise(hero, 19, 74, rnd, true); hero.at(0, 13, 0, () => flyover(hero, arm, 11, rnd), yaw); });
  yield;
  hero.at(bx, 0, bz, () => { highrise(hero, 17, 52, rnd, true); hero.at(0, 13, 0, () => flyover(hero, arm, 11, rnd), yaw + Math.PI); });
  yield;
  // Roofs below deck height, close in, so there is always something to look down on
  for (const [i, [deg, away, w, top]] of ([[18, 26, 10, -9], [64, 22, 12, -16], [104, 30, 9, -7], [148, 24, 12, -20], [196, 28, 10, -11], [-108, 24, 12, -13], [-146, 30, 9, -6], [-84, 26, 8, -21]] as const).entries()) {
    const pen = near(`low${i >> 1}`), [x, z] = spot(deg + (rnd() - 0.5) * 8, away + rnd() * 6);
    pen.at(x, 0, z, () => highrise(pen, w, top, rnd));
    yield;
  }
  // The city itself. Towards the sun it stays lower or further off, or its shadows would swallow the decks.
  for (const [i, [deg, away, w, top]] of ([
    [-8, 72, 15, 66], [11, 38, 9, 26], [30, 78, 13, 40], [52, 104, 17, 58], [78, 92, 12, 36], [112, 100, 15, 48], [140, 84, 11, 30],
    [165, 44, 12, 40], [188, 62, 18, 86], [214, 34, 12, 44], [238, 60, 15, 70], [262, 30, 10, 34], [282, 84, 14, 60],
  ] as const).entries()) {
    const pen = near(`city${Math.floor(i / 3)}`), [x, z] = spot(deg + (rnd() - 0.5) * 7, away);
    pen.at(x, 0, z, () => highrise(pen, w, top * (0.85 + rnd() * 0.3), rnd));
    yield;
  }
  // Far city: plain slabs in clumps, already half gone in the haze
  for (let i = 0; i < 34; i++) {
    const clump = Math.floor(i / 5), [x, z] = spot(clump * 52 + (i % 5) * 6.5 + rnd() * 5, 125 + rnd() * 70), w = 7 + rnd() * 11, top = 10 + rnd() * rnd() * 85;
    if (Math.hypot(x, z) > 300) continue;
    far.at(x, 0, z, () => {
      far.ink('main', -0.02 - rnd() * 0.1);
      far.box(w, top - DEEP, w, 0, DEEP, 0, { skip: 'y' });
      far.box(w * 0.55, 6 + rnd() * 16, w * 0.6, (rnd() - 0.5) * w * 0.3, top, 0, { skip: 'y' });
      far.box(0.7, 14 + rnd() * 20, 0.7, 0, top + 6, 0, { skip: 'y' });
    }, rnd() * 0.5);
    if (i % 8 === 7) yield;
  }
}

/** Doorway width and height, and the housings either side that swallow the leaves. */
const OPEN = 3.4, TALL = 3.8, POST = 1.3;
export const DOOR_TRAVEL = POST - 0.1;
export const doorFrame: Prop = (pen) => {
  const half = OPEN / 2;
  pen.ink('main', BLACK);
  pen.quad([half, 0, 0.42], [-half, 0, 0.42], [-half, TALL, 0.42], [half, TALL, 0.42]);
  pen.ink('main', 0.06);
  for (const s of [-1, 1]) pen.box(POST, TALL + 0.9, 1.4, s * (half + POST / 2), 0, 0.35, { bevel: 0.16, skip: 'y' });
  pen.ink('main', -0.2);
  pen.box(OPEN, 0.9, 1.3, 0, TALL, 0.35, { skip: 'xX' });
  // Overhanging crown, like every other building up here
  pen.ink('main', 0.18);
  pen.box(OPEN + POST * 2 + 0.7, 0.6, 1.9, 0, TALL + 0.9, 0.3, { bevel: 0.14 });
  pen.ink('accent', 0.16);
  for (const x of [half + 0.3, -half - 1]) pen.quad([x + 0.7, 2.2, -0.37], [x, 2.2, -0.37], [x, 3.2, -0.37], [x + 0.7, 3.2, -0.37], pen.atlas.cell('stripes'));
};
/** A lit band round the doorway. Dark glass while shut, so it only ever means "you can leave". */
export const doorSign: Prop = (pen) => {
  const half = OPEN / 2;
  pen.ink('lamp');
  pen.one(() => {
    pen.box(OPEN + 0.5, 0.42, 0.08, 0, TALL + 0.24, -0.34, { skip: 'Z' });
    for (const s of [-1, 1]) pen.box(0.22, TALL - 0.2, 0.08, s * (half + 0.14), 0.2, -0.38, { skip: 'Z' });
  });
};
/** Light from inside the lift, and a broad brush stroke of it on the deck. */
export const doorLight: Prop = (pen, { rnd }) => {
  const half = OPEN / 2, n = 13, wide = (z: number) => half * (0.95 + z * 0.13);
  pen.ink('lamp');
  pen.quad([half, 0, 0.4], [-half, 0, 0.4], [-half, TALL, 0.4], [half, TALL, 0.4]);
  pen.at(0, 0.035, 0, () => pen.one(() => {
    pen.shape([[-wide(0.4), 0.4], [wide(0.4), 0.4], [wide(2), 2], [-wide(2), 2]]);
    for (let i = 0; i < n; i++) {
      const end = 2.5 + rnd() * 1.1 + (i % 3 ? 0 : 0.6), x = (k: number, z: number) => ((k / n) * 2 - 1) * wide(z);
      pen.shape([[x(i, 2), 2], [x(i + 1, 2), 2], [x(i + 0.95, end), end], [x(i + 0.55, end + 0.12), end + 0.12], [x(i + 0.05, end - 0.2), end - 0.2]]);
    }
  }), 0, -Math.PI / 2);
};
export const doorLeaf: Prop = (pen) => {
  pen.ink('main', 0.12);
  pen.box(OPEN / 2, TALL, 0.2, OPEN / 4, 0, 0, { skip: 'yY' });
  pen.ink('main', -0.22);
  for (const y of [0.1, TALL - 0.35]) pen.box(OPEN / 2 - 0.05, 0.25, 0.32, OPEN / 4, y, 0, {});
  pen.box(0.12, TALL, 0.3, 0.06, 0, 0, { skip: 'yY' });
  pen.ink('accent', 0);
  pen.box(OPEN / 2 - 0.12, 0.62, 0.26, OPEN / 4 + 0.05, TALL * 0.5, 0, { skip: 'yYxX', cell: pen.atlas.cell('hazard') });
};
