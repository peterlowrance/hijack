// A leg is three pieces: a thigh, a slab of a shin, and a second leg that slides in and out of
// it. Lying down, two of them stretch out straight from the deck to the sand and unfold their
// side plates: those are the ramps. Faces point along +z, bones run down -y from their joint.
import type { Builder, Pen, V3 } from '../../../titan';
import { rect } from '../../../titan/pen';
import { windows } from './blocks';
import { ANKLE, CORNERS, FACE, FOOT, HIP, node, on, THIGH, U } from './layout';

/** Width of a side plate. Two of them and the shin make the ramp as wide as its box. */
const WING = 0.74;
/** Half the width of the slab. */
const HALF = 1.68;
/** Treads across the face between two heights. */
const treads = (p: Pen, w: number, from: number, to: number, z: number): void => {
  const n = Math.max(1, Math.round((to - from) / 1.05));
  for (let i = 0; i < n; i++) p.box('armourDark', w, 0.2, 0.1, [0, from + ((i + 0.5) * (to - from)) / n, z], [0, 0, 0], 0);
};

/** Side plates on hinges, `x` from the middle. */
function wings(b: Builder, name: string, parent: string, x: number, z: number, from: number, to: number): void {
  for (const s of [1, -1]) {
    const w = node(b, `${name}${s > 0 ? 'L' : 'R'}`, parent, [s * x, 0, z]);
    b.pen.on(w, s < 0, () => b.pen.stretch([U, U, U], () => {
      const p = b.pen;
      p.at([WING / 2, (from + to) / 2, -0.12], [0, 0, 0], () => { p.prism('armour', rect(WING, to - from, 0.2), -0.12, 0.1, 0.04); });
      p.at([WING / 2, 0, 0], [0, 0, 0], () => treads(p, WING * 0.8, from + 0.2, to - 0.2, 0));
    }));
  }
}

function thigh(p: Pen): void {
  p.joint([0, 0, 0], 1.2, 3);
  p.hull('armourDark', [{ y: -THIGH, w: 2.2, d: 1.7, z: -0.4 }, { y: -3.2, w: 2.8, d: 2.1, z: -0.6 }, { y: 0.2, w: 2.6, d: 2.1, z: -0.5 }], 0.08);
  p.hull('armour', [{ y: -1.15, w: HALF * 2, d: 1.1, z: FACE - 0.6, c: 0.2 }, { y: 0, w: HALF * 2, d: 1.1, z: FACE - 0.6, c: 0.2 }], 0.08);
  treads(p, 2.6, -1.1, -0.1, FACE);
  p.both(() => {
    p.hose('frame', [[1.3, -0.4, -1.1], [1.5, -2.6, -1.8], [1.3, -5.4, -1.3]], 0.16, 8, 6);
    p.at([1.38, -3.6, -0.6], [0, Math.PI / 2, 0], () => windows(p, 1.6, 2.6, 7, 0.4));
  });
}

function shin(p: Pen): void {
  // The knuckle: heavy, dark, with a dull hub on each side where the light goes out
  p.joint([0, 0, 0], 1.55, 2.9);
  p.both(() => p.acrossX([1.5, 0, 0], () => p.lathe('frame', [[1.05, -0.1], [1.05, 0.12], [0.6, 0.2]], 14)));
  p.hull('armourDark', [{ y: -3.7, w: 3.1, d: 2.3, c: 0.3 }, { y: -2.2, w: 3.36, d: 2.9, z: -0.2, c: 0.34 }, { y: -0.5, w: 3.3, d: 2.6, z: -0.1, c: 0.3 }], 0.08);
  p.hull('frame', [{ y: -4.0, w: 3.3, d: 2.5, c: 0.3 }, { y: -3.4, w: 3.42, d: 2.6, c: 0.3 }], 0.06);
  p.both(() => p.at([1.66, -2.0, -0.1], [0, Math.PI / 2, 0], () => windows(p, 2.2, 2.6, 21, 0.45)));
  p.at([0, -1.9, -1.6], [0, Math.PI, 0], () => p.vent(1.9, 2.2, 4));
}

/** The outer slab, from well above the knee to the end of the sleeve. It hangs off a broken knee. */
function shell(p: Pen): void {
  p.at([0, 0, 0.62], [0, 0, 0], () => p.prism('armour', [[HALF, -3.6], [HALF, 4.2], [1.1, 5.0], [-1.1, 5.0], [-HALF, 4.2], [-HALF, -3.6]], 0, FACE - 0.62, 0.09));
  p.seam([[-1.3, -1.35], [-0.6, -1.35], [-0.35, -1.6], [1.3, -1.6]], 0.08, FACE + 0.02);
  p.seam([[-1.5, 2.05], [0.5, 2.05], [0.75, 1.8], [1.5, 1.8]], 0.08, FACE + 0.02);
  p.seam([[-1.5, 4.0], [1.5, 4.0]], 0.08, FACE + 0.02);
  // Lamps down its back, facing the hull
  p.at([0, 3.1, 0.6], [0, Math.PI, 0], () => windows(p, 3, 2.6, 5, 0.5));
  treads(p, 2.5, -3.5, -1.8, FACE);
  treads(p, 2.4, 2.3, 3.9, FACE);
  p.at([0, 0.2, FACE], [Math.PI / 2, 0, 0], () => p.lathe('frame', [[1.24, -0.1], [1.24, 0.08], [1.02, 0.1], [0.96, 0.02]], 18));
  p.ticks(-1.2, -1.2, 3, 0.5, 0.2, 0.1, 0.05);
}

/** The light in the knee: big enough to be the target from across the arena, front and sides. */
function glow(p: Pen): void {
  p.at([0, 0.2, FACE], [Math.PI / 2, 0, 0], () => {
    p.lathe('signal', [[0.98, 0], [0.98, 0.12], [0.8, 0.3], [0.42, 0.34]], 16);
    p.lathe('frame', [[0.4, 0.3], [0.4, 0.42], [0.2, 0.46]], 8);
  });
  p.both(() => p.acrossX([1.62, 0, 0], () => {
    p.lathe('signal', [[1.0, 0], [1.0, 0.12], [0.8, 0.28], [0.44, 0.32]], 16);
    p.lathe('frame', [[0.42, 0.28], [0.42, 0.42], [0.2, 0.46]], 8);
  }));
  // Behind the knee, where you are when it has just walked over you
  p.at([0, 0.1, -1.5], [-Math.PI / 2, 0, 0], () => p.lathe('signal', [[0.75, 0], [0.75, 0.2], [0.5, 0.32]], 12));
}

/** The inner leg stands on the ankle and slides up into the shin. */
function rod(p: Pen): void {
  p.hull('frame', [{ y: 0, w: 1.7, d: 1.3 }, { y: 8, w: 1.9, d: 1.4 }], 0.06);
  p.box('armour', 3.0, 7.9, 0.3, [0, 3.9, FACE - 0.4], [0, 0, 0], 0.06);
  p.box('armourDark', 1.8, 7.8, 0.5, [0, 3.9, 0.7], [0, 0, 0], 0.05);
  treads(p, 2.4, 0.1, 7.7, FACE - 0.25);
  p.both(() => p.cyl('armourDark', 0.24, 0.2, 7.4, 8));
  p.joint([0, 0, 0], 0.85, 2.3);
}

/** Splayed like a claw, wide enough to be frightened of. */
function sole(p: Pen): void {
  p.hull('armourDark', [{ y: 0.1, w: 2.9, d: 2.9, c: 0.8 }, { y: 0.7, w: 2.5, d: 2.5, c: 0.7 }, { y: 1.35, w: 1.5, d: 1.5, c: 0.4 }], 0.07);
  for (const [turn, long] of [[0, 1], [0.95, 0.92], [-0.95, 0.92], [2.5, 0.78], [-2.5, 0.78]]) {
    p.at([0, 0, 0], [0, turn, 0], () => {
      p.sidePrism('armour', [[0.9, 0.35], [0.9, 1.2], [1.7 * long, 1.15], [2.6 * long, 0.62], [3.1 * long, 0], [2.3 * long, 0], [1.9 * long, 0.3]], -0.52, 0.52, 0.09);
      p.sidePrism('frame', [[0.8, 0.9], [1.5, 1.38], [1.95 * long, 1.2], [1.6, 0.8]], -0.2, 0.2, 0.05);
    });
  }
}

/** Torn cable and bent bearings: seen when the slab has swung away from a broken knee. */
function wrecked(p: Pen): void {
  p.at([0, 0.1, 0.9], [0.5, 0, 0], () => {
    for (let i = 0; i < 6; i++) p.at([0, 0, 0], [0, 0, i * 1.05], () => p.prism('armourDark', [[-0.3, 0.5], [0.3, 0.5], [0.16, 1.5], [-0.02, 1.15], [-0.2, 1.75]], -0.05, 0.06, 0.02));
  });
  for (const [x, l] of [[-0.9, 2.6], [-0.3, 1.7], [0.5, 3.1], [1.0, 2.1]]) p.hose('frame', [[x, 0.5, 0.9], [x * 1.2, -0.3, 1.9], [x * 1.1, -l, 1.7]], 0.13, 6, 5);
}

export function drawLegs(b: Builder): void {
  CORNERS.forEach(([x, z], i) => {
    const hip: V3 = [x * HIP.x, HIP.y, z * HIP.z], t = node(b, `thigh${i}`, 'hips', hip), k = node(b, `shin${i}`, 'hips', [x * 8.9, -0.7, z * 8.2]);
    on(b, t, thigh);
    on(b, k, shin);
    wings(b, `thighWing${i}`, t, HALF, FACE - 0.04, -1.1, -0.05);
    on(b, node(b, `shell${i}`, k, [0, 0, 0]), shell);
    wings(b, `shinWing${i}`, `shell${i}`, HALF, FACE - 0.04, -3.6, 4.2);
    on(b, node(b, `glow${i}`, `shell${i}`, [0, 0, 0]), glow);
    on(b, node(b, `wreck${i}`, k, [0, 0, 0]), wrecked);
    const r = node(b, `rod${i}`, 'hips', [x * FOOT.x, ANKLE - 6.5, z * FOOT.z]);
    on(b, r, rod);
    wings(b, `rodWing${i}`, r, 1.5, FACE - 0.28, 0, 5);
    on(b, node(b, `sole${i}`, 'hips', [x * FOOT.x, -6.5, z * FOOT.z]), sole);
  });
  // Housings the hips sit in
  on(b, 'hips', (p) => CORNERS.forEach(([x, z]) => {
    p.hull('armourDark', [{ y: 2.4, w: 1.6, d: 4, x: x * 5.6, z: z * 8.2 }, { y: 5.9, w: 2.2, d: 4.6, x: x * 5.5, z: z * 8.2 }], 0.1);
  }));
}
