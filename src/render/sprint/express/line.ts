// What the trains run on and what they run past: two bridges through the clouds, the hall they leave, the city, and the terminus.
import { OTHERS, TRAIN } from '../../../game/content/sprints/skycity.express';
import type { Pen } from '../../kits/pen';
import { cable, sides } from '../../kits/shapes';
import { golds, torn } from '../../kits/skycity/deck';
import { WORDS } from '../../kits/skycity/paint';
import type { V2, V3 } from '../../kits/types';
import { spot, type Item } from '../stage';
import { RAILS } from './cars';

type Rnd = () => number;
type Draw = (pen: Pen) => void;
/** The city repeats after this many metres; how far the train goes in all, and where the terminus begins and its wall stands. */
export const LOOP = 480, METRES = 900, FRONT = METRES + 80, BUFFERS = METRES + OTHERS[OTHERS.length - 1][1] + 6.4, WALL = BUFFERS + 7.6;
/** One stretch of bridge. */
export const STRETCH = 40;
/** Everything goes down past the tops of the clouds. */
const DEEP = -66, TRACK = TRAIN.track;
const pick = (rnd: Rnd, n: number): number => Math.floor(rnd() * n);

/** Rails on a girder on a pier. The mast is on its +z side, and lamps that flash by below the roofs: at eye level they were all there was to see. */
export const bridge = (pen: Pen): void => {
  const l = STRETCH + 0.06;
  girder(pen, -l / 2, l / 2);
  pen.ink('main', -0.16);
  pen.box(5, 2.2, 7, 0, RAILS - 6.4, 0, { bevel: 0.3 });
  pen.box(3.6, RAILS - 6 - DEEP, 5, 0, DEEP, 0, { skip: 'yY', bevel: 0.3 });
  pen.ink('main', -0.4);
  pen.box(0.7, 22.5, 0.7, 0, RAILS - 1, 7.4, { skip: 'yY' });
  pen.box(0.5, 0.5, 9.4, 0, 13, 3, {});
  pen.bar([0, 9.5, 7.4], [0, 13.1, 2.4], 0.26);
  pen.ink('accent', 0.2);
  for (const y of [2.4, 6]) pen.box(0.84, 0.5, 0.84, 0, y, 7.4);
  pen.ink('lamp');
  pen.box(1.4, 0.16, 0.6, 0, 12.8, -0.6, {});
  for (let x = -15; x < 20; x += 10) if (x) {
    pen.ink('main', -0.4); pen.box(0.24, 4.6, 0.24, x, RAILS - 1, 6.6, { skip: 'yY' });
    pen.ink('lamp'); pen.box(0.5, 0.7, 0.5, x, RAILS + 3.6, 6.6, {});
  }
};
function girder(pen: Pen, from: number, to: number): void {
  const l = to - from, x = (from + to) / 2;
  pen.ink('main', 0.1); pen.box(l, 1.2, 8, x, RAILS - 1.45, 0, { skip: 'xX' });
  pen.ink('main', -0.26); pen.box(l, 2.8, 4.6, x, RAILS - 4.2, 0, { skip: 'YxX' });
  pen.ink('main', -0.44);
  pen.one(() => { for (let k = from + 1; k < to; k += 2.5) pen.box(0.6, 0.12, 6, k, RAILS - 0.24, 0, { skip: 'y' }); });
  pen.ink('main', 0.4);
  for (const z of [2.3, -2.3]) pen.box(l, 0.24, 0.24, x, RAILS - 0.14, z, { skip: 'yxX' });
  pen.ink('accent', 0.16);
  for (const z of [3.9, -3.9]) pen.box(l, 0.9, 0.3, x, RAILS - 0.25, z, { skip: 'yxX' });
}

/** Where it breaks off: the same bridge up to x 0, torn plates, and rails that bend down into nothing. */
export const brink = (rnd: Rnd): Draw => (pen) => {
  girder(pen, -STRETCH, 0);
  pen.at(0, RAILS - 4.2, 0, () => torn(pen, 8, 4, rnd), Math.PI / 2);
  for (const z of [2.3, -2.3]) { pen.ink('main', 0.4); pen.bar([0, RAILS, z], [4, RAILS - 0.9, z + 0.3], 0.26); pen.bar([4, RAILS - 0.9, z + 0.3], [6.5, RAILS - 4, z - 0.6], 0.24); }
  pen.ink('main', -0.5);
  for (let i = 0; i < 9; i++) { const z = -3.8 + (i * 7.6) / 8; pen.bar([-0.3, RAILS - 1 - (i % 3), z], [1.5 + rnd() * 3, RAILS - 2 - rnd() * 3, z + rnd() - 0.5], 0.22); }
};

/** Metres from the foot of the great gate to its joint: that is where it snaps. */
export const JOINT = 24;
const LEGS = 8.4, TOP = 62;
/** The gate of the bridge, wide enough for one train, in three pieces: what is left standing, the legs up to the joint, and all above it with the cables. The rails are at 0, except in the last, where the joint is. */
export const gateFeet: Draw = (pen) => { for (const k of [1, -1]) { pen.ink('main', -0.2); pen.box(7, RAILS - DEEP, 4.6, 0, DEEP - RAILS, k * LEGS, { skip: 'y', bevel: 0.4 }); shards(pen, k * LEGS); } };
const shards = (pen: Pen, z: number): void => { pen.ink('main', -0.46); for (let i = 0; i < 5; i++) pen.bar([i * 1.3 - 2.6, 0, z + (i % 2) - 0.5], [i * 1.4 - 3, 1.6 + (i % 3) * 0.9, z + (i % 2) * 1.4 - 0.7], 0.4); };
export const gateLegs: Draw = (pen) => {
  for (const k of [1, -1]) {
    pen.ink('accent', 0.1); pen.box(5, JOINT, 3.2, 0, 0, k * LEGS, { bevel: 0.35 });
    pen.ink('main', -0.42); for (const y of [4, 11, 18]) pen.box(5.3, 0.9, 3.5, 0, y, k * LEGS);
  }
  pen.ink('main', -0.3); pen.box(4, 3.4, LEGS * 2, 0, JOINT - 3.4, 0, { bevel: 0.2 });
  pen.ink('lamp'); pen.box(0.2, 0.5, LEGS * 1.5, -2.06, JOINT - 2, 0, {});
};
/** `s`: the side of the second track. The cable on that side is not drawn towards the player: it would swing across the way over. */
export const gateTop = (s: number): Draw => (pen) => {
  const h = TOP - JOINT, w = LEGS * 2;
  for (const k of [1, -1]) {
    pen.ink('accent', 0.16); pen.box(4.4, h, 2.8, 0, 0, k * LEGS, { bevel: 0.35 });
    pen.ink('main', -0.42); for (const y of [8, 20, 32]) pen.box(4.7, 0.9, 3.1, 0, y, k * LEGS);
    pen.ink('accent', 0.34); pen.box(6, 2.2, 4.4, 0, h, k * LEGS, { bevel: 0.4 });
    pen.ink('main', -0.4); pen.at(0, h + 2.2, k * LEGS, () => pen.lathe([[0.6, 0], [0.34, 5], [0.06, 13]], 6, false));
    pen.ink('lamp'); pen.box(0.7, 0.9, 0.7, -2, h + 2.2, k * LEGS, {});
    pen.ink('main', -0.4); for (const to of k === s ? [40] : [-28, 40]) cable(pen, [0, h, k * LEGS], [to, 1 - JOINT, k * LEGS], 5, 0.34, 6);
  }
  for (const y of [11, 25, h - 3]) { pen.ink('main', -0.26); pen.box(3.4, 2.6, w, 0, y, 0, { bevel: 0.2 }); }
  pen.ink('main', -0.36);
  for (const [a, b] of [[0.6, 11], [13.6, 25]]) for (const k of [1, -1]) pen.bar([0, a, -k * LEGS], [0, b, k * LEGS], 0.7);
};

/** A heap of round heads: white ones to rush past, a dark one for the Stormcaller to ride on. */
const heap = (lumps: readonly (readonly [x: number, y: number, z: number, r: number])[], value: (i: number) => number): Draw => (pen) => lumps.forEach(([x, y, z, r], i) => {
  pen.ink('main', value(i));
  pen.at(x, y, z, () => pen.lathe([[0.02, -r * 0.62], [r * 0.7, -r * 0.5], [r, -r * 0.08], [r * 0.88, r * 0.34], [r * 0.5, r * 0.66], [0.02, r * 0.76]], 11, false), i * 1.7);
});
const cloud = (long: number, tall: number, rnd: Rnd): Draw => heap(Array.from({ length: 9 }, (_, i) => { const t = (i / 8) * 2 - 1, r = tall * (1.05 - 0.6 * t * t) * (0.8 + rnd() * 0.4); return [t * long, r * 0.2 + (rnd() - 0.5) * tall * 0.3, (rnd() - 0.5) * tall * 1.6, r] as const; }), (i) => 0.4 + (i % 3) * 0.04);
/** Its middle is where the Stormcaller's feet are. Low towards both sides, so that all of it above the knees is in view. */
export const thunderhead = (rnd: Rnd): Draw => heap(Array.from({ length: 27 }, (_, i) => {
  const a = i * 2.4, k = Math.sqrt(i / 17);
  // Rags that hang from it, fewer and smaller the lower: from below it would be a plate otherwise
  if (i > 16) { const t = (i - 17) / 9; return [Math.cos(a) * 5.4 * (1 - t) - t * 3, -3.6 - t * 7.5, Math.sin(a) * 3 * (1 - t), 2.7 - t * 1.5 + rnd() * 0.5] as const; }
  return [Math.cos(a) * k * 8.5, -1.6 + (1 - k) * 2.2 + rnd() * 0.7, Math.sin(a) * k * 4.6, 2.9 - k * 0.9 + rnd() * 0.8] as const;
}), (i) => (i % 4 === 1 ? -0.38 : -0.5));

// ---------- the hall it leaves ----------

const BAY = 9, HIGH = 19, OUT = 27;
/** Half an arch over both tracks, from one foot to the other. */
const arch = (r = 1): V2[] => Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return [Math.cos(a) * OUT * r, -8 + Math.sin(a) * (HIGH + 8) * r] as V2; });
/** One bay of a vaulted hall along x: a rib, plates with gaps that let the sun in, lamps, and a floor below the rails. */
const bay = (dark: boolean): Draw => (pen) => {
  const line = arch();
  for (let i = 0; i + 1 < line.length; i++) {
    const [z0, y0] = line[i], [z1, y1] = line[i + 1], out = dark ? i % 4 === 1 : i % 3 !== 0;
    pen.ink(dark ? 'main' : 'accent', dark ? -0.3 : 0.2);
    pen.bar([0, y0, z0], [0, y1, z1], 1.3, 1.5);
    if (out) continue;
    pen.ink('main', dark ? -0.4 : 0.34);
    const q: V3[] = [[0, y0, z0], [BAY, y0, z0], [BAY, y1, z1], [0, y1, z1]];
    pen.quad(q[0], q[1], q[2], q[3]); pen.quad(q[1], q[0], q[3], q[2]);
  }
  pen.ink('lamp');
  for (const i of [3, 6, 9]) { const [z, y] = arch(0.95)[i]; pen.box(0.5, 0.4, i === 6 ? 5 : 2, 0, y - 0.3, z); }
  pen.ink('main', dark ? -0.34 : 0);
  for (const s of [1, -1]) pen.box(BAY, 1.4, 5.4, BAY / 2, -3.6, s * 24.4, { skip: 'xX' });
  if (dark) return;
  pen.box(BAY, 1.4, 4.4, BAY / 2, -3.6, 8, { skip: 'xX' }); pen.box(BAY, 1.4, 4.4, BAY / 2, -3.6, -8, { skip: 'xX' });
  pen.ink('accent', 0.3);
  for (const z of [21.8, 10.1, 5.9]) for (const s of [1, -1]) pen.box(BAY, 0.2, 0.3, BAY / 2, -2.2, s * z, { skip: 'yxX' });
};
export function hall(): Item[] {
  const items: Item[] = [], draw = bay(true);
  for (let x = -230; x < -24; x += BAY) items.push({ key: 'hall', draw, at: spot(x, 0, 0) });
  items.push({ key: 'mouth', draw: (pen) => { const line = arch(1.04); for (let i = 0; i + 1 < line.length; i++) { pen.ink('accent', i % 2 ? 0.26 : 0.06); pen.bar([0, line[i][1], line[i][0]], [0, line[i + 1][1], line[i + 1][0]], 3.4, 3); } }, at: spot(-23, 0, 0) });
  return items;
}

const round = (r: number): V2[] => Array.from({ length: 28 }, (_, i) => [Math.cos((i / 28) * 6.2832) * r, Math.sin((i / 28) * 6.2832) * r]);
/** How high up the wall the clock hangs, and half its width. */
export const CLOCK = { y: 11, r: 5.2 } as const;
/** Its face, towards +z. It hangs there until the train arrives. */
export const clock: Draw = (pen) => {
  pen.ink('accent', 0.3); pen.at(0, 0, 0, () => pen.lathe([[CLOCK.r, 0], [CLOCK.r, 0.9], [CLOCK.r - 0.5, 1]], 28), 0, Math.PI / 2);
  pen.ink('lamp'); pen.at(0, 0, 1.02, () => pen.shape(round(CLOCK.r - 0.6))); pen.ink('main', -0.5);
  for (let i = 0; i < 12; i++) pen.at(0, 0, 1.1, () => pen.box(0.34, 0.9, 0.05, 0, 3.3, 0), 0, 0, (i / 12) * 6.2832);
  for (const [turn, l] of [[0.5, 3.1], [-1.1, 2.2]]) pen.at(0, 0, 1.15, () => pen.box(0.4, l, 0.06, 0, -0.4, 0), 0, 0, turn);
};

/** Where it ends: the same vault in white and gold, and a wall with a clock as big as a house. */
export function terminus(rnd: Rnd): Item[] {
  const items: Item[] = [], draw = bay(false);
  for (let x = FRONT; x < WALL - 1; x += BAY) items.push({ key: 'terminus', draw, at: spot(x, 0, 0) });
  items.push({ key: 'wall', at: spot(WALL, 0, 0, -Math.PI / 2), draw: (pen) => {
    pen.ink('main', 0.2);
    pen.shape(arch(1.06));
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const x = s * (8 + i * 5.6), h = 13 - i * 3.6; pen.ink('main', -0.44); pen.box(3.6, h, 0.2, x, -1, 0.05, { skip: 'z' }); pen.ink('lamp'); for (let y = 0; y < h - 1.5; y += 2.4) pen.box(2.8, 1.7, 0.1, x, y - 0.4, 0.22, { skip: 'z' }); }
    pen.ink('main', -0.4); pen.at(0, CLOCK.y, 0.1, () => pen.shape(round(CLOCK.r * 0.9)));
  } });
  for (const z of [TRACK, -TRACK, 0]) items.push({ key: 'buffer', at: spot(BUFFERS, 0, z), draw: (pen) => {
    pen.ink('accent', 0.16); pen.box(2, 4.4, 8, 1, RAILS, 0, { bevel: 0.3 });
    for (let a = -3.9; a < 3.8; a += 2.6) pen.at(-0.03, RAILS + 2.8, a + 1.3, () => pen.quad([-1.3, 0, 0], [1.3, 0, 0], [1.3, 1.1, 0], [-1.3, 1.1, 0], pen.atlas.cell('hazard')), -Math.PI / 2);
  } });
  for (const [x, z, k] of [[FRONT - 10, 62, 0], [FRONT + 30, -66, 1], [FRONT + 60, 70, 2]]) items.push({ key: `end${k}`, draw: tower(18, 34 + k * 12, rnd), at: spot(x, 0, z) });
  return items;
}

// ---------- the city ----------

/** Houses of three storeys of storeys, each narrower, their sunny side gold. */
const tower = (w: number, top: number, rnd: Rnd): Draw => (pen) => {
  let from = DEEP, wide = w;
  for (const to of [top * 0.2 - 8, top * 0.68, top]) {
    sides(pen, wide, wide * 0.8, (l, side) => {
      pen.ink(side ? 'main' : 'accent');
      pen.at(0, from, 0, () => pen.tiled([-l / 2, 0, 0], [l / 2, 0, 0], [l / 2, to - from, 0], [-l / 2, to - from, 0], 12, () => pen.atlas.cell(side ? `facade${pick(rnd, 3)}` : golds(rnd)()), rnd));
    });
    pen.ink('main', 0.12); pen.box(wide * 1.07, 1.3, wide * 0.87, 0, to - 1.2, 0, { bevel: 0.2 });
    from = to; wide *= 0.7;
  }
  pen.ink('main', -0.4); pen.at(0, top, 0, () => pen.lathe([[0.5, 0], [0.3, 6], [0.05, 15]], 6, false));
};

/** A road across both tracks, high over every roof. Its shadow and its lamps go over you. */
export const overpass: Draw = (pen) => {
  pen.ink('main', -0.1); pen.box(10, 2.6, 190, 0, 15.4, 0);
  pen.ink('accent', 0.2); for (const x of [5, -5]) pen.box(0.4, 1.1, 190, x, 18, 0);
  pen.ink('main', -0.36); for (let z = -90; z <= 90; z += 9) pen.box(10.6, 0.9, 1, 0, 14.6, z);
  pen.ink('lamp'); for (let z = -40; z <= 40; z += 8) pen.box(3, 0.14, 0.9, 0, 14.5, z + 4, {});
  for (const s of [1, -1]) { pen.ink('main', -0.2); pen.box(6, 15.4 - DEEP, 5, 0, DEEP, s * 33, { skip: 'yY', bevel: 0.4 }); pen.ink('main', 0.1); pen.box(9, 1.6, 8, 0, 13, s * 33, { bevel: 0.3 }); }
};

/** Somebody has paid for you to see this for half a second. It faces the train. */
const sign = (i: number): Draw => (pen) => {
  const w = 13, h = 7.4, gold = i % 2 === 0;
  pen.ink('main', -0.36); pen.box(1.1, 1 - DEEP, 1.1, 0, DEEP, -0.9, { skip: 'yY' });
  pen.box(w + 0.6, h + 0.6, 0.6, 0, 0.7, -0.35, { bevel: 0.1 });
  pen.ink(gold ? 'accent' : 'main', gold ? 0.26 : -0.44); pen.quad([-w / 2, 1, 0], [w / 2, 1, 0], [w / 2, 1 + h, 0], [-w / 2, 1 + h, 0]);
  pen.ink('main'); pen.quad([-w * 0.42, 2.6, 0.04], [w * 0.42, 2.6, 0.04], [w * 0.42, 6.4, 0.04], [-w * 0.42, 6.4, 0.04], pen.atlas.cell(WORDS[i % WORDS.length]));
  pen.ink('lamp'); for (let k = 0; k < 9; k++) pen.box(0.5, 0.3, 0.2, -w / 2 + 0.8 + (k * (w - 1.6)) / 8, h + 1.25, 0.05, { skip: 'z' });
};

export function city(rnd: Rnd): Item[] {
  const items: Item[] = [], R = (a: number, b: number): number => a + rnd() * (b - a), put = (key: string, draw: Draw, x: number, y: number, z: number, turn = 0): void => { items.push({ key, draw, at: spot(x, y, z, turn) }); };
  const signs = [0, 1, 2, 3].map(sign), houses = [tower(16, 24, rnd), tower(20, 46, rnd), tower(13, 60, rnd), tower(18, 8, rnd)], clouds = [cloud(17, 6, rnd), cloud(24, 8, rnd), cloud(12, 5, rnd)];
  for (let x = 20, i = 0; x < LOOP; x += 58, i++) put(`sign${i % 4}`, signs[i % 4], x, 0, (i % 2 ? 1 : -1) * R(29, 33), -Math.PI / 2 + (i % 2 ? 0.45 : -0.45));
  for (let x = 6, i = 0; x < LOOP; x += 34, i++) { const k = (i * 3) % 4; put(`house${k}`, houses[k], x + R(-5, 5), 0, (i % 2 ? 1 : -1) * R(48, 92)); }
  // Banks of cloud on both sides, some of them nearly as high as the roofs
  for (let x = 0, i = 0; x < LOOP; x += 27, i++) put(`cloud${i % 3}`, clouds[i % 3], x + R(-6, 6), R(-24, -11), (i % 2 ? 1 : -1) * R(31, 58), 0);
  return items;
}

/** Slabs in the haze on both sides. They go by with everything else, and every loop of them is the same. */
export function* skyline({ round }: Record<'past' | 'round' | 'end', Pen>, rnd: Rnd): Generator<void> {
  for (let i = 0; i < 26; i++) {
    const x = (i / 26) * LOOP, z = (i % 2 ? 1 : -1) * (120 + rnd() * 130), w = 9 + rnd() * 14, top = 14 + rnd() * rnd() * 90, v = -0.04 - rnd() * 0.1;
    for (let k = -2; k <= 2; k++) round.at(x + k * LOOP, 0, z, () => {
      round.ink('main', v);
      round.box(w, top - DEEP, w, 0, DEEP, 0, { skip: 'y' }); round.box(w * 0.55, 12, w * 0.6, w * 0.1, top, 0, { skip: 'y' }); round.box(0.8, 22, 0.8, 0, top + 10, 0, { skip: 'y' });
    });
    if (i % 6 === 5) yield;
  }
  round.ink('main', -0.3);
  for (let k = -2; k <= 2; k++) cable(round, [k * LOOP, 70, 150], [(k + 1) * LOOP, 70, 150], 30, 0.4, 10);
}
