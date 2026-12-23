// The ship itself, in the ship's own metres: what the decks are bolted to, and what is painted on them.
import { grey } from '../../kits/atlas';
import type { Pen } from '../../kits/pen';
import { cable, frost, icicles, railing, snowcap, stencil } from '../../kits/shapes';
import { flank, mast } from '../../kits/shipyard/ships';
import type { ArenaPlan, BackdropContext, V2, V3 } from '../../kits/types';

/** Lowest line of the hull that is drawn: well under water. */
const KEEL = -13, HALF = 11, NARROW = 8;
/** The hold, the crack before it and the hole the boss makes, along x. See content/sprints/shipyard.launch.ts. */
const HOLD = [-62, -40] as const, GAP = [-84, -79] as const;
export const HOLE = [50, 69] as const;
/** Green is nobody's but the way on: the gate, the beam to hook, health. */
export const GO = 0x2dff7c;

/** Grey steel with blown snow on it, white lines along the edges, and arrows that all point to the bow. */
export function paintDeck(g: CanvasRenderingContext2D, { size: { x: w, z: d } }: ArenaPlan, rnd: () => number): void {
  const R = (a: number, b: number): number => a + rnd() * (b - a);
  g.fillStyle = grey(-0.34);
  g.fillRect(-w / 2 - 6, -d / 2 - 6, w + 12, d + 12);
  // Steel sheets, some darker, with weld seams between them
  for (let x = -w / 2; x < w / 2; x += 6) for (let z = -12; z < 12; z += 4) {
    g.fillStyle = grey([-0.34, -0.3, -0.38, -0.34][Math.floor(rnd() * 4)]);
    g.fillRect(x, z, 6, 4);
  }
  g.fillStyle = grey(-0.5);
  for (let x = -w / 2; x < w / 2; x += 6) g.fillRect(x, -12, 0.1, 24);
  for (let z = -12; z <= 12; z += 4) g.fillRect(-w / 2, z, w, 0.1);
  // Snow, blown back along the ship in long torn tongues, and swept off the middle by boots
  const tongue = (x: number, z: number, l: number, t: number, value: number): void => {
    g.fillStyle = grey(value);
    g.beginPath();
    g.moveTo(x + l * 0.5, z);
    for (let i = 0; i <= 6; i++) g.lineTo(x + l * (0.45 - i * 0.16) + (i % 2 ? R(0.3, 1.6) : 0), z - t * (0.3 + 0.7 * Math.sin((i / 6) * Math.PI)) * R(0.7, 1.1));
    for (let i = 6; i >= 0; i--) g.lineTo(x + l * (0.45 - i * 0.16) - (i % 2 ? R(0.3, 1.8) : 0), z + t * (0.3 + 0.7 * Math.sin((i / 6) * Math.PI)) * R(0.7, 1.1));
    g.fill();
  };
  for (let i = 0; i < w * 0.8; i++) { const z = R(-1, 1); tongue(R(-w / 2, w / 2), Math.sign(z) * (5 + Math.abs(z) * 6), R(5, 15), R(0.5, 1.7), R(0.02, 0.1)); }
  for (let i = 0; i < w * 0.25; i++) tongue(R(-w / 2, w / 2), R(-5, 5), R(4, 9), R(0.2, 0.7), 0);
  // Lines and arrows
  g.fillStyle = grey(0.3);
  for (const z of [-8.9, 8.9]) for (let x = -w / 2; x < w / 2; x += 1.5) if (rnd() < 0.9) g.fillRect(x, z - 0.14, 1.5, 0.28);
  for (let x = -138; x < 140; x += 17) {
    g.beginPath();
    for (const [i, [px, pz]] of ([[0, -2.4], [2.6, 0], [0, 2.4], [-1.5, 2.4], [1.1, 0], [-1.5, -2.4]] as V2[]).entries()) if (i) g.lineTo(x + px, pz); else g.moveTo(x + px, pz);
    g.fill();
  }
  g.save();
  g.translate(-126, 0);
  g.rotate(Math.PI / 2);
  stencil(g, '17', -3.4, -2.4, 4.8);
  g.restore();
  // The hatch that will not last: striped all round
  for (const x of [HOLE[0] - 1.1, HOLE[1] + 0.1]) for (let z = -10; z < 10; z += 1.6) { g.fillStyle = grey(z % 3.2 ? -0.5 : 0.34); g.fillRect(x, z, 1, 0.8); g.fillStyle = grey(0.34); g.fillRect(x, z + 0.8, 1, 0.8); }
}

/** A side of the hull from `from` to `to`, seen from outside and from in the hold. */
function side(pen: Pen, from: number, to: number, half: number, top: number, rnd: () => number): void {
  const l = to - from, mid = (from + to) / 2;
  for (const s of [1, -1]) {
    pen.at(mid, KEEL, s * half, () => { flank(pen, l, top - KEEL, rnd, { ice: 3 }); }, s > 0 ? 0 : Math.PI);
    pen.at(mid, KEEL, s * (half - 0.35), () => {
      pen.ink('main', -0.32);
      pen.quad([-l / 2, 0, 0], [l / 2, 0, 0], [l / 2, top - KEEL, 0], [-l / 2, top - KEEL, 0]);
      pen.ink('main', -0.18);
      for (let x = -l / 2 + 1; x < l / 2; x += 3.2) pen.box(0.5, top - KEEL, 0.7, x, 0, 0.3, { skip: 'zyY' });
      for (const y of [4, 7.5]) pen.box(l, 0.4, 0.6, 0, y, 0.3, { skip: 'zxX' });
    }, s > 0 ? Math.PI : 0);
  }
}

/** The cut face of a deck end: storeys, ribs and what runs through them. Looks along +x if `way` is 1. */
function section(pen: Pen, x: number, way: 1 | -1, half: number, rnd: () => number, torn = false): void {
  pen.at(x, KEEL, 0, () => {
    pen.ink('main', -0.42);
    pen.quad([-half, 0, 0], [half, 0, 0], [half, -KEEL - 3, 0], [-half, -KEEL - 3, 0]);
    for (const y of [3.4, 6.8]) {
      pen.ink('main', -0.1);
      if (!torn) { pen.box(half * 2, 0.45, 0.8, 0, y, 0.3); continue; }
      // Storeys stick out, bitten off
      const lip: V2[] = [[half, 0], [-half, 0]];
      for (let i = 0; i <= 14; i++) lip.push([-half + (half * 2 * i) / 14, 0.4 + rnd() * (i % 2 ? 2.8 : 1)]);
      pen.at(0, y, 0, () => pen.slab(lip, -0.2, 0.2, true), 0, Math.PI / 2);
    }
    pen.ink('main', -0.24);
    for (let z = -half + 1.5; z < half; z += 3.6) pen.box(0.5, -KEEL - 3, 0.5, z, 0, 0.2, { skip: 'zyY' });
    pen.ink('lamp');
    for (const z of [-6, 0.6, 5]) pen.box(1.3, 0.7, 0.1, z, 8.4, 0.05, { skip: 'z' });
  }, (way * Math.PI) / 2);
}

/** A tub with a twin gun, hung on the outside of the rail where nobody runs. */
function gunTub(pen: Pen, x: number, z: number): void {
  const s = Math.sign(z);
  pen.at(x, 0, z, () => {
    pen.ink('main', -0.24);
    pen.lathe([[0.8, -4], [2.5, -1.2], [2.6, 0.9]], 12, false);
    pen.ink('main', -0.06);
    pen.lathe([[2.75, 0.8], [2.75, 1.1], [2.4, 1.1]], 12, false);
    pen.ink('main', -0.3);
    pen.lathe([[1.2, -0.6], [1.1, 1.2]], 10);
    pen.box(1.5, 1.2, 1.6, 0, 1.1, 0, { bevel: 0.25 });
    for (const k of [-0.45, 0.45]) pen.bar([k, 1.8, 0.6], [k, 4.4, 4], 0.26, 0.26, true);
    pen.ink('main', 0.32);
    pen.box(1.4, 0.14, 1.4, 0, 2.3, 0);
  }, s > 0 ? 0.5 : Math.PI - 0.5);
}

/** Deck by deck, as it is laid in content/sprints/shipyard.launch.ts: what stands on a stretch goes with it. */
const lengths = (from: number, to: number): (readonly [number, number])[] => { const n = Math.round((to - from) / 9), l = (to - from) / n; return Array.from({ length: n }, (_, i) => [from + l * i, from + l * (i + 1)] as const); };
const FLAGS = [...lengths(-152, GAP[0]), ...lengths(HOLD[1], HOLE[0]), ...lengths(HOLE[1], 124)];
const EDGES = [[GAP[1], 'edge.gap'], [HOLD[1], 'edge.hold'], [HOLE[1], 'edge.hole']] as const;
/** What has to go with the deck, and the end of the stretch it stands on. */
export const STANDS: readonly { name: string; end: number }[] = [
  ...FLAGS.map(([, end]) => ({ name: `flags${end}`, end })), { name: 'slope', end: 28 },
  { name: 'edge.gap', end: lengths(GAP[1], HOLD[0])[0][1] }, { name: 'edge.hold', end: lengths(HOLD[1], HOLE[0])[0][1] },
];

/** The cut side of a deck, seen by somebody about to jump to it. */
function edge(pen: Pen, x: number, rnd: () => number): void {
  const stripes = pen.atlas.cell('hazard');
  pen.at(x - 0.02, 0, 0, () => {
    for (let z = -HALF; z < HALF; z += 4) pen.quad([z, -0.75, 0], [Math.min(z + 4, HALF), -0.75, 0], [Math.min(z + 4, HALF), 0, 0], [z, 0, 0], stripes);
    pen.ink('main', -0.46);
    pen.quad([-HALF, -2.9, 0], [HALF, -2.9, 0], [HALF, -0.75, 0], [-HALF, -0.75, 0]);
    pen.ink('main', -0.2);
    for (let z = -HALF + 0.6; z < HALF; z += 2.2) pen.box(0.4, 2.15, 0.3, z, -2.9, 0.1, { skip: 'zyY' });
    pen.box(HALF * 2, 0.35, 0.4, 0, -3, 0.15, { skip: 'zxX' });
    pen.ink('main', -0.06);
    for (const y of [-1.5, -2.2]) pen.bar([-HALF, y, 0.2], [HALF, y - rnd() * 0.2, 0.2], 0.16);
    pen.ink('main', 0.34);
    icicles(pen, -HALF, HALF, -0.75, 1.1, rnd, 1.3);
  }, -Math.PI / 2);
}

/** Everything under and around the way that is neither run on nor run into. Replaces the backdrop of an arena. */
export const hull = (plan: ArenaPlan) => function* ({ rnd, near }: BackdropContext): Generator<void> {
  const pen = near('hull'), inside = near('inside'), above = near('above');
  for (const [from, to, half] of [[-152, GAP[0], HALF], [GAP[1], HOLD[0], HALF], [HOLD[1], HOLE[0], HALF], [HOLE[1], 124, HALF], [124, 152, NARROW]] as const) { side(pen, from, to, half, -3, rnd); yield; }
  side(pen, GAP[0], GAP[1], HALF, -4.5, rnd);
  side(pen, HOLD[0], HOLD[1], HALF, 1.2, rnd);
  side(pen, HOLE[0], HOLE[1], HALF, -6, rnd);
  yield;
  section(inside, GAP[0], 1, HALF, rnd); section(inside, GAP[1], -1, HALF, rnd);
  section(inside, HOLD[0], 1, HALF, rnd); section(inside, HOLD[1], -1, HALF, rnd);
  section(inside, HOLE[0], 1, HALF, rnd, true); section(inside, HOLE[1], -1, HALF, rnd, true);
  // The deck itself, bitten off and bent down into the hole. The hatch hides it until the boss comes.
  inside.ink('main', 0.1);
  for (const [x, way] of [[HOLE[0], 1], [HOLE[1], -1]] as const) for (let z = -HALF + 1; z < HALF; z += 2) {
    const long = 0.9 + rnd() * 1.6, bent = -0.15 - rnd() * 0.5;
    inside.at(x, -0.1, z, () => inside.slab([[-1, 0], [1, 0], [0.7 - rnd() * 0.5, long], [-0.1, long * 0.6], [-0.7, long * (0.6 + rnd() * 0.5)]], -0.35, 0), (way * Math.PI) / 2, -Math.PI / 2 + bent + Math.PI, 0);
  }
  yield;
  // The bottom of the hold, with cargo that has come adrift in it
  inside.ink('main', -0.28);
  inside.quad([HOLD[0], -8.4, HALF], [HOLD[1], -8.4, HALF], [HOLD[1], -8.4, -HALF], [HOLD[0], -8.4, -HALF]);
  for (let i = 0; i < 9; i++) {
    const s = 1.4 + rnd() * 1.6;
    inside.ink(i % 3 ? 'main' : 'accent', -0.2 + rnd() * 0.3);
    inside.at(HOLD[0] + 2 + rnd() * 18, -8.5, (rnd() - 0.5) * 17, () => inside.box(s * 1.5, s, s, 0, 0, 0, { bevel: 0.1 }), rnd() * 6, (rnd() - 0.5) * 0.4);
  }
  // What the deckhouse beside the hold stands on
  const house = plan.solids[plan.looks.indexOf('deckhouse')];
  if (house) {
    const { c, h } = house;
    inside.ink('main', -0.34);
    inside.box(h.x * 2, -KEEL, h.z * 2, c.x, KEEL, c.z, { skip: 'yY' });
    above.at(c.x + 9, c.y + h.y, c.z, () => mast(above, 12), Math.PI / 2);
    above.ink('main', -0.2);
    above.at(c.x - 8, c.y + h.y, c.z, () => { above.lathe([[1.5, 0], [1.2, 1.4]], 10); above.at(0, 2.6, 0, () => above.lathe([[0.2, -1.2], [2.2, 0], [2.3, 0.3]], 12, false), 0, 1); });
  }
  yield;
  // The hull flares out where the last stretch of deck is narrower, and ends in the stem
  pen.ink('main', -0.16);
  for (const s of [1, -1]) {
    const a: V3 = [124, -3, s * HALF], b: V3 = [124, 0, s * HALF], c: V3 = [131, 0, s * NARROW], d: V3 = [131, -3, s * NARROW];
    if (s > 0) { pen.quad(a, d, c, b); pen.quad(b, c, [124, 0, NARROW], [124, 0, NARROW]); } else { pen.quad(d, a, b, c); pen.quad(c, b, [124, 0, -NARROW], [124, 0, -NARROW]); }
  }
  for (const [x, s] of [[-140, 1], [-140, -1], [-24, 1], [-24, -1], [40, 1], [40, -1], [92, 1], [92, -1]]) gunTub(above, x, s * 14.4);
  // Every edge to be jumped to: stripes along the top, and under them ribs and dark holes, so that it reads as a drop
  for (const [x, name] of EDGES) edge(near(name), x, rnd);
  const slope = near('slope');
  slope.ink('main', -0.42);
  slope.at(17, 3.06, 0, () => { for (const x of [-7, -2, 3, 8]) slope.shape([[x, -3], [x + 3, 0], [x, 3], [x - 1.7, 3], [x + 1.3, 0], [x - 1.7, -3]]); }, 0, -Math.PI / 2, 0);
  bridgeTop(above);
  // A line of flags and stays along the rail: close by, and quick when you run
  for (const [from, to] of FLAGS) {
    const flags = near(`flags${to}`);
    flags.ink('main', -0.4);
    for (const s of [1, -1]) {
      flags.box(0.14, 3, 0.14, from, 0, s * 11.3, { skip: 'y' });
      cable(flags, [from, 2.95, s * 11.3], [to, 2.95, s * 11.3], 0.25, 0.045, 3);
    }
  }
  yield;
  gateHouse(above, rnd);
};

/** The bridge: swept steel with arrows across its roof, and windows, a number and lamps on the face you run at. */
function bridgeTop(pen: Pen): void {
  const back = -12, front = 6, y = 6.17;
  pen.at(0, y, 0, () => {
    pen.ink('main', -0.2);
    pen.quad([back + 1.2, 0, 8], [front, 0, 8], [front, 0, -8], [back + 1.2, 0, -8]);
    pen.ink('main', 0.34);
    for (const x of [-9, -3.5, 2]) pen.at(0, 0.015, 0, () => pen.shape([[x, -3], [x + 3, 0], [x, 3], [x - 1.5, 3], [x + 1.5, 0], [x - 1.5, -3]]), 0, -Math.PI / 2);
    for (const z of [-7.4, 7.4]) pen.quad([back + 1.2, 0.015, z + 0.15], [front, 0.015, z + 0.15], [front, 0.015, z - 0.15], [back + 1.2, 0.015, z - 0.15]);
  });
  pen.at(back - 0.14, 0, 0, () => {
    for (let z = -9.6; z < 9; z += 2.4) pen.quad([z, 3.9, 0], [z + 2, 3.9, 0], [z + 2, 5.1, 0], [z, 5.1, 0], pen.atlas.cell('window'));
    for (const z of [-10, 7]) pen.quad([z, 1, 0], [z + 3, 1, 0], [z + 3, 3.4, 0], [z, 3.4, 0], pen.atlas.cell('no17'));
    pen.ink('lamp');
    for (const z of [-10.6, 10.6]) pen.box(0.3, 3.4, 0.1, z, 1.2, 0, { skip: 'z' });
  }, -Math.PI / 2);
  // Searchlights and a dish on brackets over the side
  for (const s of [1, -1]) {
    pen.ink('main', -0.34);
    pen.bar([-3, 3.5, s * 11], [-3, 6, s * 12.6], 0.4);
    pen.box(3, 0.3, 2.4, -3, 6, s * 12.4);
    pen.box(0.4, 1.4, 0.4, -3, 6.3, s * 12.4);
    pen.at(-3, 8, s * 12.4, () => { pen.lathe([[0.7, -0.6], [1.1, 0.5]], 10, false); pen.ink('lamp'); pen.lathe([[1.02, 0.3], [0.05, 0.42]], 10, false); }, 0, 0, -Math.PI / 2);
  }
}

/** Over the gate at the bow: two towers with green lights that show from the stern. */
function gateHouse(pen: Pen, rnd: () => number): void {
  pen.ink('main', -0.2);
  pen.box(3, 1.2, 17, 150.6, 9, 0, { bevel: 0.15 });
  pen.ink('main', 0.3);
  pen.at(150.6, 0, 0, () => snowcap(pen, 2.8, 16.8, 10.2, rnd, 0.16));
  for (const s of [1, -1]) {
    pen.ink('main', -0.3);
    pen.box(2.2, 7, 2.2, 150.4, 10, s * 6.4, { bevel: 0.2 });
    pen.ink('main', -0.42);
    pen.box(2.8, 0.5, 2.8, 150.4, 17, s * 6.4);
  }
  pen.ink('main', -0.34);
  pen.at(149, 0, 0, () => railing(pen, -7.6, 7.6, 0, 10.2, 1.1, 2.4), -Math.PI / 2);
  pen.ink('main', 0.36);
  for (const s of [1, -1]) pen.at(144.9, 0, s * 6, () => frost(pen, 3.6, 4, rnd, 0.03), -Math.PI / 2);
}

/** The green lights on the gate and on the beam to hook, and the mark on a thing that gives back health. Drawn in one glow. */
export function gateLights(pen: Pen): void {
  pen.ink('lamp');
  for (const s of [1, -1]) pen.box(0.2, 5.6, 1.1, 149.2, 10.8, s * 6.4, { skip: 'X' });
  // An arrow down to the door
  pen.at(149.1, 7.2, 0, () => { pen.shape([[-1.6, 1.1], [0, -0.5], [1.6, 1.1], [1.6, 0.2], [0, -1.4], [-1.6, 0.2]]); }, -Math.PI / 2);
}
/** A ring to throw the hook at, facing the stern, with arrows pointing in at it from both sides. */
export function hookMark(pen: Pen): void {
  pen.ink('lamp');
  pen.at(0, 0, 0, () => {
    const ring = (r: number, t: number): void => pen.one(() => { for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, b = ((i + 1) / 20) * Math.PI * 2; pen.quad([Math.cos(a) * r, Math.sin(a) * r, 0], [Math.cos(a) * (r + t), Math.sin(a) * (r + t), 0], [Math.cos(b) * (r + t), Math.sin(b) * (r + t), 0], [Math.cos(b) * r, Math.sin(b) * r, 0]); } });
    ring(0.95, 0.32);
    pen.box(0.7, 0.7, 0.05, 0, -0.35, 0, { skip: 'z' });
    for (const s of [1, -1]) for (let i = 0; i < 2; i++) pen.shape([[s * (2.2 + i * 1.7), 0.7], [s * (1.5 + i * 1.7), 0], [s * (2.2 + i * 1.7), -0.7], [s * (2.75 + i * 1.7), -0.7], [s * (2.05 + i * 1.7), 0], [s * (2.75 + i * 1.7), 0.7]]);
  }, -Math.PI / 2);
}
/** Big enough to be seen from the far end of the deck. */
const CASE = 1.7;
/** A cross on a flat case. */
export function healthCase(pen: Pen): void {
  pen.at(0, 0, 0, () => {
    pen.ink('main', 0.3);
    pen.box(1.1, 0.8, 0.5, 0, 0, 0, { bevel: 0.12 });
    pen.ink('main', -0.4);
    pen.box(0.5, 0.14, 0.14, 0, 0.8, 0);
  }, 0, 0, 0, CASE);
}
export function healthCross(pen: Pen): void {
  pen.ink('lamp');
  for (const s of [0, Math.PI]) pen.at(0, 0.4 * CASE, 0, () => pen.one(() => { pen.box(0.5, 0.17, 0.03, 0, -0.085, 0.27, { skip: 'z' }); pen.box(0.17, 0.5, 0.03, 0, -0.25, 0.27, { skip: 'z' }); }), s, 0, 0, CASE);
}
