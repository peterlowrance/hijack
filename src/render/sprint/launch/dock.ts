// Everything the ship slides past, in metres from where its middle lay before it set off. The ship goes
// towards +x: a hall, a long dock, the harbour mouth, open water, and the ice it runs into.
import { container, WINTER } from '../../kits/industrial';
import { chain, frost, icicles, lattice, plating, railing, sides, snowcap } from '../../kits/shapes';
import type { Pen } from '../../kits/pen';
import type { V2, V3 } from '../../kits/types';
import { crane } from '../../kits/shipyard/yard';
import { ship } from '../../kits/shipyard/ships';
import { SEA } from '../sea';
import { spot, type Item } from '../stage';

type Rnd = () => number;
/** The dock walls stand this far out, from this low to this high. */
export const WALL = 19, LOW = -13, TOP = 4;
/** Where the dock ends and the water begins, and where the ship's bow comes to rest. */
export const SHORE = 200, BERTH = 612;
/** The ice on the water repeats after this many metres, and none of it comes from behind the cliffs of the berth. */
export const LOOP = 320, FRONT = BERTH - 62;
/** Length of one stretch of dock wall. */
const L = 24;
/** The clamps that hold the ship: where the first one is, how far apart, and how many on each side. */
export const CLAMPS = { from: -127, step: 14, count: 18 } as const;

const pick = (rnd: Rnd, n: number): number => Math.floor(rnd() * n);

/** A stretch of dock wall facing +z: ribs with a lamp on each, a striped lip, and one thing people use. */
const wall = (kind: number, rnd: Rnd) => (pen: Pen): void => {
  const tall = TOP - LOW;
  pen.at(0, LOW, 0, () => plating(pen, L, tall - 0.8, Array(9).fill(1.9), () => 'concrete', rnd, 6));
  pen.ink('main', 0.08);
  pen.box(L, 0.8, 3.2, 0, TOP - 0.8, -1.4, { skip: 'yxX' });
  for (let x = -L / 2; x < L / 2; x += 4) pen.quad([x, TOP - 0.7, 0.22], [x + 4, TOP - 0.7, 0.22], [x + 4, TOP - 0.05, 0.22], [x, TOP - 0.05, 0.22], pen.atlas.cell('hazard'));
  for (const x of [-9, -1, 7]) {
    pen.ink('main', -0.34);
    pen.box(1.5, tall - 1, 1, x, LOW, 0.4, { skip: 'yz' });
    pen.ink('lamp');
    pen.box(0.5, 1.5, 0.12, x, 0.6, 0.94, { skip: 'z' });
  }
  if (kind === 0) pen.quad([1, -4.5, 0.04], [6, -4.5, 0.04], [6, 1.5, 0.04], [1, 1.5, 0.04], pen.atlas.cell('no58'));
  if (kind === 1) {
    // Workers' stairs, down in two flights
    pen.ink('main', -0.42);
    for (const [x0, y0, x1, y1] of [[10, TOP, 3, 0], [3, 0, 10, -5]] as const) {
      for (const z of [0.5, 1.9]) pen.bar([x0, y0, z], [x1, y1, z], 0.3);
      for (let i = 1; i < 9; i++) pen.box(0.7, 0.12, 1.4, x0 + ((x1 - x0) * i) / 9, y0 + ((y1 - y0) * i) / 9, 1.2);
      pen.bar([x0, y0 + 1.1, 1.9], [x1, y1 + 1.1, 1.9], 0.1);
    }
    pen.box(2.6, 0.25, 2, 2, -0.2, 1.2);
  }
  if (kind === 2) {
    // A lit workshop behind the wall
    pen.ink('main', -0.46);
    pen.box(6.4, 5, 0.1, 3, -4.6, 0.02, { skip: 'z' });
    pen.ink('lamp');
    for (const x of [1, 3, 5]) pen.box(1.4, 1.1, 0.1, x, -1.4, 0.08, { skip: 'z' });
    pen.ink('main', -0.26);
    pen.box(7.4, 0.4, 1.4, 3, 0.6, 0.5);
    pen.ink('main', 0.34);
    pen.at(3, 0, 0, () => icicles(pen, -3.4, 3.4, 0.6, 1.1, rnd, 1.6));
  }
  pen.ink('main', 0.36);
  pen.at(0, LOW, 0, () => frost(pen, L - 1, 9, rnd, 0.06));
  pen.ink('main', 0.26);
  pen.quad([-L / 2, TOP, -2.9], [L / 2, TOP, -2.9], [L / 2, TOP, -60], [-L / 2, TOP, -60]);
  pen.at(0, 0, -1.6, () => snowcap(pen, L, 2.6, TOP, rnd, 0.14));
  pen.ink('main', -0.32);
  railing(pen, -L / 2, L / 2, -2.6, TOP, 1.1, 3);
};

/** Assembly shed with a saw-tooth roof and lit windows. Its front is at z 0. */
const shed = (rnd: Rnd) => (pen: Pen): void => {
  const w = 22, h = 11, d = 16;
  pen.at(0, 0, -d / 2, () => {
    sides(pen, w, d, (l) => plating(pen, l, h, [3.6, 3.6, 3.6], () => `plate${pick(rnd, 6)}`, rnd, 6));
    for (let i = 0; i < 4; i++) {
      const x = -w / 2 + (w * i) / 4, e = w / 4;
      pen.ink('main', -0.2);
      pen.at(0, h, 0, () => pen.slab([[x, 0], [x + e, 0], [x, 3.4]], -d / 2, d / 2, true));
      pen.ink('main', 0.32);
      pen.quad([x, h + 3.42, d / 2], [x + e, h + 0.05, d / 2], [x + e, h + 0.05, -d / 2], [x, h + 3.42, -d / 2]);
    }
    pen.ink('lamp');
    for (let i = 0; i < 6; i++) pen.box(2, 1.3, 0.1, -w / 2 + 2.8 + i * 3.3, h - 2.4, d / 2, { skip: 'z' });
    pen.ink('main', -0.4);
    pen.box(8, 6.4, 0.2, -3, 0, d / 2, { skip: 'z' });
    pen.ink('main', -0.12);
    pen.box(9, 0.5, 1.6, -3, 6.4, d / 2 + 0.6);
    pen.quad([4, 1.5, d / 2 + 0.03], [8.6, 1.5, d / 2 + 0.03], [8.6, 5.4, d / 2 + 0.03], [4, 5.4, d / 2 + 0.03], pen.atlas.cell('no04'));
  });
};

const stack = (rnd: Rnd) => (pen: Pen): void => {
  const box = container(WINTER), ctx = { rnd, atlas: pen.atlas, occupied: () => false };
  for (const [x, y, z, turn] of [[-6.5, 0, -3, 0], [6.5, 0, -3, 0.06], [-5, 3, -3, 0], [-6, 6, -3.2, 0.08], [2, 0, -8, 0]]) pen.at(x, y, z, () => box(pen, { w: 12, h: 3, d: 3, ...ctx }), turn);
};

/** A travelling bridge right over the ship, so high that nothing on deck reaches it. Runs along z. */
const arch = (rnd: Rnd) => (pen: Pen): void => {
  const out = WALL + 4, h = 25;
  for (const s of [-1, 1]) {
    pen.ink('main', -0.3);
    pen.box(9, 1.4, 2.4, 0, TOP, s * out, { bevel: 0.2 });
    pen.ink('main', -0.14);
    for (const x of [-3.6, 3.6]) pen.bar([x, TOP + 1, s * out], [x * 0.5, h, s * (out - 1)], 1.2);
    pen.ink('main', -0.36);
    pen.bar([-3.3, TOP + 2, s * out], [2.2, 16, s * (out - 0.6)], 0.4);
    pen.bar([3.3, TOP + 2, s * out], [-2.2, 16, s * (out - 0.6)], 0.4);
  }
  pen.ink('main', -0.1);
  for (const x of [-1.9, 1.9]) pen.box(1, 2.4, out * 2 + 8, x, h, 0, { bevel: 0.15 });
  pen.ink('main', -0.34);
  for (let z = -out; z <= out; z += 3) pen.box(3, 0.5, 0.4, 0, h + 0.5, z);
  pen.ink('main', 0.3);
  for (const x of [-1.9, 1.9]) pen.box(1.05, 0.2, out * 2 + 8, x, h + 2.4, 0);
  for (const s of [-1, 1]) pen.at(s * 2.44, h + 0.3, 6, () => pen.quad([-5, 0, 0], [5, 0, 0], [5, 1.7, 0], [-5, 1.7, 0], pen.atlas.cell('hazard')), (s * Math.PI) / 2);
  // Trolley, and its chains swinging over the deck
  const at = -8 + rnd() * 16;
  pen.ink('main', -0.22);
  pen.box(5.4, 1.6, 4, 0, h + 2.4, at, { bevel: 0.2 });
  pen.ink('main', -0.42);
  pen.at(0, h, at, () => chain(pen, 7, 1.1, 0.2));
  pen.at(0.4, h, at - 12, () => chain(pen, 4.5, 0.9, 0.16));
  pen.ink('lamp');
  for (const z of [-12, -4, 4, 12]) pen.box(1.2, 0.3, 0.9, 0, h - 0.3, z);
};

/** One rib of the hall the ship was built in: two lattice legs and a pitched truss. Runs along z. */
const rib = (pen: Pen): void => {
  const out = WALL + 1.5, eaves = 21, peak = 28;
  for (const s of [-1, 1]) {
    pen.ink('main', -0.26);
    lattice(pen, [0, TOP - 2, s * out], [0, eaves, s * (out - 0.5)], 2.4, 2, 7, 0.3);
    lattice(pen, [0, eaves, s * (out - 0.5)], [0, peak, 0], 2, 2, 8, 0.28);
    pen.ink('main', -0.4);
    // Half its roof has been taken off already
    pen.box(14, 0.4, 1, 0, eaves + 0.6, s * (out - 1.5));
    pen.box(14, 0.4, 1, 0, 25, s * 9);
  }
  pen.box(14, 0.5, 1.4, 0, peak + 0.4, 0);
  pen.ink('lamp');
  for (const s of [-1, 1]) pen.box(0.9, 0.35, 3, 0, eaves - 0.4, s * 9);
  pen.ink('main', -0.36);
  for (const s of [-1, 1]) pen.box(0.1, 4, 0.1, 0, eaves - 0.2, s * 9);
};
/** Roof sheets left on the hall, with snow on them. */
const roof = (pen: Pen): void => {
  const a: V3 = [-7, 21.8, 19.6], b: V3 = [7, 21.8, 19.6], c: V3 = [7, 29.2, 0], d: V3 = [-7, 29.2, 0];
  pen.ink('main', -0.3);
  pen.quad(a, d, c, b);
  pen.ink('main', 0.3);
  pen.quad(a, b, c, d);
};

/** The gable it leaves by: a black frame with the yard's number over the way out. */
const gable = (pen: Pen): void => {
  pen.ink('main', -0.38);
  for (const s of [-1, 1]) pen.box(3, 26, 6, 0, TOP - 2, s * (WALL + 4), { bevel: 0.2 });
  pen.box(3, 7, WALL * 2 + 14, 0, 22, 0, { bevel: 0.2 });
  for (const s of [-1, 1]) pen.at(s * 1.53, 0, 0, () => {
    for (let x = -21; x < 21; x += 6) pen.quad([x, 22.2, 0], [x + 6, 22.2, 0], [x + 6, 23.4, 0], [x, 23.4, 0], pen.atlas.cell('hazard'));
    pen.quad([-3, 23.8, 0], [3, 23.8, 0], [3, 28.6, 0], [-3, 28.6, 0], pen.atlas.cell('no17'));
  }, (s * Math.PI) / 2);
  pen.ink('main', 0.3);
  pen.box(3.4, 0.3, WALL * 2 + 14, 0, 29, 0);
};

/** What holds the ship: a steel arm hinged on the wall that reaches over its rail. Origin at the hinge, reaching to +z. */
const clamp = (pen: Pen): void => {
  const far = WALL - 11.4;
  pen.ink('main', -0.4);
  pen.at(-1.3, 0, 0, () => pen.lathe([[0.9, 0], [0.9, 2.6]], 10), 0, 0, -Math.PI / 2);
  pen.ink('main', -0.08);
  pen.box(1.8, 1.5, far, 0, -0.6, far / 2, { bevel: 0.2 });
  pen.ink('main', -0.34);
  pen.box(2.4, 3, 1.2, 0, -0.9, far, { bevel: 0.25 });
  for (const s of [-1, 1]) pen.at(s * 0.92, -0.4, far / 2, () => pen.quad([-far / 2 + 0.6, 0, 0], [far / 2 - 0.8, 0, 0], [far / 2 - 0.8, 1.1, 0], [-far / 2 + 0.6, 1.1, 0], pen.atlas.cell('hazard')), (s * Math.PI) / 2);
  pen.ink('main', 0.3);
  pen.box(1.7, 0.16, far - 1, 0, 0.9, far / 2);
};

/** Sleepers and two greased rails: what the ship slides on. */
const slip = (pen: Pen): void => {
  pen.ink('main', -0.1);
  pen.quad([-L / 2, LOW, WALL], [L / 2, LOW, WALL], [L / 2, LOW, -WALL], [-L / 2, LOW, -WALL]);
  for (let x = -L / 2 + 3; x < L / 2; x += 6) { pen.ink('main', -0.42); pen.box(1.6, 0.7, 30, x, LOW, 0, { skip: 'y' }); }
  pen.ink('main', 0.3);
  for (const z of [-7, 7]) pen.box(L, 0.5, 1.4, 0, LOW + 0.7, z, { skip: 'yxX' });
};

/** The end of the dock: a round pier head with a light on it. */
const pier = (pen: Pen): void => {
  pen.ink('main', 0.02);
  pen.lathe([[9, LOW], [8, TOP + 1]], 14);
  pen.ink('main', 0.3);
  pen.lathe([[8.1, TOP + 1], [8, TOP + 1.3]], 14);
  pen.ink('main', -0.3);
  pen.lathe([[3, TOP + 1], [2.2, 14]], 10);
  pen.ink('main', 0.3);
  pen.lathe([[2.75, 7.4], [2.5, 10.6]], 10, false);
  pen.ink('main', -0.4);
  pen.lathe([[3.4, 14], [3.4, 14.5]], 10);
  pen.ink('lamp');
  pen.lathe([[1.5, 14.5], [1.5, 16.6]], 8, false);
  pen.ink('main', -0.4);
  pen.lathe([[2.2, 16.6], [0.2, 18.4]], 8);
};

/** Hewn ice standing in the water: slanted facets in every shade, white on top. Waterline at y 0. */
const crag = (w: number, h: number, d: number, rnd: Rnd) => (pen: Pen): void => {
  const n = 9, plan: V2[] = Array.from({ length: n }, (_, i) => { const a = ((i + rnd() * 0.6) / n) * Math.PI * 2, k = 0.8 + rnd() * 0.3; return [(Math.cos(a) * w * k) / 2, (Math.sin(a) * d * k) / 2]; });
  const lift = plan.map(() => 0.72 + rnd() * 0.4), split = plan.map(() => 0.3 + rnd() * 0.35);
  const at = (i: number, k: 0 | 1 | 2): V3 => { const [x, z] = plan[i % n], y = k === 0 ? -3 : h * (k === 1 ? split[i % n] : lift[i % n]), pull = k === 2 ? 0.76 : k ? 0.96 : 1; return [x * pull, y, z * pull]; };
  for (let i = 0; i < n; i++) for (const k of [0, 1] as const) {
    const v = pick(rnd, 3) + (k ? 1 : 0);
    pen.as(6000 + ((i + k) % 3), () => pen.tiled(at(i + 1, k), at(i, k), at(i, (k + 1) as 1), at(i + 1, (k + 1) as 1), 6, () => pen.atlas.cell(`ice${v}`), rnd));
  }
  pen.ink('main', 0.36);
  const top: V3 = [0, h * 0.95, 0];
  for (let i = 0; i < n; i++) pen.as(6010, () => pen.fan([at(i + 1, 2), at(i, 2), top]));
};

/** A sheet of ice adrift. Waterline at y 0. */
const floe = (r: number, rnd: Rnd) => (pen: Pen): void => {
  const n = 9, rim: V2[] = Array.from({ length: n }, (_, i) => { const a = ((i + rnd() * 0.5) / n) * Math.PI * 2, k = r * (0.65 + rnd() * 0.45); return [Math.cos(a) * k, Math.sin(a) * k * 0.8]; });
  pen.ink('main', 0.34);
  pen.at(0, 0, 0, () => pen.slab(rim, -0.6, 0.55), 0, -Math.PI / 2);
  pen.ink('main', -0.12);
  pen.at(0, 0, 0, () => pen.slab(rim.map(([x, y]) => [x * 1.05, y * 1.05] as V2), -0.8, 0.2), 0, -Math.PI / 2);
  pen.at(r * 0.2, 0.4, 0, () => crag(r * 0.5, r * 0.24, r * 0.4, rnd)(pen));
};

/** Everything near enough to throw a shadow. Clamps come first, so that item n is clamp n. */
export function dockside(rnd: Rnd): Item[] {
  const items: Item[] = [], put = (key: string, draw: (pen: Pen) => void, x: number, y: number, z: number, turn = 0): void => { items.push({ key, draw, at: spot(x, y, z, turn) }); };
  const R = (a: number, b: number): number => a + rnd() * (b - a);
  for (let i = 0; i < CLAMPS.count * 2; i++) items.push({ key: 'clamp', draw: clamp, at: clampAt(i, 0) });

  const walls = [0, 1, 2, 3].map((k) => wall(k, rnd)), sheds = [shed(rnd), shed(rnd)], stacks = [stack(rnd), stack(rnd)], arches = [arch(rnd), arch(rnd)];
  for (let x = -300 + L / 2, i = 0; x < SHORE; x += L, i++) {
    put('slip', slip, x, 0, 0);
    for (const s of [-1, 1]) {
      const k = (i * 3 + (s > 0 ? 1 : 0) + pick(rnd, 2)) % 4, turn = s > 0 ? Math.PI : 0;
      put(`wall${k}`, walls[k], x, 0, s * WALL, turn);
      if (x < -60 || x > SHORE - 20) continue;
      // Behind the wall something else every time: the roofs go up and down as they pass.
      const what = (i + (s > 0 ? 2 : 0)) % 4;
      if (what === 0 || what === 2) put(`shed${what / 2}`, sheds[what / 2], x, TOP, s * (WALL + R(5, 9)), turn);
      else if (what === 1) put(`stack${pick(rnd, 2)}`, stacks[pick(rnd, 2)], x + R(-3, 3), TOP, s * (WALL + 6), turn);
      else put('crane', (pen) => crane(pen, 13, 21, 14, 8), x, TOP, s * (WALL + 7), s * (Math.PI / 2) + R(-0.5, 0.5));
    }
  }
  // The hall: ribs overhead one after another, then out into the light.
  for (let x = -258, i = 0; x <= -76; x += 14, i++) {
    put('rib', rib, x, 0, 0);
    if (i % 3 !== 2) put('roof', roof, x, 0, 0, i % 2 ? Math.PI : 0);
  }
  put('gable', gable, -66, 0, 0);
  [-22, 34, 78, 134, 176].forEach((x, i) => put(`arch${i % 2}`, arches[i % 2], x, 0, 0));
  for (const s of [-1, 1]) put('pier', pier, SHORE + 2, 0, s * (WALL + 9));

  return items;
}

/** An arch of ice the ship runs under: the one thing at sea that shows its speed to somebody looking straight ahead. */
const iceArch = (rnd: Rnd) => (pen: Pen): void => {
  type Point = [number, number];
  const outer: Point[] = [[31, -3], [28, 11], [20, 25], [4, 33], [-13, 29], [-25, 18], [-32, -3]], inner: Point[] = [[19, -3], [18.6, 9], [14, 19], [3, 24], [-9, 22], [-18, 12], [-19.5, -3]];
  // Hacked about, so that no two of them have the same line.
  for (const line of [outer, inner]) for (let i = 1; i + 1 < line.length; i++) { line[i][0] += (rnd() - 0.5) * 2.4; line[i][1] += (rnd() - 0.4) * 3; }
  const deep = outer.map(() => 4.5 + rnd() * 3), at = ([z, y]: V2, x: number): V3 => [x, y, z];
  const face = (a: V3, b: V3, c: V3, d: V3, part: number, v: number): void => pen.as(6100 + part, () => pen.tiled(a, b, c, d, 6, () => pen.atlas.cell(`ice${v}`), rnd));
  for (let i = 0; i + 1 < outer.length; i++) {
    const j = i + 1, a = deep[i], b = deep[j], v = pick(rnd, 3);
    face(at(outer[i], -a), at(outer[j], -b), at(inner[j], -b * 0.8), at(inner[i], -a * 0.8), i % 3, v + 1);
    face(at(outer[j], b), at(outer[i], a), at(inner[i], a * 0.8), at(inner[j], b * 0.8), i % 3, v + 1);
    face(at(inner[i], -a * 0.8), at(inner[j], -b * 0.8), at(inner[j], b * 0.8), at(inner[i], a * 0.8), 3 + (i % 2), v);
    pen.ink('main', 0.36);
    pen.as(6110, () => pen.quad(at(outer[j], -b), at(outer[i], -a), at(outer[i], a), at(outer[j], b)));
  }
  // Spikes on top, and icicles as long as a man under it
  for (const [z, r, h] of [[-24, 3, 9], [-15, 2.4, 7], [9, 3.4, 10], [19, 2.6, 8], [27, 3, 12]]) {
    const foot = z < 0 ? 17 + (z + 24) * 1.2 : 27 - (z - 9) * 1.1, base = Array.from({ length: 5 }, (_, k): V3 => { const t = (k / 5) * Math.PI * 2 + rnd(); return [Math.cos(t) * r, foot - 4, z + Math.sin(t) * r]; }), tip: V3 = [(rnd() - 0.5) * 2, foot + h * 0.7, z + (rnd() - 0.5) * 3];
    base.forEach((v, k) => { pen.ink('main', 0.1 + 0.26 * ((k * 2) % 5) / 5); pen.as(6120 + (k % 3), () => pen.fan([base[(k + 1) % 5], v, tip])); });
  }
  pen.ink('main', 0.34);
  for (let i = 1; i < 5; i++) for (const k of [0.25, 0.7]) {
    const z = inner[i][0] + (inner[i + 1][0] - inner[i][0]) * k, y = inner[i][1] + (inner[i + 1][1] - inner[i][1]) * k + 0.3, l = 1.4 + rnd() * 2.4, x = (rnd() - 0.5) * 5;
    for (let c = 0; c < 4; c++) { const p = (n: number): V3 => [x + Math.cos((n / 4) * 6.283) * 0.5, y, z + Math.sin((n / 4) * 6.283) * 0.5]; pen.fan([p(c), p(c + 1), [x, y - l, z]]); }
  }
};

/** Out on the water: sheets of ice at the hull, towers of it that stand higher than the deck, and arches overhead. */
export function iceField(rnd: Rnd): Item[] {
  const items: Item[] = [], put = (key: string, draw: (pen: Pen) => void, x: number, z: number, turn: number): void => { items.push({ key, draw, at: spot(x, SEA, z, turn) }); };
  const R = (a: number, b: number): number => a + rnd() * (b - a);
  const floes = [floe(4, rnd), floe(7, rnd)], towers = [crag(9, 17, 8, rnd), crag(12, 22, 10, rnd), crag(16, 14, 12, rnd)], arches = [iceArch(rnd), iceArch(rnd)];
  for (let i = 0; i < 3; i++) put(`arch${i % 2}`, arches[i % 2], 40 + (i * LOOP) / 3, 0, i % 2 ? Math.PI : 0);
  // One tower at a time, left and right, so close that they flash by. None inside an arch.
  for (let x = 12, i = 0; x < LOOP - 6; x += 20, i++) {
    const s = i % 2 ? 1 : -1, k = i % 3, near = Math.abs(((x - 40 + LOOP / 6) % (LOOP / 3)) - LOOP / 6) < 14;
    put(`tower${k}`, towers[k], x, s * (near ? 44 : R(21.5, 24.5) + k * 1.8), rnd() * 6);
  }
  for (let x = 0, i = 0; x < LOOP; x += 12, i++) { const k = pick(rnd, 2); put(`floe${k}`, floes[k], x + R(-3, 3), (i % 2 ? 1 : -1) * R(17, 34), rnd() * 6); }
  const bergs = [crag(30, 24, 22, rnd), crag(24, 32, 20, rnd)];
  for (let i = 0; i < 4; i++) put(`berg${i % 2}`, bergs[i % 2], 20 + i * 80 + R(-8, 8), (i % 2 ? -1 : 1) * R(52, 66), rnd() * 6);
  const hull = [ship, ship].map((draw, i) => (pen: Pen) => { draw(pen, { length: 90 - i * 10, beam: 21, height: 19 - i * 2, rake: 8, value: -0.24, tower: 1.1 }, rnd); });
  put('ship0', hull[0], 90, 92, 0.4); put('ship1', hull[1], 240, -96, 2.4);
  return items;
}

/** Where it runs aground: cliffs of ice on both sides, lower and further out where it begins, and a wall with a gap. */
export function berth(rnd: Rnd): Item[] {
  const items: Item[] = [], put = (key: string, draw: (pen: Pen) => void, x: number, z: number, turn = 0): void => { items.push({ key, draw, at: spot(x, SEA, z, turn) }); };
  const cliffs = [crag(34, 34, 20, rnd), crag(30, 42, 22, rnd), crag(36, 28, 20, rnd)];
  for (let x = BERTH - 96, i = 0; x < BERTH + 40; x += 21, i++) for (const s of [-1, 1]) {
    const k = (i + (s > 0 ? 1 : 0)) % 3, open = Math.max(0, (BERTH - 20 - x) / 76);
    put(`cliff${k}`, cliffs[k], x, s * (28 + open * 22), rnd() * 0.5 - 0.25);
  }
  const shelf = crag(15, 11, 22, rnd);
  for (const [x, z] of [[BERTH + 7, 14], [BERTH + 7, -14], [BERTH + 11, 0]]) put('shelf', shelf, x, z);
  return items;
}

/** Pieces of the berth that come over the bow: pale all round, or they would be black holes against the sky. */
export const BLOCKS = 10;
export function iceBlocks(rnd: Rnd): Item[] {
  const lump = (r: number) => (pen: Pen): void => {
    const n = 6, rim: V3[] = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k = r * (0.7 + rnd() * 0.5); return [Math.cos(a) * k, (rnd() - 0.5) * r * 0.5, Math.sin(a) * k]; });
    for (let i = 0; i < n; i++) for (const y of [r * 0.75, -r * 0.65]) {
      pen.ink('main', 0.22 + rnd() * 0.24);
      pen.fan(y > 0 ? [rim[(i + 1) % n], rim[i], [0, y, 0]] : [rim[i], rim[(i + 1) % n], [0, y, 0]]);
    }
  };
  const shapes = [lump(1.6), lump(2.5)];
  return Array.from({ length: BLOCKS }, (_, i) => ({ key: `block${i % 2}`, at: spot(0, 0, 0), draw: shapes[i % 2] }));
}

/** Clamp `i`, `up` 0 closed to 1 thrown right back. Even ones are on the left of somebody facing the bow. */
export function clampAt(i: number, up: number): ReturnType<typeof spot> {
  const s = i % 2 ? 1 : -1;
  return spot(CLAMPS.from + Math.floor(i / 2) * CLAMPS.step, 0.6, s * WALL, s > 0 ? Math.PI : 0, -1.9 * up);
}

/** The skyline: cranes, the edge of the land, and mountains. Too far away for shadows. */
export function* farShore({ past, round, end }: Record<'past' | 'round' | 'end', Pen>, rnd: Rnd): Generator<void> {
  // Land on both sides as far as the harbour mouth, and its edge.
  past.ink('main', 0.24);
  for (const s of [-1, 1]) {
    const a = s * (WALL + 55), b = s * 330;
    past.quad([-330, TOP - 0.1, Math.max(a, b)], [SHORE, TOP - 0.1, Math.max(a, b)], [SHORE, TOP - 0.1, Math.min(a, b)], [-330, TOP - 0.1, Math.min(a, b)]);
  }
  for (const s of [-1, 1]) past.at(SHORE, LOW, s * 180, () => plating(past, 322, TOP - LOW, [6, 6, 6], () => 'concrete', rnd, 16), Math.PI / 2);
  yield;
  for (const [x, z, turn, base] of [[-20, 78, 2.4, 20], [70, -84, 0.4, 24], [130, 82, 1.9, 18], [190, -72, 1, 22]]) { past.at(x, TOP, z, () => crane(past, base, base * 1.5, base * 1.2, base), turn); yield; }
  // Ridges run along the way and never end, so every loop of them is the same.
  for (const s of [-1, 1]) for (const [z, h, v] of [[190, 40, -0.1], [260, 74, 0.08]]) for (const at of [40, 200]) {
    const turn = s > 0 ? Math.PI : 0, x = at + rnd() * 50, line = ridgeLine(230, h, rnd);
    for (let k = -2; k <= 2; k++) ridge(round, x + k * LOOP, s * z, line, v, turn);
  }
  for (const [x, h, v] of [[BERTH + 120, 60, -0.1], [BERTH + 190, 96, 0.08]]) for (const z of [-150, 0, 150]) ridge(end, x, z, ridgeLine(240, h, rnd), v, -Math.PI / 2);
}

function ridgeLine(w: number, h: number, rnd: Rnd): V2[] {
  const line: V2[] = [[w / 2, -12], [-w / 2, -12]], steps = 9, peak = 0.3 + rnd() * 0.4;
  for (let k = 0; k <= steps; k++) { const t = k / steps, up = t < peak ? t / peak : (1 - t) / (1 - peak); line.push([-w / 2 + w * t, h * (0.1 + 0.9 * up ** 1.3) * (0.75 + rnd() * 0.45)]); }
  return line;
}
function ridge(pen: Pen, x: number, z: number, line: readonly V2[], value: number, turn: number): void {
  pen.ink('main', value);
  pen.at(x, 0, z, () => pen.shape(line), turn);
}
