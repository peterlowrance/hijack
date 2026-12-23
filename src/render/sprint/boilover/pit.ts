// Where the tower stands: a pit as deep as a house is high. From its floor you see walls; from the top of the tower, the whole refinery.
import type * as THREE from 'three';
import { DECK, TOWER } from '../../../game/content/sprints/refinery.boilover';
import { grey } from '../../kits/atlas';
import { Pen } from '../../kits/pen';
import { between, blades, Brush, onWall, overgrow, palm, thicket, type Rnd } from '../../kits/refinery/growth';
import { column } from '../../kits/refinery/plant';
import { pour } from '../../kits/refinery/torn';
import { lattice } from '../../kits/shapes';
import type { ArenaPlan, BackdropContext, V2, V3 } from '../../kits/types';
import { spot } from '../stage';
import { mainTank, tankAt } from './tank';
import { brackets, leaks, perch, scaffold, signBoards, towerShell } from './tower';

/** Its walls, seen from above: the acid fills it from one to the other. */
const WEST = -80, EAST = 59, SIDE = 62;
export const AREA = { x: (WEST + EAST) / 2, z: 0, w: EAST - WEST, d: SIDE * 2 };
const { foot, floor, rim } = TOWER, DEEP = rim - floor;

/** Which way round this one is: +1, or -1 mirrored. The first ramp says it. */
export const sideOf = ({ looks, solids }: Pick<ArenaPlan, 'looks' | 'solids'>): number => Math.sign(solids[looks.indexOf('ramp')].c.z);

/** What lies on every walkway: pale plates with thin seams, a little worn, so that what is run on is light wherever you are. Behind the gate a broad line leads to the door. */
export function paintDeck(g: CanvasRenderingContext2D, { size: { x: w, z: d } }: ArenaPlan, rnd: Rnd): void {
  const x0 = -w / 2 - 6, z0 = -d / 2 - 6, step = 1.9;
  g.fillStyle = grey(0.14); g.fillRect(x0, z0, w + 12, d + 12);
  g.fillStyle = grey(-0.16);
  for (let x = x0; x < -x0; x += step) for (let z = z0; z < -z0; z += step) if (rnd() < 0.16) g.fillRect(x, z, step, step);
  g.fillStyle = grey(-0.42);
  for (let x = x0; x < -x0; x += step) g.fillRect(x - 0.04, z0, 0.08, d + 12);
  for (let z = z0; z < -z0; z += step) g.fillRect(x0, z - 0.04, w + 12, 0.08);
  for (let i = 0; i < 260; i++) { g.fillStyle = grey(rnd() < 0.6 ? -0.16 : 0.3); g.beginPath(); g.ellipse(between(rnd, x0, -x0), between(rnd, z0, -z0), between(rnd, 0.3, 1.3), between(rnd, 0.15, 0.6), rnd() * 3, 0, 7); g.fill(); }
  g.fillStyle = grey(-0.42);
  for (let x = EAST + 5; x < w / 2 - 12; x += 5) { g.beginPath(); g.moveTo(x, -2); g.lineTo(x + 2.2, 0); g.lineTo(x, 2); g.lineTo(x - 1.4, 2); g.lineTo(x + 0.8, 0); g.lineTo(x - 1.4, -2); g.fill(); }
}

/** What never moves: the tower, what hangs on it, the tank beside the way, and the rock that the gate stands on. */
export const pit = (plan: ArenaPlan) => function* ({ rnd, atlas, near, far }: BackdropContext): Generator<void> {
  const s = sideOf(plan), at = (name: string): Brush => new Brush(near(name)).at(0, foot, 0);
  yield* towerShell(new Brush(far).at(0, foot, 0), rnd);
  const held = at('brackets'), across = (turn: number): number => (s < 0 && Math.abs(Math.sin(turn)) < 0.5 ? turn + Math.PI : turn);
  // North, east, south and west of the tower, at the heights the way goes by.
  for (const [turn, x0, x1, y, out] of [[0, -9, 9, 6.5, 7], [Math.PI, -9, 9, DECK.door, 7.5], [-Math.PI / 2, -8, 3, DECK.door, 7.5], [Math.PI / 2, -4, 4, DECK.balcony, 10], [0, -10, 10, 32.5, 9]]) brackets(held, across(turn), x0, x1, y, out);
  held.draw((pen) => { scaffold(pen, s); signBoards(pen, s); });
  // These hang over the upper way: no shadow, or it would be half dark.
  perch(new Brush(far).at(0, foot, 0), rnd, s);
  yield;
  overhead(far, s);
  far.at(0, foot, 0, () => leaks(far, s, rnd));
  const own = new Pen(atlas);
  mainTank(own, rnd);
  near('tank').stamp(own, tankAt(s));
  yield;
  tunnel(near('tunnel'));
  bastion(near('bastion'), rnd);
  yield;
  const wild = new Brush(near('gate jungle'));
  for (const k of [1, -1]) for (let x = EAST + 4; x < 104; x += 7) { thicket(wild.at(x, foot + rim, k * between(rnd, 13, 17)), 3.4, between(rnd, 2.4, 4.6), 2.4, rnd, 4, -0.1); palm(wild.at(x + 3, foot + rim, k * 11), 7, between(rnd, 1.6, 2.8), rnd); if (x < 92) blades(wild.at(x, foot + rim, k * 9.6), 7, 1.2, rnd); }
  yield;
};

/** A wall as high as the pit is deep, facing +z: darker than the acid in front of it, on the sunny sides too. */
function panels(pen: Pen, l: number, rnd: Rnd): void {
  const n = Math.round(l / 9), w = l / n, rows = 6, h = (DEEP - 0.8) / rows;
  for (let y = 0; y < rows; y++) for (let i = 0; i < n; i++) { const x = -l / 2 + i * w; pen.ink('main', between(rnd, -0.42, -0.3)); pen.quad([x, y * h, 0], [x + w, y * h, 0], [x + w, (y + 1) * h, 0], [x, (y + 1) * h, 0]); }
}

/** The gate stands on a block of its own, a little in front of the wall of the pit: the wall leans with everything else, the way must not. */
function bastion(pen: Pen, rnd: Rnd): void {
  const half = 19, x0 = EAST - 0.9, long = 48;
  pen.at(x0, foot + floor, 0, () => panels(pen, half * 2, rnd), -Math.PI / 2);
  for (const k of [1, -1]) pen.at(x0 + long / 2, foot + floor, k * half, () => panels(pen, long, rnd), k > 0 ? 0 : Math.PI);
  pen.ink('accent', 0.46); pen.box(1.2, 0.85, half * 2, x0 + 0.5, foot + rim - 0.94, 0, { skip: 'yX' });
  pen.ink('main', -0.2); pen.box(long, 0.8, half * 2, x0 + long / 2 + 0.6, foot + rim - 0.9, 0, { skip: 'yx' });
}

/** A wall of the pit, facing +z, `l` long. `gate`: the one with the way out on top. */
function wall(b: Brush, l: number, rnd: Rnd, gate: boolean): void {
  b.draw((pen) => {
    panels(pen, l, rnd);
    pen.ink('main', -0.44);
    for (let x = -l / 2 + 4; x < l / 2; x += 13) pen.box(1.8, DEEP - 0.8, 1.1, x, 0, 0.4, { skip: 'zyY' });
    pen.ink('accent', 0.46);
    pen.box(l, 0.8, 2.4, 0, DEEP - 0.8, -0.8, { skip: 'yxX' });
    pen.ink('main', -0.16);
    for (const y of [8, 18.5]) pen.at(-l / 2, y, 1.4, () => pen.lathe([[0.9, 0], [0.9, l]], 10, false), 0, 0, -Math.PI / 2);
    pen.ink('main', -0.42);
    for (let x = -l / 2 + 6; x < l / 2; x += 9) for (const y of [8, 18.5]) pen.at(x, y, 1.4, () => pen.lathe([[1.06, 0], [1.06, 0.5]], 10), 0, 0, -Math.PI / 2);
  });
  // Drains that have been running for years
  for (const x of gate ? [-30, 27] : [-24, 21]) b.at(x, 0, 0.2).draw((pen) => pour(pen, 3, between(rnd, 13, 16), rnd));
  overgrow(b, onWall(l / 2, DEEP), -l / 2, l / 2, DEEP, 4, rnd, 0.55, 2.2);
}

/** The main over the upper way, with a joint over every place where it is going to burst. */
function overhead(pen: Pen, side: number): void {
  const { at, aside, middle } = TOWER.joints, slope = (at[3][1] - at[0][1]) / (at[3][0] - at[0][0]), high = (x: number): number => foot + at[0][1] + (x - at[0][0]) * slope + 4.7, z = side * middle, r = 0.55;
  pen.ink('main', -0.08);
  pen.tube([[19.4, high(19.4), z], [-11, high(-11), z]], r, 10);
  for (const x of [19, 3, -10.6]) { pen.ink('main', -0.4); for (const k of [-1, 1]) pen.bar([x, high(x) - 4.9, z + k * 3.6], [x, high(x) + 0.3, z + k * 3.6], 0.2); pen.box(0.3, 0.3, 7.4, x, high(x) - 0.9, z, {}); }
  for (const [x] of at) for (const k of [-1, 1]) {
    const y = high(x), out = z + k * aside;
    pen.ink('main', -0.08);
    pen.tube([[x, y, z], [x, y - 0.1, out], [x, y - 1, out]], 0.34, 8);
    pen.ink('accent', 0.5);
    pen.at(x, y - 1.05, out, () => pen.lathe([[0.5, 0], [0.5, 0.35]], 10));
    pen.at(x, y, z, () => pen.lathe([[r + 0.12, -0.3], [r + 0.12, 0.3]], 10), 0, 0, -Math.PI / 2);
  }
}

/** Where the way comes from: a round mouth in the west wall. */
function tunnel(pen: Pen): void {
  pen.at(WEST + 9.1, foot, 0, () => {
    pen.ink('main', -0.2);
    pen.at(0, 2.6, 0, () => pen.lathe([[6.4, -10], [6.4, 0], [5.2, 0.6]], 20, false), 0, 0, -Math.PI / 2);
    pen.ink('main', -0.5);
    pen.at(-0.3, 2.6, 0, () => pen.lathe([[0.01, 0], [5.3, 0]].reverse() as [number, number][], 20, false), 0, 0, -Math.PI / 2);
  });
}

/** How far below the rim the land outside lies. The refinery stands on a rock: from the bottom you see nothing of the land, from the top it is a long way down. */
const BELOW = 32;

/** A tank out in the acid: dark, with a pale roof, because it is mostly seen from above. Stands on the floor of the pit. */
function silo(pen: Pen, r: number, h: number): void {
  pen.ink('main', -0.36); pen.lathe([[r, 0], [r, h]], 18, false);
  pen.ink('main', -0.5); for (let y = 4; y < h - 3; y += 4) pen.lathe([[r + 0.12, y], [r + 0.12, y + 0.35]], 18, false);
  pen.ink('accent', 0.46); pen.lathe([[r + 0.25, h - 0.9], [r + 0.25, h]], 18);
  pen.ink('main', -0.4); pen.cyl(r * 0.72, 0.1, 0, h, 0, 18); pen.ink('accent', 0.3); pen.cyl(r * 0.24, 0.8, 0, h, 0, 10);
  pen.ink('main', -0.34); pen.at(r + 0.5, 0, 0, () => pen.lathe([[0.4, 0], [0.4, h + 1.2]], 8));
}
/** Open tanks that boil over beside the upper way, with their tops about as high as its floor: at the end of a leg one runs over right in front of you, and beside the way you look into them. `runs`: on which sides, in radians from +z. */
export const VATS = [
  { x: 25, z: 41, r: 8, y: 35.5, runs: [Math.PI, 2.3, -2.2] }, { x: 2, z: 35.5, r: 7, y: 31.8, runs: [Math.PI, 2.2, -2.3] }, { x: -21, z: 37, r: 7.5, y: 33.8, runs: [Math.PI, 2.4, -2.4] },
  { x: -41, z: -19, r: 7, y: 37, runs: [0, 0.8, -0.8] }, { x: 41, z: -19.5, r: 6.5, y: 29, runs: [-0.6, -1.4, 0.4] },
] as const;
function vat(pen: Pen, { x, z, r, y, runs }: (typeof VATS)[number], base: number, side: number, rnd: Rnd): void {
  const h = y - floor;
  pen.at(x, base, side * z, () => {
    pen.ink('main', -0.4); pen.lathe([[r, 0], [r, h]], 22, false);
    pen.ink('main', -0.5); for (let k = 5; k < h - 3; k += 5) pen.lathe([[r + 0.12, k], [r + 0.12, k + 0.4]], 22, false);
    pen.ink('accent', 0.46); pen.lathe([[r + 0.2, h - 0.9], [r + 0.2, h], [r - 0.5, h]], 22, false);
    // Full to the brim: light, with dark rings drifting on it
    pen.ink('lamp'); pen.cyl(r - 0.4, 0.05, 0, h - 0.1, 0, 22);
    pen.ink('main', -0.5);
    for (let i = 0; i < 9; i++) { const a = rnd() * 6.3, o = Math.sqrt(rnd()) * r * 0.7, w = between(rnd, 0.4, 1.2); pen.at(Math.cos(a) * o, h - 0.02, Math.sin(a) * o, () => { for (let k = 0; k < 9; k++) { const p = (k / 10) * 6.3, q = ((k + 1) / 10) * 6.3, e = (t: number, l: number): V3 => [Math.sin(t) * l * 1.5, 0, Math.cos(t) * l]; pen.quad(e(p, w), e(p, w + 0.16), e(q, w + 0.16), e(q, w)); } }, rnd() * 3); }
    for (const a of runs) pen.at(0, 0, 0, () => pen.at(0, 0, r + 0.1, () => pour(pen, between(rnd, 2.6, 4), h, rnd)), side > 0 ? a : Math.PI - a);
  });
}

/** Thin chimneys that burn what is left over: where their flames are. */
export const STACKS = [{ x: 37, y: 58, z: 53 }, { x: -31, y: 55, z: 55 }, { x: -72, y: 60, z: 2 }, { x: -49, y: 57, z: -44 }, { x: 54, y: 52, z: -25 }, { x: 55, y: 58, z: 24 }] as const;
function stack(pen: Pen, x: number, y: number, z: number, h: number): void {
  pen.at(x, y, z, () => {
    const n = 8;
    for (let i = 0; i < n; i++) { pen.ink(i % 2 ? 'accent' : 'main', i % 2 ? 0.42 : -0.42); pen.lathe([[1.15 - i * 0.04, (h * i) / n], [1.11 - i * 0.04, (h * (i + 1)) / n]], 10, false); }
    pen.ink('main', -0.5); pen.lathe([[0.8, h - 0.4], [1.5, h], [1.5, h + 0.8], [1, h + 0.8]], 10);
    for (const k of [0.7, 2.8, 4.9]) pen.bar([Math.sin(k) * 9, 0, Math.cos(k) * 9], [0, h * 0.8, 0], 0.16);
  });
}

/** A tower crane on the rim, `h` high, with its jib along +x. */
function crane(pen: Pen, x: number, y: number, z: number, h: number, turn: number): void {
  pen.at(x, y, z, () => {
    pen.ink('main', -0.38);
    lattice(pen, [0, 0, 0], [0, h, 0], 3, 3, 10, 0.5);
    lattice(pen, [-14, h + 1.5, 0], [38, h + 1.5, 0], 2.6, 1.8, 11, 0.42);
    pen.bar([0, h + 10, 0], [30, h + 2.5, 0], 0.3); pen.bar([0, h + 10, 0], [-13, h + 2.5, 0], 0.3); pen.bar([0, h, 0], [0, h + 10, 0], 0.8);
    pen.box(5, 5, 4, -12, h - 3.6, 0, {}); pen.bar([27, h, 0], [27, h - 24, 0], 0.18);
    pen.ink('accent', 0.42); pen.box(4, 1.4, 4, 27, h - 26, 0, {}); pen.box(3, 3, 3, 3, h - 2.6, 0, {});
  }, turn);
}

/** The rest of the refinery, beyond the rim: towers, balls and chimneys as high as this one, with bridges of pipe between them. They fill the sky at the end of every ramp, and leave it free over the gate. */
function* town(pen: Pen, low: number, rnd: Rnd): Generator<void> {
  let before: V3 | null = null;
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + rnd() * 0.12, off = Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))), r = between(rnd, 104, 158), x = AREA.x + Math.sin(a) * r * 1.08, z = Math.cos(a) * r;
    if (off < 0.3) { before = null; continue; }
    const h = between(rnd, 46, 86) - (off < 0.6 ? 14 : 0), w = between(rnd, 3, 6), kind = i % 4;
    pen.at(x, low, z, () => {
      pen.ink('main', -0.34);
      if (kind === 0) { pen.lathe([[w, 0], [w, h * 0.55], [w * 0.7, h * 0.6], [w * 0.7, h * 0.92], [w * 0.2, h]], 12); pen.ink('main', -0.5); for (let k = 1; k < 9; k++) pen.lathe([[w * (k < 5 ? 1.35 : 1.05), h * 0.1 * k], [w * (k < 5 ? 1.35 : 1.05), h * 0.1 * k + 0.9]], 12); }
      else if (kind === 1) { pen.lathe([[w * 0.8, 0], [w * 0.42, h]], 10); pen.ink('accent', 0.42); for (const k of [0.72, 0.86]) pen.lathe([[w * 0.62, h * k], [w * 0.58, h * (k + 0.07)]], 10, false); }
      else if (kind === 2) { const o = w * 1.9; for (const k of [0, 1, 2, 3]) pen.bar([Math.sin(k * 1.57) * o, 0, Math.cos(k * 1.57) * o], [Math.sin(k * 1.57) * o * 0.8, h * 0.6, Math.cos(k * 1.57) * o * 0.8], 0.9); pen.ink('main', -0.2); pen.lathe(Array.from({ length: 7 }, (_, k): V2 => [Math.max(0.05, Math.sin((k / 6) * Math.PI) * o), h * 0.62 - Math.cos((k / 6) * Math.PI) * o]), 14, false); pen.ink('main', -0.5); pen.lathe([[o * 1.04, h * 0.62 - 0.4], [o * 1.04, h * 0.62 + 0.4]], 14, false); }
      else { lattice(pen, [0, 0, 0], [0, h, 0], w * 2, w * 1.3, 7, 0.8); pen.lathe([[w * 0.6, 0], [w * 0.6, h * 1.08]], 10); }
    });
    const top: V3 = [x, low + h * 0.5, z];
    pen.ink('main', -0.4);
    if (before && i % 3) for (const k of [0, 2.2]) pen.tube([[before[0], before[1] + k, before[2]], [top[0], top[1] + k, top[2]]], 0.7, 5);
    before = top;
    yield;
  }
}

/** Flat, but lit from above all over, or half of them would print black: a bank of cloud `w` wide, facing +z. */
function cloud(pen: Pen, at: THREE.Matrix4, w: number, h: number, rnd: Rnd): void {
  const own = new Pen(pen.atlas), n = 5, line: V2[] = [[w / 2, 0], [-w / 2, 0]];
  for (let i = 0; i < n; i++) {
    const c = -w / 2 + (w * (i + 0.5)) / n, r = w / n / 1.7, top = h * Math.sin(((i + 0.7) / (n + 0.4)) * Math.PI) * between(rnd, 0.75, 1.1);
    for (let k = 0; k <= 6; k++) { const a = Math.PI - (k / 6) * Math.PI; line.push([c + Math.cos(a) * r, Math.max(0.05, top - r + Math.sin(a) * r)]); }
  }
  own.ink('accent', 0.5); own.shape(line);
  const { n: up } = own.buckets.get('accent');
  for (let i = 0; i < up.length; i += 3) { up[i] = up[i + 2] = 0; up[i + 1] = 1; }
  pen.stamp(own, at);
}

/** All that leans with the tower once that goes: the pit with its tanks, the rock it is sunk into, the jungle far below that, clouds and hills. */
export function* skyline(pen: Pen, rnd: Rnd, plan: ArenaPlan): Generator<void> {
  const s = sideOf(plan), b = new Brush(pen), base = foot + floor, low = foot + rim - BELOW;
  pen.ink('main', -0.34);
  pen.quad([WEST, base, SIDE], [EAST, base, SIDE], [EAST, base, -SIDE], [WEST, base, -SIDE]);
  for (const [x, zz, turn, l, gate] of [[AREA.x, -SIDE, 0, AREA.w, false], [AREA.x, SIDE, Math.PI, AREA.w, false], [WEST, 0, Math.PI / 2, SIDE * 2, false], [EAST, 0, -Math.PI / 2, SIDE * 2, true]] as const) { wall(b.at(x, base, zz, turn), l, rnd, gate); yield; }
  // Tanks at every height, some of them already going over: what still stands out of the acid says how deep that is.
  for (const [x, z, r, h, tip] of [[-52, 34, 7, 25, 0], [40, -40, 7, 29, 0.1], [-46, -49, 5, 33, 0], [14, -50, 6, 28, -0.14], [47, 27, 4, 29, 0.2], [32, -52, 4, 37, 0], [-68, -4, 5, 27, 0]] as const) {
    pen.at(x, base, s * z, () => silo(pen, r, h), rnd() * 6, tip);
    yield;
  }
  for (const v of VATS) { vat(pen, v, base, s, rnd); yield; }
  pen.ink('main', -0.4);
  for (const [a, c, y] of [[[2, 36], [24, 41], 25], [[-46, -49], [14, -50], 24]] as const) for (const k of [0, 1.3]) pen.tube([[a[0], base + y + k, s * a[1]], [c[0], base + y + k, s * c[1]]], 0.5, 7);
  // Two are as high as the tower: one beside it, and the one that the Distiller climbs
  const { x: cx, z: cz, r: cr, high: ch } = TOWER.chimney;
  for (const [x, z, w, h] of [[-4, -46, 7, 58], [cx, cz, cr * 2, ch]] as const) {
    const own = new Pen(pen.atlas);
    column(own, { w, h, d: w, rnd, atlas: pen.atlas, occupied: () => false });
    pen.stamp(own, spot(x, base, s * z));
    yield;
  }
  for (const { x, y, z } of STACKS) stack(pen, x, base, s * z, y - floor);
  yield;
  for (const [x, z, h, turn] of [[-88, 44, 62, 2.1], [6, 74, 66, 2.6], [46, 76, 54, 2.9], [40, -76, 58, -0.4], [118, -46, 56, 2.4], [130, 40, 48, -2.7], [-70, -72, 64, 0.7]] as const) { crane(pen, x, foot + rim, s * z, h, s * turn); yield; }
  // The rim, and from there down
  const out = 7, top = foot + rim - 0.05, ring = (o: number, y: number): V3[] => [[WEST - o, y, SIDE + o], [EAST + o, y, SIDE + o], [EAST + o, y, -SIDE - o], [WEST - o, y, -SIDE - o]];
  const band = (a: readonly V3[], c: readonly V3[]): void => { for (let i = 0; i < 4; i++) pen.quad(a[i], a[(i + 1) % 4], c[(i + 1) % 4], c[i]); };
  pen.ink('main', -0.2); band(ring(out, top), ring(0, top));
  pen.ink('main', -0.4); band(ring(out + 24, low), ring(out, top));
  pen.ink('main', -0.3); band(ring(420, low), ring(out + 24, low));
  for (let i = 0; i < 26; i++) { const along = rnd() * 4, o = between(rnd, 2, 7), k = (along % 1) * 2 - 1, [x, z] = along < 2 ? [AREA.x + (k * AREA.w) / 2, (along < 1 ? 1 : -1) * (SIDE + o)] : [along < 3 ? WEST - o : EAST + o, k * SIDE]; if (Math.abs(z) > 24) thicket(b.at(x, top, z), between(rnd, 3, 5), between(rnd, 2.5, 5), 3, rnd, 3, -0.15); }
  yield;
  // Trees no bigger than heads of cabbage, and a river between them
  pen.ink('accent', 0.46);
  for (const [a, o] of [[0.55, 0], [3.5, 9]]) for (let i = 0; i < 16; i++) {
    const p = (k: number): V3 => { const r = 118 + k * 18, t = a + 0.35 * Math.sin(k * 0.8 + o); return [AREA.x + Math.sin(t) * r, low + 0.4, Math.cos(t) * r]; }, [x0, y, z0] = p(i), [x1, , z1] = p(i + 1), l = Math.hypot(x1 - x0, z1 - z0), nx = (-(z1 - z0) / l) * 5, nz = ((x1 - x0) / l) * 5;
    pen.quad([x0 + nx, y, z0 + nz], [x1 + nx, y, z1 + nz], [x1 - nx, y, z1 - nz], [x0 - nx, y, z0 - nz]);
  }
  for (let i = 0; i < 300; i++) {
    const a = rnd() * Math.PI * 2, r = 100 + 200 * rnd() ** 1.3, w = between(rnd, 4, 9);
    pen.ink('main', between(rnd, -0.42, 0.02));
    pen.at(AREA.x + Math.sin(a) * r * 1.1, low - 1, Math.cos(a) * r, () => pen.lathe([[w, 0], [w * 0.86, w * 0.5], [w * 0.4, w * 0.85], [0.01, w * 0.95]], 7, false), rnd() * 6);
    if (i % 40 === 0) yield;
  }
  yield* town(pen, low, rnd);
  for (const [r, h, v] of [[225, 11, -0.24], [290, 23, -0.06], [360, 40, 0.1]]) for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rnd() * 0.1, l = (r * Math.PI * 2) / 26, line: V2[] = [[l * 0.62, -3], [-l * 0.62, -3]];
    for (let k = 0; k <= 7; k++) line.push([-l * 0.62 + (l * 1.24 * k) / 7, h * (0.35 + 0.65 * Math.sin((k / 7) * Math.PI)) * between(rnd, 0.7, 1.15)]);
    pen.ink('main', v);
    pen.at(AREA.x + Math.sin(a) * r, low, Math.cos(a) * r, () => pen.shape(line), a + Math.PI);
  }
  // Clouds, level with the top and under it
  for (let i = 0; i < 15; i++) { const a = i * 0.42 + rnd() * 0.3, r = between(rnd, 112, 200), w = between(rnd, 34, 74); cloud(pen, spot(AREA.x + Math.sin(a) * r, foot + between(rnd, 2, 24), Math.cos(a) * r, a + Math.PI), w, w * between(rnd, 0.16, 0.26), rnd); }
  yield;
}
