// The hull, the city on its back, and everything on them that opens, breaks or falls over.
import type { Builder, Mounts, Pen, V3 } from '../../../titan';
import { rect } from '../../../titan/pen';
import { block, burnt, cell, slab, windows } from './blocks';
import { BATTERIES, KEEP, node, on, RAMP, seat, STACKS, TWIN, U, VENTS, X, Z } from './layout';

const HALF = Math.PI / 2;
/** Height of the rail around the deck, and half the gap where a ramp arrives. */
const RAIL = 2.3, GAP = 2.6;

function hull(p: Pen): void {
  // The block itself, with a belly cut in under it. The bow is open in the middle: the reactor is in there.
  const long = Z + 8.4, mid = (8.4 - Z) / 2;
  p.hull('armourDark', [{ y: 0, w: 8.6, d: long - 3, z: mid, c: 1 }, { y: 1.7, w: 11.6, d: long, z: mid, c: 0.5 }, { y: 6.2, w: 11.8, d: long, z: mid, c: 0.4 }], 0.12);
  p.both(() => p.hull('armourDark', [{ y: 0.4, w: 2.2, d: 2.6, x: 4.4, z: 9.7, c: 0.4 }, { y: 1.7, w: 2.8, d: 2.7, x: 4.6, z: 9.7, c: 0.4 }, { y: 6.2, w: 2.8, d: 2.7, x: 4.6, z: 9.7, c: 0.4 }], 0.1));
  // Deck: pale, so that what stands on it stands out
  p.box('armour', X * 2 + 0.2, 0.85, Z * 2 + 0.2, [0, 6.575, 0], [0, 0, 0], 0.14);
  p.at([0, 7, 0], [-HALF, 0, 0], () => {
    // Seen from above with the bow at the bottom
    for (const z of [-7, -2.6, 2.6, 7]) p.seam([[-5.6, z], [5.6, z]], 0.07, 0.025);
    for (const x of [-2.1, 2.1]) p.seam([[x, -10.4], [x, 10.4]], 0.07, 0.025);
    for (const [x, z] of VENTS) p.at([x, -z, 0], [0, 0, 0], () => {
      p.decal('frame', rect(1.7, 1.7, 0.3), 0.02);
      for (let i = 0; i < 5; i++) p.decal('armourDark', rect(1.4, 0.14, 0, 0, -0.56 + i * 0.28), 0.04);
    });
  });
  // Rails
  for (const s of [1, -1]) {
    const gap = s * RAMP.z;
    for (const [a, b] of [[-Z, gap - GAP], [gap + GAP, Z]]) rail(p, [s * (X - 0.25), 7, (a + b) / 2], b - a, HALF);
    rail(p, [0, 7, s * (Z - 0.25)], X * 2 - 1, 0);
    // Posts either side of the gap, so you can see from the ground where the way up is
    for (const e of [-1, 1]) block(p, [0.7, 3.1, 0.7], [s * (X - 0.25), 7, gap + e * (GAP + 0.3)], { lit: 0, role: 'armour' });
  }
}
function rail(p: Pen, at: V3, long: number, turn: number): void {
  p.at(at, [0, turn, 0], () => {
    p.box('armourDark', long, RAIL - 0.25, 0.36, [0, (RAIL - 0.25) / 2, 0], [0, 0, 0], 0.05);
    p.box('armour', long, 0.26, 0.5, [0, RAIL - 0.1, 0], [0, 0, 0], 0.06);
    const n = Math.max(1, Math.round(long / 2.2));
    for (let i = 0; i < n; i++) for (const z of [-1, 1]) p.box('armour', 0.22, RAIL - 0.3, 0.14, [((i + 0.5) / n - 0.5) * long, RAIL / 2 - 0.1, z * 0.2], [0, 0, 0], 0);
  });
}

/** What hangs under it, seen by whoever it walks over. */
function belly(p: Pen): void {
  p.at([0, 0, 0], [HALF, 0, 0], () => {
    p.at([0, 0, 0], [0, 0, 0], () => { for (const y of [-8, -5, 4, 6.4]) p.box('frame', 7.6, 0.6, 0.6, [0, y, 0], [0, 0, 0], 0.08); });
  });
  p.at([0, 0.1, -0.6], [Math.PI, 0, 0], () => {
    p.lathe('frame', [[3.2, 0], [3.2, 0.5], [2.7, 0.8], [2.2, 0.8], [2.0, 0.4]], 18);
    p.lathe('armourDark', [[1.9, 0.2], [1.7, 0.9], [0.9, 1.3]], 14);
    p.at([0, 0, 0], [HALF, 0, 0], () => { for (let i = 0; i < 8; i++) p.at([0, 0, 0], [0, 0, i * 0.785], () => p.box('glow', 0.5, 0.24, 0.1, [0, 2.45, -0.8], [0, 0, 0], 0.02)); });
  });
  for (const [x, z, w, h, d] of [[-2.4, -7, 2.4, 1.1, 2.4], [2.2, -5.6, 1.8, 1.6, 2], [-2.6, 5, 2, 1.4, 2.6], [2.7, 4.2, 2.2, 0.9, 3.2], [0, 7, 2.2, 1.2, 1.6]]) block(p, [w, h, d], [x, -h + 0.2, z], { cap: false, lit: 0.5 });
  p.both(() => {
    p.hose('frame', [[1.4, 0.2, -8], [2, -1.3, -6], [1.5, -1.1, -3.4], [2.3, 0.2, -1.6]], 0.17, 9, 6);
    p.hose('frame', [[3.6, 0.8, 2], [3.4, -1.0, 3.8], [3.9, -0.8, 6], [3.2, 0.6, 7.6]], 0.14, 9, 6);
    p.hose('frame', [[4.2, 1.2, -1.6], [4.0, -0.6, 0], [4.3, 1.2, 1.8]], 0.12, 7, 5);
  });
}

/** Blocks and slabs along both sides. */
function flanks(p: Pen): void {
  for (const s of [1, -1]) {
    const gun = -s * 5, ramp = s * 5;
    // Under the ramp's end the wall is plain; the gun has a balcony to stand on
    p.at([s * 5.9, 3.6, ramp], [0, s * HALF, 0], () => { slab(p, 4.6, 3.6, 0.4, 0.22, 'armourDark'); windows(p, 4.2, 3.2, s * 4 + 9, 0); });
    p.at([s * 5.9, 1.95, gun], [0, s * HALF, 0], () => slab(p, 4.4, 1.7, 0.4, 0.3));
    p.at([s * 5.85, 4.6, gun], [0, s * HALF, 0], () => windows(p, 4.2, 2.6, 31 + s, 0.55));
    p.at([s * 5.9, 1.9, 0], [0, s * HALF, 0], () => windows(p, 5, 1.8, 3 + s, 0.5));
    p.hose('frame', [[s * 5.4, 5.9, -10.4], [s * 6.3, 5.2, -6], [s * 6.25, 5.5, -3], [s * 5.8, 5.9, -2.4]], 0.2, 10, 6);
  }
  // Stern: a block of its own, carrying the funnels
  block(p, [11.4, 8.6, 4.2], [0, 0.8, -13.2], { lit: 0.5 });
  block(p, [7.4, 3.2, 3.2], [0.6, 9.4, -13.5], { lit: 0.5, pale: ['back', 'left'] });
  block(p, [4, 2.6, 2.6], [1.7, 12.6, -13.6], { lit: 0.55 });
  block(p, [2, 1.8, 1.6], [2.4, 15.2, -13.6], { lit: 0.6, pale: ['left', 'back'] });
  block(p, [4.6, 2.8, 1.6], [2.6, 1.8, -16], { lit: 0.6 });
  block(p, [1.6, 5, 2.6], [6.4, 3, -13.4], { lit: 0.6, pale: ['left'] });
  block(p, [1.6, 3.4, 2.8], [-6.4, 4.6, -13.2], { lit: 0.6 });
  for (const x of [-3.4, -2.2]) p.at([x, 7, -15.2], [-HALF - 0.12, 0, 0], () => { p.lathe('armourDark', [[0.6, 0], [0.5, 0.8], [0.26, 1], [0.22, 4]], 10); p.lathe('armour', [[0.3, 3.6], [0.36, 3.7], [0.36, 4.5]], 10); });
  p.at([-2.8, 3.6, -15.33], [0, Math.PI, 0], () => p.vent(3.4, 2.6, 5));
}

function bow(p: Pen): void {
  p.both(() => {
    // Corner bastions with a gun on top of each
    block(p, [2.9, 6.1, 3.3], [4.95, 1.2, 12.1], { lit: 0.55 });
    p.at([4.95, 4.4, 13.76], [0, 0, 0], () => slab(p, 2.2, 2.6, 0.4, 0.24));
    block(p, [1.8, 1.6, 1.4], [4.8, 0.6, 14.1], { lit: 0.6 });
  });
  p.at([4.95, 7.3, TWIN.z], [0, 0, 0], () => p.lathe('frame', [[1.2, 0], [1.2, 0.4], [1.0, 0.5]], 14));
  p.at([-4.95, 7.3, TWIN.z], [0, 0, 0], () => p.lathe('frame', [[1.2, 0], [1.2, 0.4], [1.0, 0.5]], 14));
  // Brow over the reactor, and the dark it sits in
  p.hull('armour', [{ y: 6.2, w: 6.9, d: 1.6, z: 11.2, c: 0.3 }, { y: 7.5, w: 6.4, d: 1.1, z: 11.2, c: 0.3 }], 0.1);
  p.at([0, 6.9, 12.0], [0.15, 0, 0], () => { for (let i = -3; i <= 3; i++) p.decal('frame', [[i * 0.8 - 0.32, -0.4], [i * 0.8 + 0.08, -0.4], [i * 0.8 + 0.32, 0.4], [i * 0.8 - 0.08, 0.4]], 0.06); });
  p.hull('frame', [{ y: 0.1, w: 6.2, d: 2.8, z: 9.7, c: 0.3 }, { y: 0.7, w: 6.6, d: 2.8, z: 9.7, c: 0.3 }], 0.06);
  p.at([0, 3.5, 8.45], [0, 0, 0], () => { for (let i = 0; i < 7; i++) p.box('frame', 0.3, 5.6, 0.4, [-2.7 + i * 0.9, 0, 0.1], [0, 0, 0], 0); });
}

/** One of the two doors, hinged at x 0 and reaching to -x. */
function door(p: Pen): void {
  p.at([-1.6, 3.4, 0], [0, 0, 0], () => {
    p.prism('armour', rect(3.14, 5.6, 0.35), -0.25, 0.3, 0.08);
    // Half of a great chevron
    p.decal('frame', [[1.5, 1.5], [1.5, 0.5], [-1.5, -1.6], [-1.5, -0.6]], 0.33);
    p.seam([[-1.5, 2.1], [1.4, 2.1]], 0.07, 0.33);
    p.seam([[-1.5, -2.2], [1.4, -2.2]], 0.07, 0.33);
    for (const y of [-1.9, 1.9]) p.at([1.35, y, -0.1], [0, 0, 0], () => p.cyl('frame', 0.32, -0.6, 0.6, 9));
    p.at([0, 0, -0.27], [0, Math.PI, 0], () => { for (const y of [-1.8, 0, 1.8]) p.box('frame', 2.8, 0.4, 0.3, [0, y, 0.1], [0, 0, 0], 0); });
  });
}

/** Twin autocannon on a corner, pointing along +z. */
function twin(p: Pen): void {
  p.hull('armourDark', [{ y: -0.6, w: 2.0, d: 2.2, c: 0.4 }, { y: 0.55, w: 1.7, d: 1.9, z: -0.1, c: 0.4 }], 0.08);
  p.hull('armour', [{ y: 0.45, w: 1.9, d: 2.1, z: -0.1, c: 0.4 }, { y: 0.8, w: 1.3, d: 1.5, z: -0.2, c: 0.3 }], 0.07);
  for (const x of [-0.42, 0.42]) p.at([x, 0, 0.9], [HALF, 0, 0], () => {
    p.lathe('armourDark', [[0.34, 0], [0.34, 1.0], [0.2, 1.15]], 10);
    p.cyl('armour', 0.17, 1.0, 4.0, 10, 0.02);
    p.lathe('armourDark', [[0.18, 3.5], [0.28, 3.6], [0.28, 4.3], [0.22, 4.35]], 10);
  });
}

/** Three long guns on one mounting: the barrage comes from here. */
function big(p: Pen): void {
  p.hull('armourDark', [{ y: -1.0, w: 4.0, d: 3.0, c: 0.6 }, { y: 0.9, w: 3.6, d: 2.6, z: -0.1, c: 0.6 }], 0.1);
  p.hull('armour', [{ y: 0.8, w: 3.8, d: 2.8, z: -0.1, c: 0.6 }, { y: 1.25, w: 3.0, d: 2.0, z: -0.3, c: 0.5 }], 0.08);
  for (const x of [-1.2, 0, 1.2]) p.at([x, 0, 1.2], [HALF, 0, 0], () => {
    p.lathe('armourDark', [[0.55, 0], [0.55, 1.4], [0.4, 1.7]], 12);
    p.lathe('armourDark', [[0.36, 1.6], [0.3, 8.4]], 12);
    p.lathe('armour', [[0.31, 7.4], [0.46, 7.5], [0.46, 8.7]], 12, false, 'end');
    p.lathe('frame', [[0.22, 7.6], [0.44, 8.72]], 12, true);
  });
}

function bridge(p: Pen): void {
  p.hull('armourDark', [{ y: 7, w: 3.8, d: 4.8, c: 0.3 }, { y: 9.7, w: 3.8, d: 4.8, c: 0.3 }], 0.08);
  p.hull('armour', [{ y: 9.6, w: 4.3, d: 5.3, c: 0.35 }, { y: 10, w: 4.3, d: 5.3, c: 0.35 }], 0.08);
  for (const [turn, far, w] of [[0, 2.4, 3.2], [Math.PI, 2.4, 3.2], [HALF, 1.9, 4.2], [-HALF, 1.9, 4.2]]) p.at([Math.sin(turn) * far, 8.4, Math.cos(turn) * far], [0, turn, 0], () => {
    const n = Math.round(w / 0.7);
    for (let i = 0; i < n; i++) p.decal('glow', rect(0.5, 0.44, 0.06, ((i + 0.5) / n - 0.5) * w, 0.55), 0.05);
    p.seam([[-w / 2, 0.1], [w / 2, 0.1]], 0.08, 0.05);
    p.ticks(-w * 0.4, -1.1, 4, 0.6, 0.22, 0.12, 0.05);
  });
}

/** The tower on the bridge. Its first floor is four shutters around the top of the reactor. */
function keep(p: Pen): void {
  p.both(() => { for (const z of [-2.55, 2.55]) p.hull('armourDark', [{ y: -0.1, w: 0.7, d: 0.7, x: 2.05, z, c: 0.12 }, { y: 3.7, w: 0.9, d: 0.9, x: 2.1, z, c: 0.12 }], 0.06); });
  p.lathe('frame', [[1.7, 0], [1.7, 0.2], [1.3, 0.3]], 14);
  // Steps of a city, each smaller and further back, with houses clinging to its edges
  p.hull('frame', [{ y: 3.45, w: 5.4, d: 7.0, c: 0.4 }, { y: 3.8, w: 6.2, d: 7.8, c: 0.4 }], 0.08);
  block(p, [6, 2.5, 7.6], [0, 3.7, 0], { lit: 0.5, pale: ['front'] });
  block(p, [4.6, 2.9, 5.2], [0, 6.2, -0.9], { lit: 0.5, pale: ['left'] });
  block(p, [3.3, 2.7, 3.6], [0.2, 9.1, -1.3], { lit: 0.45, pale: ['front', 'left'] });
  block(p, [2, 2.4, 2.2], [0.1, 11.8, -1.5], { lit: 0.5, pale: ['front'] });
  for (const [x, y, z, w, h, d] of [
    [2.5, 6.2, 1.3, 1.2, 1.9, 1.8], [-2.5, 6.2, -2.4, 1.3, 2.4, 2.0], [2.6, 6.2, -2.8, 1.1, 1.3, 1.6], [-2.6, 6.2, 0.6, 1.0, 1.2, 1.4],
    [1.9, 9.1, -0.2, 1.0, 1.5, 1.3], [-1.9, 9.1, -1.9, 1.1, 1.9, 1.7], [-1.2, 11.8, -0.4, 0.9, 1.1, 0.9], [3.2, 3.9, -1.8, 0.9, 1.7, 2.4], [-3.2, 4.1, 1.2, 0.9, 1.5, 2.6],
  ]) block(p, [w, h, d], [x, y, z], { lit: 0.6, cut: 0.1 });
  for (const [x, y, z, tall] of [[0.4, 14.2, -1.8, 5.2], [-0.5, 14.2, -1.2, 3], [2.4, 8.1, -3.2, 3.6], [-2.6, 8.6, -2.8, 4.6]]) {
    p.at([x, y, z], [0, 0, 0], () => { p.lathe('frame', [[0.16, 0], [0.12, tall * 0.6], [0.05, tall]], 6); p.box('frame', 1.1, 0.12, 0.12, [0, tall * 0.62, 0], [0, 0.4, 0], 0.02); });
  }
}

/** A shutter hanging from its top edge, `w` wide. */
function shutter(p: Pen, w: number): void {
  p.at([0, -1.75, 0], [0, 0, 0], () => { p.prism('armourDark', rect(w, 3.5, 0.2), -0.18, 0.14, 0.06); windows(p, w, 3, w * 7, 0.65, 0.19); });
  p.box('armour', w, 0.3, 0.46, [0, -3.35, 0], [0, 0, 0], 0.05);
}

/** Towers standing outside the rail, between the legs. */
function tower(p: Pen, tall: boolean): void {
  block(p, [2.6, 8, 4.4], [1.3, 0.4, 0], { lit: 0.5 });
  p.at([2.62, 4.2, 0.8], [0, HALF, 0], () => slab(p, 1.7, 3.4, 0.3, 0.2));
  block(p, [2.1, tall ? 4.2 : 2.4, 3.0], [1.2, 8.4, -0.4], { lit: 0.55, pale: ['left', 'front'] });
  if (tall) {
    block(p, [1.4, 2.6, 1.8], [1.1, 12.6, -0.7], { lit: 0.6 });
    p.at([1.1, 15.2, -0.7], [0, 0, 0], () => p.lathe('frame', [[0.12, 0], [0.04, 3.2]], 5));
  } else {
    // A signal lamp and a crane
    p.at([1.2, 10.8, 0.4], [0, 0, 0], () => { p.cyl('frame', 0.5, 0, 0.9, 10); p.box('armour', 0.6, 0.5, 5.2, [0, 1.2, 1.2], [-0.3, 0, 0], 0.06); });
    p.hose('frame', [[1.2, 12.9, 3.9], [1.2, 11, 4.0], [1.2, 9.6, 3.9]], 0.05, 4, 4);
  }
  block(p, [1.2, 1.7, 1.3], [2.2, 8.4, 1.4], { lit: 0.6, cut: 0.1 });
}

function stack(p: Pen, r: number, tall: number): void {
  p.lathe('armourDark', [[r * 1.25, -0.6], [r * 1.2, 0.8], [r, 1.0], [r * 0.82, tall - 1.6]], 14);
  p.lathe('armour', [[r * 0.84, tall - 3.2], [r * 0.82, tall - 1.9]], 14);
  p.lathe('armourDark', [[r * 0.8, tall - 1.5], [r * 1.08, tall - 1.2], [r * 1.08, tall]], 14, false, 'end');
  p.lathe('frame', [[r * 0.7, tall - 1.1], [r * 1.04, tall + 0.02]], 14, true);
  for (const y of [tall * 0.35, tall * 0.55]) p.lathe('armour', [[r * 0.95, y], [r * 1.02, y + 0.1], [r * 1.02, y + 0.24], [r * 0.95, y + 0.34]], 14);
}

export function drawBody(b: Builder): Mounts {
  on(b, 'hips', (p) => { hull(p); belly(p); flanks(p); bow(p); bridge(p); });

  // Batteries: a hatch flush with the deck, the cell that comes up through it, and what is left
  BATTERIES.forEach((at, i) => {
    on(b, 'hips', (p) => p.at([at[0], 7, at[2]], [0, 0, 0], () => p.lathe('frame', [[1.5, 0], [1.5, 0.14], [1.3, 0.2], [1.24, 0.06]], 16)));
    for (const s of [1, -1]) {
      const lid = node(b, `lid${i}${s > 0 ? 'L' : 'R'}`, 'hips', [at[0] + s * 1.24, 7.1, at[2]]);
      on(b, lid, (p) => p.at([-s * 0.62, 0, 0], [-HALF, 0, 0], () => { p.prism('armourDark', rect(1.2, 2.3, 0.45), -0.05, 0.08, 0.03); for (const y of [-0.6, 0, 0.6]) p.box('armour', 0.8, 0.16, 0.06, [0, y, 0.09], [0, 0, 0.5 * s], 0.02); }));
    }
    on(b, node(b, `cell${i}`, 'hips', [at[0], 7, at[2]]), (p) => {
      cell(p, 0.98, 2.7, 3);
      p.lathe('armourDark', [[1.06, 2.66], [1.1, 2.8], [1.1, 3.0], [0.6, 3.25]], 14);
      p.both(() => p.hose('frame', [[0.5, 3.1, 0], [1.25, 3.0, 0.2], [1.3, 1.4, 0.3], [1.1, 0.1, 0.2]], 0.1, 8, 5));
    });
    on(b, node(b, `burnt${i}`, 'hips', [at[0], 7.05, at[2]]), (p) => burnt(p, 1.15, 1.9));
  });

  // Reactor: doors across the bow, a column that slides out, and a stump for when it is dead
  for (const s of [1, -1]) {
    const d = node(b, s > 0 ? 'doorL' : 'doorR', 'hips', [s * 3.2, 0, 11.35]);
    b.pen.on(d, s < 0, () => b.pen.stretch([U, U, U], () => door(b.pen)));
  }
  on(b, node(b, 'core', 'hips', [0, 0.7, 9.8]), (p) => {
    cell(p, 1.85, 5.5, 4);
    p.lathe('frame', [[2.1, -0.1], [2.1, 0.3], [1.8, 0.4]], 16);
    p.lathe('frame', [[1.8, 5.3], [2.1, 5.35], [2.1, 5.7]], 16);
    for (let i = 0; i < 6; i++) p.at([0, 0, 0], [0, 0.52 + i * 1.047, 0], () => p.box('armourDark', 0.24, 5.6, 0.3, [0, 2.75, 1.95], [0, 0, 0], 0.05));
  });
  on(b, node(b, 'coreBurnt', 'hips', [0, 0.7, 10.8]), (p) => burnt(p, 2, 4));

  const top = node(b, 'keep', 'hips', KEEP);
  on(b, top, keep);
  on(b, node(b, 'crown', top, [0, 0.3, 0]), (p) => cell(p, 1.15, 3.1, 3));
  on(b, node(b, 'crownBurnt', top, [0, 0.2, 0]), (p) => burnt(p, 1.2, 2.4));
  ([['front', 0, 2.9, 3.4], ['back', Math.PI, 2.9, 3.4], ['left', HALF, 2.3, 4.4], ['right', -HALF, 2.3, 4.4]] as const).forEach(([name, turn, far, w]) => {
    const side = node(b, `side-${name}`, top, [Math.sin(turn) * far, 3.55, Math.cos(turn) * far], [0, turn, 0]);
    on(b, node(b, `shutter-${name}`, side, [0, 0, 0]), (p) => shutter(p, w));
  });
  on(b, node(b, 'big', top, [0, 7.4, 2.7], [-0.32, 0, 0]), big);

  on(b, node(b, 'towerL', 'hips', [X + 0.1, 0.6, 0]), (p) => tower(p, true));
  const right = node(b, 'towerR', 'hips', [-X - 0.1, 0.6, 0]);
  b.pen.on(right, true, () => b.pen.stretch([U, U, U], () => tower(b.pen, false)));
  for (const s of STACKS) on(b, node(b, s.name, 'hips', s.at, [-0.1, 0, 0]), (p) => stack(p, s.r, s.tall));
  for (const s of [1, -1]) on(b, node(b, s > 0 ? 'twinL' : 'twinR', 'hips', [s * TWIN.x, TWIN.y, TWIN.z]), twin);

  // Where it carries what it took from the others: a turntable on a balcony on each side, and one on the bow
  const mount = (p: Pen): void => { p.lathe('armourDark', [[0.9, -0.5], [1.35, -0.2], [1.35, 0.1], [1.1, 0.16]], 14); p.lathe('frame', [[1.0, 0.14], [1.0, 0.24], [0.5, 0.24]], 12); };
  [[-7.3, 4.0, 5], [7.3, 4.0, -5], [0, 4.4, 12.6]].forEach((at, i) => {
    const g = node(b, `gun${i}`, 'hips', at as V3);
    on(b, g, mount);
    if (i < 2) on(b, 'hips', (p) => {
      const s = Math.sign(at[0]);
      p.box('armour', 2.9, 0.4, 3.4, [s * 7.2, 3.4, at[2]], [0, 0, 0], 0.1);
      p.at([s * 5.9, 2.4, at[2]], [0, 0, 0], () => { for (const z of [-1.2, 1.2]) p.sidePrism('frame', [[z - 0.12, -0.8], [z + 0.12, -0.8], [z + 0.12, 0.9], [z - 0.12, 0.9]], s > 0 ? 0 : -1.9, s > 0 ? 1.9 : 0, 0.04); });
    });
    seat(b, `arm${i as 0 | 1 | 2}`, g, [0, 0.2, 0], 2.5);
  });
  return { shoulder: [X * U, 0, 0], pauldron: [X * U, 0, 0], deck: [0, 7 * U, 0], back: [0, 3 * U, -Z * U], deckSpread: 1 };
}
