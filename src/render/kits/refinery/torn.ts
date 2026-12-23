import { arrows, runBand } from '../industrial';
import type { Pen } from '../pen';
import { sides } from '../shapes';
import type { Look, V2, V3 } from '../types';
import { Brush, between, cap, clump, curve, hoop, limb, onShell, section, sectionAt, shell, taper, type Rnd } from './growth';
import { corners, pipe } from './plant';

// What the refinery is made of once it has burst: only the arenas that change use these.

const UP = -Math.PI / 2;
/** A ragged edge along x, facing +z: teeth of plate up from `y`, bent `out` metres. */
function teeth(pen: Pen, x0: number, x1: number, y: number, high: number, out: number, rnd: Rnd, value = 0): void {
  for (let x = x0; x < x1 - 0.2;) {
    const l = Math.min(x1 - x, between(rnd, 0.7, 1.7)), tall = high * between(rnd, 0.35, 1), o = out * between(rnd, 0.5, 1.2), top = x + l * between(rnd, 0.2, 0.8);
    pen.one(() => {
      pen.ink('main', value + between(rnd, -0.1, 0.12));
      pen.fan([[x, y, 0], [x + l, y, 0], [top, y + tall, o]]);
      pen.ink('main', -0.42);
      pen.fan([[x + l, y, -0.03], [x, y, -0.03], [top, y + tall, o - 0.02]]);
    });
    x += l;
  }
}

/** A slab of a tank's shell that has come down: a road from one end to the other, torn at both. */
export const shellPlate = (road: boolean): Look => (pen, { w, h, d, rnd }) => {
  const n = Math.max(1, Math.round(d / 2)), cell = pen.atlas.cell('grate'), lane = w * 0.62;
  // Dark lane down the middle, so that the arrows stand out in the sun and in the shade.
  pen.ink('main', -0.02);
  pen.one(() => { for (let i = 0; i < n; i++) { const z = d / 2 - (d * i) / n, e = d / n; for (const s of [-1, 1]) pen.quad([s < 0 ? -w / 2 : lane / 2, h, z], [s < 0 ? -lane / 2 : w / 2, h, z], [s < 0 ? -lane / 2 : w / 2, h, z - e], [s < 0 ? -w / 2 : lane / 2, h, z - e], cell); } });
  pen.ink('main', -0.3);
  pen.quad([-lane / 2, h, d / 2], [lane / 2, h, d / 2], [lane / 2, h, -d / 2], [-lane / 2, h, -d / 2]);
  if (road) arrows(pen, lane, d, h);
  else {
    pen.ink('accent', 0.36);
    for (const s of [-1, 1]) for (let x = -lane / 2 + 0.5; x < lane / 2; x += 1.2) pen.at(x, h + 0.02, s * (d / 2 - 0.9), () => pen.shape([[-0.35, -0.5], [0.05, -0.5], [0.35, 0.5], [-0.05, 0.5]]), 0, UP);
  }
  // The shell's own paint on its edges, and a pale lip that is missing here and there.
  sides(pen, w, d, (l) => { const m = Math.max(1, Math.round(l / 3.4)); for (let i = 0; i < m; i++) pen.quad([-l / 2 + (l * i) / m, 0, 0], [-l / 2 + (l * (i + 1)) / m, 0, 0], [-l / 2 + (l * (i + 1)) / m, h, 0], [-l / 2 + (l * i) / m, h, 0], pen.atlas.cell(`tank${Math.floor(rnd() * 4)}`)); });
  // Its inside, still wet: that is what you see of it while it is in the air.
  pen.one(() => { const m = Math.max(1, Math.round(d / 4)); for (let i = 0; i < m; i++) for (const s of [0, 1]) { const x = -w / 2 + (s * w) / 2, z = -d / 2 + (d * i) / m; pen.quad([x, 0, z], [x + w / 2, 0, z], [x + w / 2, 0, z + d / m], [x, 0, z + d / m], pen.atlas.cell(`tank${Math.floor(rnd() * 4)}`)); } });
  pen.ink('lamp');
  for (let x = -w / 2 + 0.5; x < w / 2 - 0.3; x += between(rnd, 0.9, 1.9)) { const l = d * between(rnd, 0.2, 0.6), r = between(rnd, 0.07, 0.18), z = d / 2; pen.fan([[x - r, -0.02, z - 0.3], [x - r * 0.6, -0.02, z - l], [x, -0.02, z - l - 0.7], [x + r * 0.6, -0.02, z - l], [x + r, -0.02, z - 0.3]]); }
  for (const s of [-1, 1]) for (let z = -d / 2; z < d / 2 - 0.4;) {
    const l = Math.min(d / 2 - z, between(rnd, 1.6, 4.5));
    pen.ink('accent', between(rnd, 0.2, 0.36));
    pen.box(0.26, h * 0.42, l - 0.12, s * (w / 2 - 0.02), h * 0.62, z + l / 2, { bevel: 0.04 });
    z += l + (rnd() < 0.3 ? 0.7 : 0);
  }
  // Ribs that held it round, still bent, under it
  pen.ink('main', -0.34);
  for (let z = -d / 2 + 1.4; z < d / 2 - 1; z += 3.1) pen.one(() => { for (let i = 0; i < 5; i++) { const x = (k: number): number => (k / 5 - 0.5) * w * 0.98, y = (k: number): number => -0.62 * Math.sin((k / 5) * Math.PI); pen.bar([x(i), y(i), z], [x(i + 1), y(i + 1), z], 0.26); } });
  for (const turn of [0, Math.PI]) pen.at(0, 0, 0, () => pen.at(0, h * 0.5, d / 2 - 0.02, () => teeth(pen, -w / 2, w / 2, 0, 1.1, 0.12, rnd, 0.04), 0, Math.PI / 2 - 0.12), turn);
};

/** The foot of a burst tank: a round deck to fight on, with what is left of the shell standing up at its corners. */
export const stump: Look = (pen, { w, h, d, rnd }) => {
  const brush = new Brush(pen), a = w / 2, b = d / 2, s = section(a - 0.08, b - 0.08, 24);
  for (let i = 0; i < 2; i++) shell(brush, s, [[0, (h * i) / 2], [0, (h * (i + 1)) / 2]], { cell: () => `tank${Math.floor(rnd() * 4)}`, tu: 6, value: 0.02 });
  hoop(brush, s, 0, 0.5, 0.14, -0.36);
  hoop(brush, s, h * 0.5 - 0.12, 0.26, 0.12, -0.24);
  hoop(brush, s, h - 0.42, 0.42, 0.12, 0.2, 'accent');
  corners(brush, a, b, h, 4, rnd, 0.3);
  pen.ink('main', -0.26);
  cap(brush, s, h - 0.004);
  // The deck: plates in a ring round a grid, and a pale ring that says "land here".
  const ring = (r0: number, r1: number, y: number, seg: number, gap = 0): void => {
    for (let i = 0; i < seg; i++) { const p = ((i + gap) / seg) * Math.PI * 2, q = ((i + 1 - gap) / seg) * Math.PI * 2, at = (r: number, t: number): V3 => [Math.sin(t) * r, y, Math.cos(t) * r]; pen.quad(at(r0, p), at(r1, p), at(r1, q), at(r0, q)); }
  };
  pen.ink('main', -0.02);
  for (let i = 0; i < 12; i++) { const p = ((i + 0.03) / 12) * Math.PI * 2, q = ((i + 0.97) / 12) * Math.PI * 2, r1 = a * 0.9, at = (r: number, t: number): V3 => [Math.sin(t) * r, h + 0.012, Math.cos(t) * r]; pen.quad(at(4.4, p), at(r1, p), at(r1, q), at(4.4, q)); }
  pen.ink('accent', 0.36);
  pen.one(() => ring(3.7, 4.15, h + 0.02, 24));
  ring(2.4, 2.75, h + 0.02, 8, 0.2);
  pen.ink('main', -0.4);
  pen.cyl(0.9, 0.03, 0, h, 0, 14);
  // Torn shell, curling outwards at the corners. Everywhere else something leads off it.
  for (let c = 0; c < 4; c++) for (let i = -2; i <= 2; i++) {
    const t = (c + 0.5) * (Math.PI / 2) + i * 0.15, p = sectionAt(a - 0.1, b - 0.1, t - 0.075), q = sectionAt(a - 0.1, b - 0.1, t + 0.075), tall = between(rnd, 1.2, 2.9) * (1 - Math.abs(i) * 0.2), out = between(rnd, 0.3, 1.1), k = between(rnd, 0.25, 0.75);
    const low: [V3, V3] = [[p.x, h - 0.1, p.z], [q.x, h - 0.1, q.z]], mid: [V3, V3] = [[p.x + p.lx * out * 0.3, h + tall * 0.55, p.z + p.lz * out * 0.3], [q.x + q.lx * out * 0.3, h + tall * 0.55, q.z + q.lz * out * 0.3]];
    const tip: V3 = [p.x + (q.x - p.x) * k + p.lx * out, h + tall, p.z + (q.z - p.z) * k + p.lz * out];
    pen.one(() => { pen.ink('main', between(rnd, -0.02, 0.16)); pen.quad(low[0], low[1], mid[1], mid[0]); pen.fan([mid[0], mid[1], tip]); });
    pen.one(() => { pen.ink('main', -0.42); pen.quad(low[1], low[0], mid[0], mid[1]); pen.fan([mid[1], mid[0], tip]); });
  }
  for (let i = 0; i < 5; i++) clump(brush, onShell(a, b, h - 0.5), between(rnd, -a - b, a + b) * 1.5, between(rnd, 0.6, 2.2), 1.3, 0.8, rnd, 1.6);
};

/** The wall that still stands behind it, over whatever is drawn first: jagged along the top and at both ends. Runs along z. */
export const tornTop = (look: Look): Look => (pen, box) => {
  look(pen, { ...box, occupied: (_, y) => y > box.h });
  const { w, h, d, rnd } = box;
  for (const s of [1, -1]) pen.at(0, 0, 0, () => teeth(pen, -d / 2, d / 2, h - 0.1, 1.7, 0.35, rnd, 0.06), (s * Math.PI) / 2);
  pen.ink('main', -0.34);
  for (const z of [-0.42, 0, 0.42]) pen.at(0, 0, z * d, () => { pen.box(w * 0.5, h, 0.3, w * 0.55, 0, 0, { skip: 'y' }); });
};

/** Glowing cracks over a tank that is about to go, `step` 1..3. Drawn a hand's breadth off its four faces; `w` wide and `h` high. */
export function seams(pen: Pen, w: number, h: number, step: number, rnd: Rnd): void {
  for (let face = 0; face < 4; face++) pen.at(0, 0, 0, () => pen.at(0, 0, w / 2 + 0.16, () => {
    for (let i = 0; i < 2; i++) {
      const x0 = (i - 0.5) * w * 0.5 + between(rnd, -1, 1), y0 = h * between(rnd, 0.42, 0.6);
      for (let k = 0; k < 5; k++) {
        const way = (k / 5) * Math.PI * 2 + between(rnd, -0.3, 0.3), long = (1.3 + step * 1.35) * between(rnd, 0.6, 1.1);
        let x = x0, y = y0, a = way, r = 0.05 + step * 0.075;
        const l: V2[] = [], q: V2[] = [];
        for (let gone = 0; gone < long && Math.abs(x) < w * 0.4 && y > 0.6 && y < h - 0.6;) {
          const nx = -Math.sin(a), ny = Math.cos(a), v = r * (1 - gone / long);
          l.push([x + nx * v, y + ny * v]); q.unshift([x - nx * v, y - ny * v]);
          const go = between(rnd, 0.5, 1.1);
          gone += go; a = way + between(rnd, -0.7, 0.7); x += Math.cos(a) * go; y += Math.sin(a) * go;
        }
        if (l.length < 2) continue;
        // A black lip round the light, so that it reads on a sunlit wall.
        const line = [...l, [x, y] as V2, ...q];
        pen.ink('main', -0.5);
        pen.at(0, 0, -0.03, () => { for (let j = 0; j + 1 < l.length; j++) pen.bar([(l[j][0] + q[q.length - 1 - j][0]) / 2, (l[j][1] + q[q.length - 1 - j][1]) / 2, 0], [(l[j + 1][0] + q[q.length - 2 - j][0]) / 2, (l[j + 1][1] + q[q.length - 2 - j][1]) / 2, 0], r * 2.6, 0.03); });
        pen.ink('lamp');
        pen.shape(line, 0.03);
      }
    }
  }), (face * Math.PI) / 2);
}

/** Acid running over an edge and down a wall facing +z: `w` wide, from `y` down to the ground, widening. */
export function pour(pen: Pen, w: number, y: number, rnd: Rnd): void {
  const n = 9, edge = (s: number, grow: number): V2[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [s * (w / 2) * (0.8 + 0.45 * t + 0.12 * Math.sin(i * 1.9 + s)) + s * grow, y * (1 - t)]; });
  const sheet = (grow: number, z: number): void => pen.shape([...edge(-1, grow), ...edge(1, grow).reverse()], z);
  pen.ink('main', -0.5); sheet(0.16, 0.2);
  pen.ink('lamp'); sheet(0, 0.24);
  // Hardly over the edge: light on a floor means that it burns.
  pen.quad([-w * 0.4, y + 0.03, 0.24], [w * 0.4, y + 0.03, 0.24], [w * 0.36, y + 0.03, -0.4], [-w * 0.36, y + 0.03, -0.4]);
  // Lines down it, as in the pools
  pen.ink('main', -0.5);
  for (let x = -w * 0.36; x < w * 0.38; x += between(rnd, 0.35, 0.8)) { const top = y * between(rnd, 0.6, 0.98), long = y * between(rnd, 0.2, 0.55); pen.fan([[x, top - long, 0.27], [x + 0.09, top - long * 0.4, 0.27], [x, top, 0.27], [x - 0.05, top - long * 0.4, 0.27]]); }
}

/** The lid of a tank, blown off whole. Lies flat about its own middle. */
export function lid(pen: Pen, r: number): void {
  pen.ink('main', 0.02); pen.lathe([[r, -0.25], [r, 0.25]], 22);
  pen.ink('accent', 0.2); pen.lathe([[r + 0.1, -0.3], [r + 0.1, 0.05]], 22, false);
  pen.ink('main', -0.3);
  for (const y of [0.26, -0.3]) for (let i = 0; i < 6; i++) pen.at(0, y, 0, () => pen.box(0.3, 0.05, r - 1, 0, 0, r / 2, {}), (i / 6) * Math.PI * 2);
  for (const y of [0.25, -0.42]) pen.cyl(1.1, 0.17, 0, y, 0, 12);
}

/** What acid leaves on a wall facing +z when it runs out: a pale crust where it stood, `y` high, and runs of it below that still glow. */
export function tideline(pen: Pen, l: number, y: number, longest: number, rnd: Rnd): void {
  const runs: [number, number, number][] = [];
  for (let x = -l / 2 + between(rnd, 0.2, 0.9); x < l / 2 - 0.25; x += between(rnd, 0.35, 2.3)) runs.push([x, between(rnd, 0.05, 0.17), longest * (0.12 + 0.88 * Math.pow(rnd(), 2.2))]);
  const sheet = (grow: number, z: number): void => {
    pen.box(l, 0.3 + grow, 0.02, 0, y - 0.55 - grow, z - 0.02, { skip: 'zxX' });
    for (const [x, r, long] of runs) {
      const a = r + grow * 0.6, low = y - 0.5 - long;
      // Wide where it leaves the edge, thin on the way, and a drop at the end.
      pen.shape([[x + a * 2.4, y - 0.5], [x - a * 2.4, y - 0.5], [x - a * 0.9, y - 0.72], [x - a * 0.6, low + a * 3], [x - a * 1.2, low + a], [x - a * 0.5, low - a * 0.4], [x + a * 0.5, low - a * 0.4], [x + a * 1.2, low + a], [x + a * 0.6, low + a * 3], [x + a * 0.9, y - 0.72]], z);
    }
  };
  pen.ink('main', -0.5); pen.one(() => sheet(0.12, 0.05));
  pen.ink('lamp'); pen.one(() => sheet(0, 0.075));
  pen.ink('accent', 0.34); pen.box(l, 0.26, 0.1, 0, y - 0.28, 0.06, { skip: 'z' });
}

/** The mark of a wall-run on a wall that was there already, facing +z: `l` long, from `low` to `high`. */
export function runMark(pen: Pen, l: number, low: number, high: number, rnd: Rnd): void {
  pen.at(0, 0, 0.06, () => {
    runBand(pen, l, { low, high }, rnd, 'accent');
    pen.ink('main', -0.34);
    for (const s of [-1, 1]) pen.box(0.3, high - low + 0.3, 0.18, s * (l / 2 + 0.05), low - 0.15, 0.06, { skip: 'z' });
  });
}

/** A main that has been thrown about and is a road now: pale hoops, arrows along its crown and a line of light on both sides of it. Lies along z, its high end at +z. */
export const roadPipe: Look = (pen, box) => {
  const { w, h, d } = box, lying = new Brush(pen).at(0, 0, 0, -Math.PI / 2).along(-d / 2, h / 2, 0), n = Math.max(2, Math.round(d / 5.5)), sect = section(w / 2, h / 2, 24, 5);
  pipe(pen, box);
  for (let i = 0; i <= n; i++) hoop(lying, sect, 0.7 + ((d - 1.9) * i) / n, 0.5, 0.12, 0.34, 'accent');
  // The thread of light every wall-run has, along both shoulders: that is what you see of it from below and in the shade.
  for (const s of [-1, 1]) {
    pen.ink('main', -0.5); pen.box(0.34, 0.12, d - 1.2, s * w * 0.35, h * 0.95, 0, { skip: 'y' });
    pen.ink('lamp'); pen.box(0.17, 0.12, d - 1.4, s * w * 0.35, h * 0.95 + 0.08, 0, { skip: 'yzZ' });
  }
  arrows(pen, w, d, h + 0.05, true);
};

/** Where steam throws you up: a ring of arrows on the plates round the hole, all of them pointing at it. */
export function launchPad(pen: Pen, r: number): void {
  const n = 8;
  pen.ink('main', -0.4);
  pen.one(() => { for (let i = 0; i < 24; i++) { const p = (i / 24) * Math.PI * 2, q = ((i + 1) / 24) * Math.PI * 2, at = (k: number, t: number): V3 => [Math.sin(t) * k, 0.03, Math.cos(t) * k]; pen.quad(at(r * 0.6, p), at(r * 1.06, p), at(r * 1.06, q), at(r * 0.6, q)); } });
  pen.ink('lamp');
  for (let i = 0; i < n; i++) pen.at(0, 0.05, 0, () => pen.at(0, 0, r * 0.86, () => pen.shape([[-r * 0.2, -r * 0.13], [0, 0], [r * 0.2, -r * 0.13], [r * 0.2, r * 0.03], [0, r * 0.17], [-r * 0.2, r * 0.03]]), 0, UP), (i / n) * Math.PI * 2);
}

/** Four arrows round a column of steam that point up. */
export function riser(pen: Pen): void {
  const arrow = (g: number): V2[] => [[-0.62 - g, -0.45 - g], [0, 0.2 - g], [0.62 + g, -0.45 - g], [0.62 + g, 0.05 + g * 0.6], [0, 0.72 + g * 1.4], [-0.62 - g, 0.05 + g * 0.6]];
  for (let i = 0; i < 4; i++) for (const back of [0, Math.PI]) pen.at(0, 0, 0, () => pen.at(0, 0, 1.25, () => { pen.ink('main', -0.5); pen.shape(arrow(0.14)); pen.ink('lamp'); pen.shape(arrow(0), 0.03); }, back), (i / 4) * Math.PI * 2);
}

/** Two lines of light on a ceiling and arrows between them that run along z to -z. `w` wide, `d` long, seen from below. */
export function ceiling(pen: Pen, w: number, d: number): void {
  pen.at(0, 0, 0, () => {
    pen.ink('lamp');
    for (const s of [-1, 1]) pen.quad([(s * w) / 2 - 0.14, 0, d / 2], [(s * w) / 2 + 0.14, 0, d / 2], [(s * w) / 2 + 0.14, 0, -d / 2], [(s * w) / 2 - 0.14, 0, -d / 2]);
    arrows(pen, w * 0.7, d, 0, true, 5);
  }, 0, Math.PI);
}

/** What a dead giant was torn out with: roots pressed flat into a plate of pale wood, wide enough to find at a run. Slopes up to -z. */
export const rootPlate: Look = (pen, { w, h, d, rnd }) => {
  const brush = new Brush(pen), n = 9, edge: V2[] = [];
  pen.ink('main', -0.24);
  pen.box(w, h, d, 0, 0, 0, { skip: 'yY' });
  for (let i = 0; i <= n; i++) edge.push([(i / n - 0.5) * w, -d / 2 - between(rnd, 0, 0.5)]);
  for (let i = n; i >= 0; i--) edge.push([(i / n - 0.5) * w, d / 2]);
  pen.at(0, h, 0, () => {
    pen.ink('main', -0.4); pen.shape(edge.map(([x, y]): V2 => [x, -y]).map(([x, y]): V2 => [-x, y]));
    // Pale where the bark has come off, in long tongues
    pen.ink('accent', 0.4);
    for (let i = 0; i < 7; i++) { const x = ((i + 0.5) / 7 - 0.5) * (w - 0.6), a = (w - 0.6) / 14 - 0.1, l = d * between(rnd, 0.8, 0.98); pen.shape([[x - a, -d / 2 + 0.1], [x + a, -d / 2 + 0.1], [x + a * 0.8, -d / 2 + l * 0.7], [x + between(rnd, -0.3, 0.3), -d / 2 + l], [x - a * 0.8, -d / 2 + l * 0.7]], 0.02); }
  }, 0, UP);
  for (const s of [-1, 1]) pen.at(s * w * 0.31, 0, 0, () => arrows(pen, 3.6, d, h + 0.03, false, 3.2));
  // Ends of roots that stick out all along the foot and both sides
  for (let i = 0; i < 12; i++) {
    const t = i / 11, x = (t - 0.5) * w * 1.02, side = Math.abs(t - 0.5) * 2, z = d / 2 - side * side * d * 0.5, r = between(rnd, 0.2, 0.42), out = between(rnd, 0.8, 2.2);
    limb(brush, curve([[x * 0.8, h * 0.3, z - 1.2], [x, h * 0.4, z], [x * (1 + 0.1 * side), 0.1, z + out * (1 - side * 0.6)]], 5), taper(r, r * 0.4), { seg: 5, value: -0.2 });
  }
};

/**
 * A dead giant. Drawn lying along z with its foot at -z: burnt black all round, stripped to pale wood along the top, which is the way up.
 * Its roots and branches stick out to the sides and below, where nobody walks.
 */
export const deadTree: Look = (pen, { w, h, d, rnd }) => {
  const brush = new Brush(pen), lying = brush.at(0, 0, 0, -Math.PI / 2).along(-d / 2, h / 2, 0), n = Math.round(d / 1.5), sect = section(w / 2, h / 2, 22, 3), phase = rnd() * 6, scale = Math.min(1, w / 5);
  lying.skin(Array.from({ length: n + 1 }, (_, j) => sect.map(({ x, z, lx, lz }) => {
    const t = Math.atan2(lx, lz), wave = -0.12 + 0.13 * Math.sin(5 * t + j * 0.4 + phase), flare = Math.pow(1 - j / n, 7) * 0.9 * Math.abs(lx);
    return { p: [x + lx * (wave + flare), (j / n) * d, z + lz * wave] as V3, n: [lx + 0.4 * Math.sin(5 * t + j * 0.4 + phase + 1.5), 0, lz] as V3 };
  })), { cell: () => 'bark', tu: 4, tv: 3, value: -0.24 });
  for (const e of [-1, 1]) pen.at(0, h / 2, (e * d) / 2, () => {
    pen.ink('main', 0.14);
    pen.at(0, 0, 0.01, () => pen.fan(section(w / 2 - 0.05, h / 2 - 0.05, 22, 3).slice(0, -1).map((q): V3 => [q.x, q.z, 0]).reverse()));
  }, e > 0 ? 0 : Math.PI);
  // Bare wood, with a ragged edge, its grain and the arrows
  const strip: V2[] = [], back: V2[] = [], m = Math.round(d / 1.1), half = w * 0.27;
  for (let i = 0; i <= m; i++) { const y = -d / 2 + (d * i) / m; strip.push([half * between(rnd, 0.72, 1.12), y]); back.unshift([-half * between(rnd, 0.72, 1.12), y]); }
  pen.at(0, h + 0.03, 0, () => {
    pen.ink('main', -0.5); pen.shape([...strip.map(([x, y]): V2 => [x + 0.14, y]), ...back.map(([x, y]): V2 => [x - 0.14, y])]);
    pen.ink('accent', 0.4); pen.shape([...strip, ...back], 0.02);
    pen.ink('main', -0.3);
    for (let i = 0; i < d * 0.7; i++) { const x = between(rnd, -0.8, 0.8) * half * 0.8, y = between(rnd, -0.48, 0.44) * d, l = between(rnd, 0.6, 2.2); pen.fan([[x - 0.035, y, 0.03], [x + 0.035, y, 0.03], [x + between(rnd, -0.1, 0.1), y + l, 0.03]]); }
    pen.ink('main', -0.5);
    const s = half * 0.62, k = Math.floor(d / 5);
    for (let i = 0; i < k; i++) { const y = ((i + 0.5) / k - 0.5) * d; pen.shape([[s, y], [0, y + s * 0.8], [-s, y], [-s, y + s * 0.55], [0, y + s * 1.35], [s, y + s * 0.55]], 0.045); }
  }, Math.PI, UP);
  // A line of light along both edges of it, for whoever comes from the side or in the dark
  for (const s of [-1, 1]) { pen.ink('main', -0.5); pen.box(0.3, 0.1, d - 1.6, s * half * 1.42, h - 0.1, 0, { skip: 'y' }); pen.ink('lamp'); pen.box(0.15, 0.12, d - 1.8, s * half * 1.42, h - 0.06, 0, { skip: 'yzZ' }); }
  // The roots it was torn out with, fanned out to both sides and under it
  for (let i = 0; i < 11; i++) {
    const a = -0.35 - (i / 10) * (Math.PI - 0.7), c = Math.cos(a), s = Math.sin(a), l = between(rnd, 2.2, 4.6) * scale, r = between(rnd, 0.24, 0.46) * scale, z = -d / 2;
    limb(brush, curve([[c * w * 0.2, h * 0.45 + s * 0.4, z + 1.6], [c * w * 0.46, h * 0.4 + s * 0.9, z + 0.2], [c * (w * 0.4 + l * 0.6), h * 0.35 + s * l * 0.4, z - 0.7], [c * (w * 0.4 + l), h * 0.4 + s * l * 0.5, z - between(rnd, 0.2, 1.6)]], 7), taper(r, 0.06), { seg: 5, value: -0.2 });
  }
  // Bare branches
  const branch = (from: V3, way: V3, l: number, r: number, forks: number): void => {
    const at = (t: number, up: number): V3 => [from[0] + way[0] * l * t, from[1] + way[1] * l * t + up, from[2] + way[2] * l * t], pts = curve([from, at(0.35, -l * 0.05), at(0.7, l * 0.05), at(1, l * 0.02)], 6);
    limb(brush, pts, taper(r, r * 0.2), { seg: 5, value: -0.24 });
    for (let i = 0; i < forks; i++) { const t = pts[2 + (i % 3) + 1], turn = (i % 2 ? 1 : -1) * between(rnd, 0.4, 0.8); branch(t, [way[0], way[1] + turn * 0.5, way[2] + turn], l * between(rnd, 0.4, 0.6), r * 0.5, forks - 2); }
  };
  for (let i = 0; i < 9; i++) { const s = i % 2 ? 1 : -1, z = d * (0.06 + 0.05 * i); branch([s * w * 0.4, h * 0.45, z], [s * 0.86, between(rnd, -0.45, 0.2), between(rnd, 0.35, 0.7)], between(rnd, 3.4, 6.5) * (1.15 - i * 0.06) * scale, (0.42 - i * 0.02) * scale, 3); }
};
