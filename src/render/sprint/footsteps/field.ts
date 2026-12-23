// The battlefield: open desert to the horizon, cut by trenches and ravines, and littered with what earlier wars left there.
// Nothing tall stands on the side the Colossus walks on: only small things, so that it can be seen how big it is.
import { FIELD, STAMPED } from '../../../game/content/sprints/graveyard.footsteps';
import { grey } from '../../kits/atlas';
import { bigDune, buttes, fallen, greatSkull, greatSword, reaching, ribcage, siegeGun } from '../../kits/graveyard/giants';
import { lane } from '../../kits/graveyard/changed';
import { cliff, paintGround } from '../../kits/graveyard/sand';
import { between, plated, type Rnd } from '../../kits/graveyard/steel';
import type { Pen } from '../../kits/pen';
import type { ArenaPlan, BackdropContext, V2 } from '../../kits/types';
import { hand } from './arms';

/** How far out the ravines and the trenches are cut, and how deep a ravine looks. */
const OUT = 60, TRENCH = 44, DEEP = 30, WORLD = 400;
const { half, ravines, trenches, deep, out, start } = FIELD, { edge, ends, wide, gate } = STAMPED;
/** Boxes that are only there to stop somebody, or that lie deep in sand: the wind leaves no hollow round them. */
const UNSEEN: ReadonlySet<string> = new Set(['edge', 'footing', 'side', 'cliff', 'crest', 'bank', 'turret', 'hull', 'girder', 'grip', 'wallrun', 'spine']);

/** +1, or -1 mirrored: the hull is always on the side away from the Colossus. */
export const sideOf = ({ looks, solids }: Pick<ArenaPlan, 'looks' | 'solids'>): number => Math.sign(solids[looks.indexOf('hull')].c.z);

/** The desert of the arenas, with shell holes in it and the tracks of all that drove this way before. */
export function paintField(g: CanvasRenderingContext2D, plan: ArenaPlan, rnd: Rnd): void {
  const kept = plan.looks.flatMap((look, i) => (UNSEEN.has(look) ? [] : [i]));
  paintGround(g, { ...plan, solids: kept.map((i) => plan.solids[i]), looks: kept.map((i) => plan.looks[i]) }, rnd);
  g.fillStyle = grey(-0.3);
  for (const z of [-3.4, -1.9, 1.9, 3.4]) for (let x = -160; x < ravines[0][0]; x += 0.9) if (rnd() < 0.86) g.fillRect(x, z + Math.sin(x * 0.06) * 1.5, 0.5, 0.85);
  for (let i = 0; i < 70; i++) {
    const x = between(rnd, -175, 110), z = between(rnd, -56, 56), r = between(rnd, 1.2, 4.2), n = 18;
    for (const [k, v] of [[1.25, -0.24], [0.8, -0.46], [0.42, -0.36]] as const) {
      g.fillStyle = grey(v); g.beginPath();
      for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI * 2, q = r * k * (j % 2 ? 1 : k > 1 ? 0.55 : 0.84); g.lineTo(x + Math.cos(a) * q, z + Math.sin(a) * q); }
      g.fill();
    }
  }
}

/** Sand between two x and two z, everywhere but over what is cut into it. */
function plane(pen: Pen, x0: number, x1: number, z0: number, z1: number, y = 0): void {
  pen.ink('ground');
  for (const k of [1, -1]) pen.as(1, () => pen.quad([x0, y, k > 0 ? z1 : -z0], [x1, y, k > 0 ? z1 : -z0], [x1, y, k > 0 ? z0 : -z1], [x0, y, k > 0 ? z0 : -z1]));
}

/** Planks and posts, and a row of sandbags along the lip but for where the lane goes over it. Faces +z, its top at y 0. */
function revetment(pen: Pen, l: number, rnd: Rnd): void {
  pen.ink('main', -0.42); pen.quad([-l / 2, -deep, 0], [l / 2, -deep, 0], [l / 2, 0, 0], [-l / 2, 0, 0]);
  for (let y = -deep; y < -0.3; y += 0.6) for (let x = -l / 2; x < l / 2 - 0.5;) { const w = Math.min(l / 2 - x, between(rnd, 3, 6)); pen.ink('main', between(rnd, -0.3, -0.08)); pen.box(w - 0.1, 0.5, 0.08, x + w / 2, y + 0.04, 0.04, { skip: 'zy' }); x += w; }
  for (let x = -l / 2 + 1; x < l / 2; x += 3) { pen.ink('main', -0.14); pen.box(0.26, deep + 0.4, 0.24, x, -deep, 0.18, { skip: 'zy' }); }
  for (let x = -l / 2 + 0.6; x < l / 2 - 0.5; x += 1.15) { if (Math.abs(x) < 4.6 || rnd() < 0.06) continue; pen.ink('main', between(rnd, 0.12, 0.3)); pen.at(x, 0, -0.4, () => pen.box(1.08, 0.34, 0.62, 0, 0, 0, { bevel: 0.12, skip: 'y' }), between(rnd, -0.08, 0.08)); }
}

/** The lit lane up to the edge of a trench, and on the way out of it: whoever does not jump runs up there. */
function crossing(pen: Pen, a: number, b: number): void {
  const up = (long: number): void => pen.at(0, 0, 0, () => lane(pen, 7, long), -Math.PI / 2);
  pen.at(a - 5, 0.05, 0, () => up(9.4));
  pen.at(b - out / 2, -deep / 2 + 0.05, 0, () => up(Math.hypot(out, deep)), 0, 0, Math.atan2(deep, out));
  pen.ink('ground');
  for (const k of [1, -1]) pen.at(b, 0, k * half, () => pen.shape([[0, 0], [-k * out, -deep], [0, -deep]].map(([x, y]) => [k * x, y] as V2)), k > 0 ? 0 : Math.PI);
}

/** Both walls of a ravine and its two ends, down into the dark. */
function ravine(pen: Pen, [x0, x1]: readonly [number, number], rnd: Rnd): void {
  const o = { size: 5.5 }, mid = (x0 + x1) / 2;
  pen.at(x0, -DEEP, 0, () => cliff(pen, OUT * 2, DEEP, rnd, o), Math.PI / 2);
  pen.at(x1, -DEEP, 0, () => cliff(pen, OUT * 2, DEEP, rnd, o), -Math.PI / 2);
  for (const k of [1, -1]) pen.at(mid, -DEEP, k * OUT, () => cliff(pen, x1 - x0, DEEP, rnd, o), k > 0 ? Math.PI : 0);
  pen.ink('main', -0.5); pen.quad([x0, -DEEP, OUT], [x1, -DEEP, OUT], [x1, -DEEP, -OUT], [x0, -DEEP, -OUT]);
}

/** One slab of the old road, `w` along x and `d` across, its top at y 0. Concrete, with a joint all round and a crack or two. */
export function concrete(pen: Pen, w: number, h: number, d: number, rnd: Rnd): void {
  pen.ink('main', -0.3); pen.box(w, h, d, 0, 0, 0, { skip: 'Y' });
  pen.ink('main', 0.12); pen.quad([-w / 2 + 0.07, h, d / 2 - 0.07], [w / 2 - 0.07, h, d / 2 - 0.07], [w / 2 - 0.07, h, -d / 2 + 0.07], [-w / 2 + 0.07, h, -d / 2 + 0.07]);
  pen.ink('main', -0.5); pen.quad([-w / 2, h - 0.02, d / 2], [w / 2, h - 0.02, d / 2], [w / 2, h - 0.02, -d / 2], [-w / 2, h - 0.02, -d / 2]);
  pen.at(0, h + 0.012, 0, () => {
    let x = between(rnd, -0.4, 0.4) * w, z = -d / 2;
    while (z < d / 2) { const nx = Math.max(-w / 2 + 0.3, Math.min(w / 2 - 0.3, x + between(rnd, -0.9, 0.9))), nz = Math.min(d / 2, z + between(rnd, 0.8, 1.7)); pen.shape([[x - 0.05, -z], [x + 0.05, -z], [nx + 0.03, -nz], [nx - 0.03, -nz]]); x = nx; z = nz; }
  }, 0, -Math.PI / 2);
}

/** Small things that men put up, in a line beside the way: masts with wires, a truck, tents, traps for titans. */
function camp(pen: Pen, s: number, rnd: Rnd): void {
  const masts = [-178, -156, -118, -96, -38, 32, 64, 84, 104].map((x, i): V2 => [x, s * (26 + (i % 3) * 5)]);
  masts.forEach(([x, z], i) => {
    pen.ink('main', -0.34);
    pen.at(x, 0, z, () => { pen.box(0.3, 9, 0.3, 0, 0, 0, { skip: 'y' }); pen.box(0.2, 0.2, 3, 0, 8, 0); pen.box(0.2, 0.2, 2.2, 0, 7, 0); }, 0, 0, between(rnd, -0.12, 0.12));
    const next = masts[i + 1];
    if (next && next[0] - x < 40) for (const k of [-1.3, 1.3]) { const n = 6; for (let j = 0; j < n; j++) { const p = (t: number): [number, number, number] => [x + (next[0] - x) * t, 8 - 2.2 * Math.sin(Math.PI * t), z + (next[1] - z) * t + k]; pen.bar(p(j / n), p((j + 1) / n), 0.07); } }
  });
  for (const [x, z] of [[-168, 23], [-161, 26], [-112, 24], [-34, 23], [70, 24], [92, 22]]) pen.at(x, 0, s * z, () => { pen.ink('main', between(rnd, 0.1, 0.3)); pen.slab([[-2, 0], [2, 0], [0, 2.3]], -2.6, 2.6, true); pen.ink('main', -0.5); pen.shape([[-0.7, 0], [0.7, 0], [0, 1.7]], 2.62); }, between(rnd, -0.6, 0.6));
  for (const [x, z, turn] of [[-140, 24, 0.4], [-104, 21, 2.8], [78, 21, 0.2], [106, 24, 3]]) pen.at(x, 0, s * z, () => {
    plated(pen, 4.4, 1.7, 2.3, -0.9, 0.7, 0, rnd, { bevel: 0.14 }); plated(pen, 1.7, 2.1, 2.2, 2.3, 0.6, 0, rnd, { bevel: 0.3 });
    pen.ink('main', -0.5); for (const a of [-2.2, 0, 2.2]) for (const k of [1, -1]) pen.at(a, 0.55, k * 1.2, () => pen.lathe([[0.55, -0.15], [0.55, 0.15]], 10), 0, Math.PI / 2);
  }, turn);
  // Three beams crossed, as high as a man: whole rows of them, near the way and far from it.
  for (let i = 0; i < 34; i++) {
    const x = between(rnd, -170, 108), z = (i % 3 ? s : -s) * between(rnd, 19, 46);
    if (ravines.some(([a, b]) => x > a - 3 && x < b + 3) || trenches.some(([a, b]) => x > a - 2 && x < b + 2)) continue;
    pen.ink('main', between(rnd, -0.44, -0.26));
    pen.at(x, 0.9, z, () => { for (const [a, b] of [[0.8, 0.6], [-0.8, 0.6], [0, -0.95]]) pen.at(0, 0, 0, () => pen.box(0.26, 3, 0.26, 0, -1.5, 0), rnd() * 3, a, b); });
  }
}

export const field = (plan: ArenaPlan) => function* ({ rnd, near, far }: BackdropContext): Generator<void> {
  const s = sideOf(plan);
  // The desert: from the edge of the way outwards, then everything beyond.
  const cuts = [...trenches, ...ravines].sort((a, b) => a[0] - b[0]);
  let x: number = start;
  for (const [a, b] of cuts) { plane(far, x, a, half, OUT); x = b; }
  plane(far, x, edge, half, OUT); plane(far, edge, ends + 1, 11.5, OUT); plane(far, ends + 1, gate + 5, half, OUT);
  for (const [a, b] of trenches) { plane(far, a, b, TRENCH, OUT); plane(far, a, b, half, TRENCH, -deep); }
  plane(far, -WORLD, WORLD, OUT, WORLD);
  far.as(1, () => { far.quad([-WORLD, 0, OUT], [start, 0, OUT], [start, 0, -OUT], [-WORLD, 0, -OUT]); far.quad([gate + 5, 0, OUT], [WORLD, 0, OUT], [WORLD, 0, -OUT], [gate + 5, 0, -OUT]); });
  yield;
  for (const [i, r] of ravines.entries()) { ravine(near(`ravine ${i}`), r, rnd); yield; }
  const dug = near('trenches');
  for (const [a, b] of trenches) { dug.at(a, 0, 0, () => revetment(dug, TRENCH * 2, rnd), Math.PI / 2); dug.at(b, 0, 0, () => revetment(dug, TRENCH * 2, rnd), -Math.PI / 2); crossing(dug, a, b); yield; }
  // Sand on both sides of the two long slopes, so that they are dunes and not planks.
  flank(far, [[-215, 0], [-192, 4], [-176, 4], [-160, 0]], half, 40); flank(far, [[74, 9], [100, 0]], 10, 11.6);
  // The road, as far as it holds
  const paved = near('road');
  for (let a = edge - 25; a < edge; a += 5) paved.at(a + 2.5, -0.76, 0, () => { concrete(paved, 5, 0.8, wide, rnd); });
  paved.at(edge - 12.5, 0.05, 0, () => lane(paved, wide, 25), -Math.PI / 2);
  // Rocks beside it: they lead on to it, and between the two of them it goes.
  for (const k of [1, -1]) paved.at(edge + 6, 0, k * 14.6, () => { for (let i = 0; i < 6; i++) plated(paved, between(rnd, 3, 6), between(rnd, 1, 3.4), between(rnd, 2, 4), (i - 2.5) * 5, -0.4, between(rnd, -1, 1), rnd, { bevel: 0.5, rooted: true }); });
  yield;
  camp(near('camp'), -s, rnd);
  yield;
  hand(near('hand'), s, rnd);
  yield;
  // Ridges that carry on where the rocks round the skull end, and the wall that the gate is in.
  const ridge = near('ridge');
  for (const k of [1, -1]) {
    crag(ridge, FIELD.skull.x[0] + 4.5, FIELD.skull.x[1] - 1.5, k * half, k * 44, 6, rnd);
    crag(ridge, ends + 1, gate + 5, k * 17, k * 40, 2.4, rnd);
  }
  yield;
  // The dead, all on the side of the hull. On the other there is only the Colossus.
  const put = (name: string, at: V2, turn: number, draw: (pen: Pen) => void): void => { const pen = near(name); pen.at(at[0], 0, s * at[1], () => draw(pen), turn); };
  put('ribs', [-140, 52], 0.2, (pen) => ribcage(pen, 7, 22, rnd)); yield;
  put('arm', [-62, 40], -0.4, (pen) => reaching(pen, 1.1, rnd)); yield;
  put('gun', [108, 46], 2.4, (pen) => siegeGun(pen, rnd)); yield;
  put('sword', [84, 34], 0.5, (pen) => greatSword(pen, 1.6, 0.2, rnd));
  put('fallen', [-10, 92], 0.3, (pen) => pen.at(0, 0, 0, () => fallen(pen, rnd), 0, 0, 0, 1.3)); yield;
  put('skull', [150, 64], 2.6, (pen) => greatSkull(pen, 2.2, rnd)); yield;
  put('ribs far', [40, -88], 0.1, (pen) => ribcage(pen, 6, 9, rnd)); yield;
  for (const [dx, dz, long, high, turn] of [[-120, 120, 150, 13, 0.1], [20, 150, 190, 17, -0.2], [170, 120, 150, 14, 0.4], [-60, -170, 220, 6, 0.1], [130, -260, 260, 9, -0.1], [280, -60, 160, 9, 1.4], [290, 60, 170, 12, 1.7], [-280, 0, 200, 14, 1.5]] as const) far.at(dx, 0, s * dz, () => bigDune(far, long, high, high * 2.8, rnd), turn);
  yield;
  buttes(far, 360, rnd);
};

/** The two sides of a slope along x, `out` metres wide at its foot: [x, height] from end to end, and half of how wide the slope is. */
function flank(pen: Pen, line: readonly V2[], from: number, to: number): void {
  pen.ink('ground');
  for (const k of [1, -1]) pen.as(1, () => {
    for (let i = 0; i + 1 < line.length; i++) {
      const [[a, ya], [b, yb]] = [line[i], line[i + 1]], n = 3;
      for (let j = 0; j < n; j++) {
        const at = (x: number, y: number, t: number): [number, number, number] => [x, Math.max(0.02, y * (1 - t) ** 1.4), k * (from + (to - from) * t)], p = [at(a, ya, j / n), at(b, yb, j / n), at(b, yb, (j + 1) / n), at(a, ya, (j + 1) / n)] as const;
        if (k > 0) pen.quad(p[3], p[2], p[1], p[0]); else pen.quad(p[0], p[1], p[2], p[3]);
      }
    }
  });
}

/** A ridge of rock from one z to another, as high as the box it carries on and lower from there. */
function crag(pen: Pen, x0: number, x1: number, z0: number, z1: number, high: number, rnd: Rnd): void {
  const l = Math.abs(z1 - z0), mid = (z0 + z1) / 2, away = Math.sign(z1), top = (z: number): number => { const t = Math.abs(z - z0) / l; return high * (1 - t * 0.85) + 0.7 * Math.sin(t * 17) * t; };
  pen.at(x0, 0, mid, () => cliff(pen, l, high + 1, rnd, { top: (u) => top(mid - u), size: 4 }), -Math.PI / 2);
  pen.at(x1, 0, mid, () => cliff(pen, l, high + 1, rnd, { top: (u) => top(mid + u), size: 4 }), Math.PI / 2);
  pen.ink('ground');
  pen.as(1, () => { for (let i = 0; i < 6; i++) { const a = z0 + away * (l * i) / 6, b = z0 + away * (l * (i + 1)) / 6, [lo, hi] = a < b ? [a, b] : [b, a]; pen.quad([x0, top(hi), hi], [x1, top(hi), hi], [x1, top(lo), lo], [x0, top(lo), lo]); } });
}

/** Green: where the ground gives way there is a line of light down into it, and arrows on the floor from there to the gate. */
export function lights(pen: Pen): void {
  const low = -STAMPED.deep;
  pen.ink('lamp');
  const arrow = (x: number, y: number, k = 1): void => pen.at(x, y, 0, () => pen.shape([[-0.9 * k, 1.3 * k], [-0.1 * k, 1.3 * k], [0.9 * k, 0], [-0.1 * k, -1.3 * k], [-0.9 * k, -1.3 * k], [0.1 * k, 0]]), 0, -Math.PI / 2);
  // Down the slab that will break, under the foot and on: until then all of it lies hidden in the ground.
  const long = Math.sqrt(13 ** 2 - low ** 2);
  for (const k of [0.3, 0.68]) pen.at(edge + long * k, low * k + 0.07, 0, () => arrow(0, 0), 0, 0, Math.atan2(low, long));
  for (let x = edge + long + 1.6; x < gate - 8; x += 4.6) arrow(x, low + 0.05);
  for (const s of [1, -1]) pen.box(0.2, 5.6, 1.1, gate - 4.06, low + 1.6, s * 4.4, { skip: 'X' });
  pen.at(gate - 4.1, low + 7.2, 0, () => pen.shape([[-1.6, 1.1], [0, -0.5], [1.6, 1.1], [1.6, 0.2], [0, -1.4], [-1.6, 0.2]]), -Math.PI / 2);
}
