// Both trains, carriage by carriage. Each is drawn round its own middle with the roof of an ordinary one at 0, so that it can leave the
// rails in one piece. Lengths and heights are those of content/sprints/skycity.express.ts: what is drawn here is what is run on.
import { CARS, MARKS, OTHERS, TRAIN } from '../../../game/content/sprints/skycity.express';
import { arrows, container } from '../../kits/industrial';
import type { Pen } from '../../kits/pen';
import { cable, plating } from '../../kits/shapes';
import { CLEAR } from '../../kits/skycity/deck';
import { wallrun } from '../../kits/skycity/run';
import type { V2 } from '../../kits/types';

type Rnd = () => number;
type Draw = (pen: Pen) => void;
type Span = readonly [from: number, to: number];
const { half: HALF, foot: FOOT, low: LOW, high: HIGH } = TRAIN, WIDE = HALF * 2;
/** Height of the rails. */
export const RAILS = -7.5;
const middle = ([from, to]: Span): number => (from + to) / 2;

/** Drawn where it stands along x, and moved so that its middle is at 0. */
const about = (span: Span, draw: Draw): Draw => (pen) => pen.at(-middle(span), 0, 0, () => draw(pen));
/** What is printed on both flanks: +z out of the wall, x along it. The second time round it runs the other way. */
const flanks = (pen: Pen, [from, to]: Span, draw: (length: number) => void, z = HALF): void => { for (const k of [1, -1]) pen.at((from + to) / 2, 0, k * z, () => draw(to - from), k > 0 ? 0 : Math.PI); };

/** Wheels, and a coupling that reaches half way to the next carriage. */
function bogies(pen: Pen, [from, to]: Span): void {
  for (const x of [from + 3.4, to - 3.4]) {
    pen.ink('main', -0.42);
    pen.box(5.4, 1, 6.6, x, FOOT - 0.9, 0, { skip: 'Y' });
    for (const dx of [-1.6, 1.6]) for (const k of [1, -1]) pen.at(x + dx, FOOT - 0.75, k * 3.35, () => { pen.ink('main', -0.3); pen.lathe([[0.75, -0.2], [0.75, 0.2]], 12); pen.ink('main', 0.2); pen.lathe([[0.3, 0.2], [0.3, 0.26]], 8); }, 0, Math.PI / 2);
  }
  pen.ink('main', -0.4);
  for (const [x, l] of [[from - 1, 2.2], [to + 1, 2.2]]) { pen.box(l, 0.5, 0.7, x, FOOT + 0.5, 0); pen.box(0.5, 0.9, 1.3, x + Math.sign(x - middle([from, to])) * 0.8, FOOT + 0.3, 0, { bevel: 0.1 }); }
}

/** Plates to run on, darker and lighter in turn, with the two ends marked: there is nothing beyond them. */
function roof(pen: Pen, [from, to]: Span, y: number, value: number, wide = WIDE, ends: 'both' | 'rear' | 'front' | '' = 'both'): void {
  const n = Math.max(1, Math.round((to - from) / 2.8)), l = (to - from) / n, w = wide / 2;
  for (let i = 0; i < n; i++) {
    const x = from + l * i;
    pen.ink('main', value - (i % 2 ? 0 : 0.08));
    pen.quad([x, y + 0.012, w], [x + l, y + 0.012, w], [x + l, y + 0.012, -w], [x, y + 0.012, -w]);
  }
  const hazard = pen.atlas.cell('hazard'), m = Math.round(wide / 2.4);
  pen.ink('accent', 0.2);
  for (const [x, on] of [[from, ends === 'both' || ends === 'rear'], [to - 0.8, ends === 'both' || ends === 'front']] as const) if (on) pen.at(x + 0.4, y + 0.03, 0, () => pen.one(() => { for (let i = 0; i < m; i++) { const a = -w + (wide * i) / m, b = a + wide / m; pen.quad([a, 0, 0.4], [b, 0, 0.4], [b, 0, -0.4], [a, 0, -0.4], hazard); } }), Math.PI / 2);
}
/** Arrows on a level roof, all towards the engine. */
const onwards = (pen: Pen, [from, to]: Span, y: number): void => pen.at(middle([from, to]), 0, 0, () => arrows(pen, 5, to - from, y + 0.02, false, 7), -Math.PI / 2);

/** Gold on thin posts: it says where the roof ends and hides nothing. */
function handrail(pen: Pen, [from, to]: Span, y: number, middleZ = 0): void {
  const n = Math.max(1, Math.round((to - from) / 2.6)), l = to - from;
  for (const k of [1, -1]) {
    const z = middleZ + k * (HALF - 0.12);
    pen.ink('main', -0.4);
    pen.one(() => { for (let i = 0; i <= n; i++) pen.box(0.1, 0.9, 0.1, from + 0.06 + ((l - 0.12) * i) / n, y, z, { skip: 'yY' }); });
    pen.ink('accent', 0.32);
    pen.box(l, 0.13, 0.15, (from + to) / 2, y + 0.78, z);
  }
}

/** A closed body: a skirt, a band along it, and plates or windows above that. */
function body(pen: Pen, span: Span, top: number, rnd: Rnd, o: { ink: 'main' | 'accent'; value: number; band: 'main' | 'accent'; lit?: boolean }): void {
  const [from, to] = span, l = to - from, tall = top - FOOT;
  pen.ink(o.ink, o.value);
  pen.box(l, tall, WIDE, (from + to) / 2, FOOT, 0, { skip: 'yY' });
  flanks(pen, span, () => {
    pen.ink('main', -0.42);
    pen.quad([-l / 2, FOOT, 0.02], [l / 2, FOOT, 0.02], [l / 2, FOOT + 0.9, 0.02], [-l / 2, FOOT + 0.9, 0.02]);
    pen.ink(o.band, o.band === 'accent' ? 0.24 : 0.36);
    pen.box(l, 0.34, 0.1, 0, FOOT + 0.95, 0.04, { skip: 'z' });
    pen.box(l, 0.3, 0.14, 0, top - 0.34, 0.05, { skip: 'z' });
    if (tall < 4) return;
    const n = Math.round(l / 3);
    for (let i = 0; i < n; i++) {
      const x = -l / 2 + (l * (i + 0.5)) / n, high = 1.5, y = top - 2.5;
      pen.ink('main', -0.5);
      pen.box(2.3, high + 0.3, 0.08, x, y - 0.15, 0.02, { skip: 'z' });
      if (o.lit || rnd() < 0.5) { pen.ink('lamp'); pen.box(1.9, high, 0.06, x, y, 0.07, { skip: 'z' }); } else pen.quad([x - 0.95, y, 0.07], [x + 0.95, y, 0.07], [x + 0.95, y + high, 0.07], [x - 0.95, y + high, 0.07], pen.atlas.cell('glazing'));
    }
  });
  // The ends: a dark door between two buffers
  for (const [x, turn] of [[from, -Math.PI / 2], [to, Math.PI / 2]]) pen.at(x, 0, 0, () => {
    pen.ink('main', -0.46);
    pen.box(1.8, Math.min(3, tall - 1.2), 0.08, 0, FOOT + 1, 0.03, { skip: 'z' });
    pen.ink('accent', 0.1);
    for (const k of [1, -1]) pen.at(k * 3, FOOT + 0.8, 0, () => pen.lathe([[0.28, 0], [0.28, 0.7], [0.6, 0.72], [0.6, 0.95]], 10), 0, Math.PI / 2);
  }, turn);
}

/** Its outline seen from the side, as wide as the train. */
const wedge = (pen: Pen, outline: readonly V2[], half: number = HALF): void => pen.slab(outline, -half, half, true);
/** The upper side of a slope along x: treads across it, and arrows that point to the engine. */
function slopes(pen: Pen, [x0, y0]: V2, [x1, y1]: V2, wide: number): void {
  const long = Math.hypot(x1 - x0, y1 - y0);
  pen.at((x0 + x1) / 2, (y0 + y1) / 2, 0, () => {
    pen.ink('main', -0.2);
    pen.quad([-wide / 2, 0.02, long / 2], [wide / 2, 0.02, long / 2], [wide / 2, 0.02, -long / 2], [-wide / 2, 0.02, -long / 2]);
    pen.ink('main', -0.44);
    for (let z = -long / 2 + 0.8; z < long / 2; z += 1.2) pen.box(wide - 0.4, 0.04, 0.12, 0, 0.02, z, { skip: 'y' });
    arrows(pen, wide * 0.6, long, 0.05, false, 4);
  }, -Math.PI / 2, Math.atan2(y1 - y0, x1 - x0));
}

// ---------- the train you start on ----------

const tail = (rnd: Rnd): Draw => about(CARS.tail, (pen) => {
  const [from, to] = CARS.tail;
  body(pen, CARS.tail, 0, rnd, { ink: 'main', value: 0.24, band: 'accent' }); bogies(pen, CARS.tail);
  roof(pen, CARS.tail, 0, -0.16); onwards(pen, [from + 4, to - 1], 0); handrail(pen, CARS.tail, 0);
  // The board at the very back, with two red lamps nobody has replaced
  pen.ink('accent', 0.1); pen.box(0.5, 1.6, WIDE, from + 0.3, 0, 0, { bevel: 0.1 });
});

/** `k`: which side the first box stands on. */
const boxes = (rnd: Rnd, k: number): Draw => about(CARS.boxes, (pen) => {
  body(pen, CARS.boxes, 0, rnd, { ink: 'accent', value: -0.06, band: 'main' }); bogies(pen, CARS.boxes);
  roof(pen, CARS.boxes, 0, -0.2); handrail(pen, CARS.boxes, 0);
  const box = container(CLEAR);
  MARKS.loads.forEach(([from, to], i) => pen.at((from + to) / 2, 0, (i ? -1 : 1) * k * 2.35, () => box(pen, { w: to - from, h: 2.7, d: 4.3, rnd, atlas: pen.atlas, occupied: () => false })));
});

/** Two air ducts across the roof, striped, on stubs at the edges: room to slide under and no more. */
const ducts = (rnd: Rnd): Draw => about(CARS.ducts, (pen) => {
  body(pen, CARS.ducts, 0, rnd, { ink: 'main', value: 0.24, band: 'accent' }); bogies(pen, CARS.ducts);
  roof(pen, CARS.ducts, 0, -0.18); handrail(pen, CARS.ducts, 0);
  for (const x of MARKS.ducts) duct(pen, x);
});
/** Striped, and with chevrons on it that point down at the gap: what to do about it has to be plain from as far as it is seen. */
function duct(pen: Pen, x: number): void {
  const r = 0.85, lie = (z: number, draw: () => void): void => pen.at(x, 1.25 + r, z, draw, 0, Math.PI / 2);
  pen.ink('main', -0.16); lie(-HALF, () => pen.lathe([[r, 0], [r, WIDE]], 14));
  for (let z = -HALF + 0.5; z < HALF - 0.5; z += 1.7) { pen.ink('accent', 0.34); lie(z, () => pen.lathe([[r + 0.05, 0], [r + 0.05, 0.75]], 14)); }
  pen.ink('main', -0.4); for (const k of [1, -1]) pen.box(1.2, 1.5, 0.5, x, 0, k * (HALF - 0.3), { skip: 'y' });
  pen.at(x - r - 0.12, 1.3, 0, () => {
    pen.ink('main', -0.5); pen.quad([-1.9, -0.1, 0], [1.9, -0.1, 0], [1.9, 1.75, 0], [-1.9, 1.75, 0]);
    pen.ink('lamp'); for (const k of [-1.2, 0, 1.2]) pen.shape([[k - 0.5, 1.45], [k, 0.95], [k + 0.5, 1.45], [k + 0.5, 0.8], [k, 0.25], [k - 0.5, 0.8]], 0.03);
  }, -Math.PI / 2);
}

const flat = (rnd: Rnd): Draw => about(CARS.flat, (pen) => {
  const [from, to] = CARS.flat;
  body(pen, CARS.flat, LOW, rnd, { ink: 'main', value: -0.24, band: 'accent' }); bogies(pen, CARS.flat);
  roof(pen, CARS.flat, LOW, -0.3); onwards(pen, [from + 1, to - 1], LOW); handrail(pen, CARS.flat, LOW);
});

/** All ribs and panes: you run through the inside of it, and see everything that goes on outside. */
const glass = (rnd: Rnd): Draw => about(CARS.glass, (pen) => {
  const span = CARS.glass, [from, to] = span, l = to - from, top = LOW + 4.7, n = PANES.length;
  body(pen, span, LOW, rnd, { ink: 'main', value: 0.24, band: 'accent' }); bogies(pen, span);
  roof(pen, span, LOW, -0.24); onwards(pen, [from + 1, to - 1], LOW);
  for (let i = 0; i <= n; i++) {
    const x = from + 0.2 + ((l - 0.4) * i) / n, end = i === 0 || i === n;
    pen.ink(end ? 'accent' : 'main', end ? 0.2 : 0.34);
    for (const k of [1, -1]) pen.box(end ? 0.7 : 0.36, 4.7, 0.36, x, LOW, k * (HALF - 0.18), { skip: 'yY' });
    pen.box(end ? 0.7 : 0.36, 0.42, WIDE, x, top - 0.16, 0);
  }
  for (const k of [1, -1]) {
    pen.ink('main', 0.3);
    pen.box(l, 1, 0.3, (from + to) / 2, LOW, k * (HALF - 0.18), { skip: 'y' });
    for (const z of [HALF - 0.2, 1.6]) pen.box(l, 0.3, 0.3, (from + to) / 2, top, k * z);
    pen.ink('lamp');
    pen.box(l - 1, 0.07, 0.22, (from + to) / 2, top - 0.24, k * 3.3, { skip: 'Y' });
  }
});
/** How many panes there are along the glass carriage, and the middle of each. */
export const PANES = Array.from({ length: 8 }, (_, i) => CARS.glass[0] + 0.2 + ((CARS.glass[1] - CARS.glass[0] - 0.4) * (i + 0.5)) / 8);
/** Light on the panes of both sides: that is all there is to see of glass, until it breaks. */
export const pane: Draw = (pen) => {
  pen.ink('main', 0.5);
  for (const k of [1, -1]) for (const [o, t] of [[-0.95, 0.24], [-0.4, 0.1], [0.1, 0.05]]) {
    const z = k * (HALF - 0.1), q: [number, number, number][] = [[o, LOW + 1.1, z], [o + t, LOW + 1.1, z], [o + t + 1.1, LOW + 4.2, z], [o + 1.1, LOW + 4.2, z]];
    pen.quad(q[0], q[1], q[2], q[3]); pen.quad(q[1], q[0], q[3], q[2]);
  }
};

const tank = (): Draw => about(CARS.tank, (pen) => {
  const [from, to] = CARS.tank, [low, high] = MARKS.tank, r = 2.7, y = -3.35;
  bogies(pen, CARS.tank);
  pen.ink('main', -0.4);
  pen.box(to - from, 1, 7, (from + to) / 2, FOOT - 0.1, 0);
  pen.ink('main', -0.12);
  pen.box(high - from, LOW - FOOT, WIDE, (from + high) / 2, FOOT, 0, { skip: 'yY' });
  roof(pen, [from, high], LOW, -0.3, WIDE, 'rear'); handrail(pen, [from, high], LOW);
  pen.ink('main', -0.1);
  wedge(pen, [[low, LOW], [high, LOW], [high, 0]], HALF - 0.4);
  slopes(pen, [low, LOW], [high, 0], WIDE - 0.8);
  for (const [a, b] of [[high + 0.1, high + 6.4], [high + 6.7, to]]) pen.at(a, y, 0, () => {
    const l = b - a;
    pen.ink('main', 0.3); pen.lathe([[1.6, 0], [2.4, 0.35], [r, 1], [r, l - 1], [2.4, l - 0.35], [1.6, l]], 20);
    pen.ink('accent', 0.16); for (const x of [1.1, l - 1.5]) pen.lathe([[r + 0.06, x], [r + 0.06, x + 0.4]], 20);
  }, 0, 0, -Math.PI / 2);
  // The way along the top of them, as wide as the train
  pen.ink('main', -0.34); pen.box(to - high, 0.3, WIDE, (high + to) / 2, -0.3, 0);
  for (let x = high + 1; x < to; x += 2.8) for (const k of [1, -1]) pen.bar([x, -0.3, k * 4.1], [x, y + 0.6, k * 2.4], 0.2);
  roof(pen, [high, to], 0, -0.26, WIDE, 'front'); onwards(pen, [high, to - 1], 0); handrail(pen, [high, to], 0);
});

/** Two girders on wheels, and a billboard on side `s` that is all there is to run on. */
const frame = (rnd: Rnd, s: number): Draw => about(CARS.frame, (pen) => {
  const [from, to] = CARS.frame, [a, b] = MARKS.wall, l = to - from, x = (from + to) / 2, z = s * 2.6;
  bogies(pen, CARS.frame);
  for (const k of [1, -1]) {
    pen.ink('main', -0.34); pen.box(l - 1, 1.1, 0.7, x, FOOT, k * 3.6);
    pen.ink('accent', 0.24); pen.box(l - 1, 0.16, 0.8, x, FOOT + 1.1, k * 3.6);
  }
  pen.ink('main', -0.42);
  for (let i = 0; i <= 6; i++) pen.box(0.4, 0.5, 7.2, from + 1 + ((l - 2) * i) / 6, FOOT + 0.3, 0);
  for (let i = 0; i <= 4; i++) { const at = from + 1.5 + ((l - 3) * i) / 4; pen.bar([at, FOOT + 1, s * 3.6], [at, -1.4, z], 0.34); pen.bar([at, FOOT + 1, -s * 1], [at, -1.8, z], 0.2); }
  pen.at((a + b) / 2, -2, z, () => wallrun(pen, { w: 0.8, h: 9, d: b - a, rnd, atlas: pen.atlas, occupied: () => false }), Math.PI / 2);
});

const steps = (rnd: Rnd): Draw => about(CARS.steps, (pen) => {
  const [from, to] = CARS.steps, [foot, head] = MARKS.steps;
  body(pen, CARS.steps, 0, rnd, { ink: 'main', value: 0.2, band: 'accent' }); bogies(pen, CARS.steps);
  roof(pen, [from, foot], 0, -0.18, WIDE, 'rear'); handrail(pen, CARS.steps, 0);
  pen.ink('accent', -0.04);
  wedge(pen, [[foot, 0], [head, 0], [head, HIGH]], HALF - 0.4);
  pen.box(to - head, HIGH, WIDE, (head + to) / 2, 0, 0, { bevel: 0.12 });
  slopes(pen, [foot, 0], [head, HIGH], WIDE - 0.8);
  roof(pen, [head, to], HIGH, -0.18, WIDE, 'front');
});

/** The highest one: three boxes on top of each other, and a long slide down from there. */
const stack = (rnd: Rnd): Draw => about(CARS.stack, (pen) => {
  const [from, to] = CARS.stack, [down, brink] = MARKS.stack, tall = (HIGH - FOOT) / 3, box = container(CLEAR);
  bogies(pen, CARS.stack);
  for (let y = 0; y < 3; y++) for (const k of [1, -1]) pen.at((from + brink) / 2, FOOT + y * tall, k * HALF / 2, () => box(pen, { w: brink - from - 0.04, h: tall - 0.02, d: HALF - 0.04, rnd, atlas: pen.atlas, occupied: () => false }));
  roof(pen, [from, brink], HIGH, -0.2, WIDE, 'rear'); onwards(pen, [from + 2, brink], HIGH); handrail(pen, [from, brink], HIGH);
  body(pen, [brink, to], 0, rnd, { ink: 'main', value: -0.2, band: 'accent' });
  pen.ink('accent', 0.02);
  wedge(pen, [[brink, 0], [down, 0], [brink, HIGH]], HALF - 0.4);
  slopes(pen, [brink, HIGH], [down, 0], WIDE - 0.8);
  roof(pen, [down, to], 0, -0.2, WIDE, 'front'); handrail(pen, [brink, to], 0);
});

/** A nose that slopes down to the rails in front of `x`, with a dark window across it and a lamp on each side. */
function nose(pen: Pen, x: number, ink: 'main' | 'accent', value: number): void {
  const long = 4.6, line: V2[] = [[x, FOOT - 0.7], [x + long, FOOT - 0.7], [x + long, FOOT + 1.4], [x + long * 0.55, -1.9], [x, -0.05]];
  pen.ink(ink, value); wedge(pen, line, HALF - 0.25);
  pen.ink('main', -0.5);
  pen.quad([x + long * 0.55 + 0.06, -1.95, 3.4], [x + long * 0.55 + 0.06, -1.95, -3.4], [x + 0.35, -0.2, -3.4], [x + 0.35, -0.2, 3.4]);
  pen.ink('accent', 0.34);
  pen.box(0.3, 1.6, WIDE - 0.2, x + long, FOOT - 0.5, 0, { bevel: 0.1 });
  pen.ink('lamp');
  for (const k of [1, -1]) pen.at(x + long * 0.8, FOOT + 2.2, k * 3, () => pen.lathe([[0.55, 0], [0.55, 0.5]], 12), 0, 0, -Math.PI / 2);
}

const engine = (rnd: Rnd): Draw => about(CARS.engine, (pen) => {
  const [from, to] = CARS.engine;
  body(pen, CARS.engine, 0, rnd, { ink: 'accent', value: 0.06, band: 'main' }); bogies(pen, CARS.engine);
  roof(pen, CARS.engine, 0, -0.18); onwards(pen, [from + 1, to - 1], 0);
  nose(pen, to, 'accent', 0.06);
  handrail(pen, CARS.engine, 0); pen.ink('accent', 0.32); pen.box(0.15, 0.13, WIDE, to - 0.12, 0.78, 0);
  pen.ink('main', -0.4); for (let z = -3; z <= 3; z += 1.5) pen.box(0.1, 0.8, 0.1, to - 0.12, 0, z, { skip: 'yY' });
  // Louvres along the edges, too low to trip over
  pen.ink('main', -0.4);
  for (const k of [1, -1]) for (let x = from + 2; x < to - 1; x += 1.1) pen.box(0.5, 0.12, 1, x, 0.02, k * 3.6, { skip: 'y' });
});

// ---------- the second train ----------

/** Posts and wires: it catches whoever flies too far, and all that goes on behind it can be seen. */
function net(pen: Pen, [from, to]: Span, z: number): void {
  const n = 7, l = to - from, x = (from + to) / 2;
  pen.ink('main', -0.36);
  pen.one(() => { for (let i = 0; i <= n; i++) pen.box(0.16, 10, 0.16, from + (l * i) / n, 0, z, { skip: 'y' }); });
  for (const y of [2.4, 4.2, 6, 7.8]) pen.box(l, 0.05, 0.05, x, y, z, { skip: 'xX' });
  pen.ink('accent', 0.3); pen.box(l, 0.2, 0.24, x, 9.9, z);
}

/** Night blue with every window lit, so that nobody takes it for the first one. */
const other = (i: number, rnd: Rnd, s: number): Draw => about(OTHERS[i], (pen) => {
  const span = OTHERS[i], [from, to] = span;
  body(pen, span, 0, rnd, { ink: 'main', value: -0.3, band: 'main', lit: true }); bogies(pen, span);
  roof(pen, span, 0, -0.24); onwards(pen, [from + 1, i === 3 ? MARKS.pipe - 2 : to - (i === 4 ? 8 : 1)], 0); handrail(pen, span, 0);
  if (i === 1) {
    const x = MARKS.beam;
    pen.ink('main', -0.3); for (const k of [1, -1]) pen.box(1.2, 4.3, 1.2, x, 0, k * (HALF - 0.6), { skip: 'yY' });
    pen.ink('main', -0.22); pen.box(1.4, 2.2, WIDE, x, 4.3, 0, { bevel: 0.12 });
    pen.ink('main', 0.06); for (const k of [-3, -1, 1, 3]) pen.box(0.1, 0.9, 1.7, x - 0.72, 4.95, k * 1.1, { skip: 'X' });
    net(pen, MARKS.net, s * 4.4);
    pen.at(x - 0.73, 4.3, 0, () => { for (const y of [0.1, 1.72]) for (let a = -HALF + 0.2; a < HALF - 0.4; a += 2.15) pen.quad([a, y, 0], [a + 2.15, y, 0], [a + 2.15, y + 0.38, 0], [a, y + 0.38, 0], pen.atlas.cell('hazard')); }, -Math.PI / 2);
    pen.ink('main', -0.4); for (const k of [1, -1]) cable(pen, [x, 6.4, k * 3.8], [to - 2, 0.9, k * 4.3], 0.3, 0.07, 5);
  }
  if (i === 3) duct(pen, MARKS.pipe);
  if (i < 4) return;
  const { gate } = MARKS;
  // The bulkhead with the gate in it
  pen.ink('main', -0.2); for (const k of [1, -1]) pen.box(3, 8, 1.5, gate, 0, k * 3.75, { bevel: 0.12 });
  pen.box(2, 8, WIDE, gate + 3, 0, 0, { bevel: 0.12 });
  pen.ink('accent', 0.2); pen.box(3.6, 0.6, WIDE + 0.5, gate + 1.8, 8, 0, { bevel: 0.12 });
  pen.at(gate + 2, 0, 0, () => { pen.at(0, 4.9, -0.02, () => plating(pen, 6, 3, [3], () => 'hazard', rnd, 2)); }, -Math.PI / 2);
  nose(pen, to, 'main', -0.24);
});

/** The first train in the order of `CARS`, then the second one. `s` is the side of the second track, and of the wall, `k` the side of the first box. */
export const carriages = (rnd: Rnd, s: number, k: number): { draw: Draw; at: number }[] => [
  ...[tail(rnd), boxes(rnd, k), ducts(rnd), flat(rnd), glass(rnd), tank(), frame(rnd, s), steps(rnd), stack(rnd), engine(rnd)].map((draw, i) => ({ draw, at: middle(Object.values(CARS)[i]) })),
  ...OTHERS.map((span, i) => ({ draw: other(i, rnd, s), at: middle(span) })),
];

/** Green, and only green: down both sides of the gate and an arrow over it. */
export function gateLights(pen: Pen, z: number): void {
  pen.ink('lamp');
  for (const k of [1, -1]) pen.box(0.12, 6.6, 0.5, MARKS.gate - 1.6, 0.6, z + k * 3.6, { skip: 'X' });
  pen.at(MARKS.gate + 1.9, 6.5, z, () => pen.shape([[-1.6, 1.1], [0, -0.5], [1.6, 1.1], [1.6, 0.2], [0, -1.4], [-1.6, 0.2]]), -Math.PI / 2);
}
