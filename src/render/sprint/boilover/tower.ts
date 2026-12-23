// The tower and everything on it that is run on. Heights as in content/sprints/refinery.boilover.ts: from its foot.
import * as THREE from 'three';
import type { PieceDef } from '../../../game/core/types';
import { createSeededRandom } from '../../../game/random';
import { DECK, HEAD, TOWER } from '../../../game/content/sprints/refinery.boilover';
import { arrows, bandOf, runBand, runSides } from '../../kits/industrial';
import { Pen } from '../../kits/pen';
import { between, Brush, cap, clump, curve, hoop, limb, onShell, overgrow, section, sectionAt, shell, taper, type Rnd, type Section } from '../../kits/refinery/growth';
import { cable, plating, sides } from '../../kits/shapes';
import type { Look, V2, V3 } from '../../kits/types';

/** Half of the tower, how square it is, and how thick its shell looks in a doorway. */
const HALF = 11, EX = 7, THICK = 0.9;
const STILL = new THREE.Matrix4();
const tank = (rnd: Rnd) => (): string => `tank${Math.floor(rnd() * 4)}`;
const DOORS = [
  { sill: DECK.door, high: 5.5, half: 3, turn: (3 * Math.PI) / 2 },
  { sill: DECK.balcony, high: 7, half: 5, turn: Math.PI / 2 },
] as const;

// ---------- what is run on ----------

/** Draws something upright as if the sun shone straight on it: in the shade of the tower pale paint would print nearly black, and the way must not. */
function lit(pen: Pen, draw: (own: Pen) => void): void {
  const own = new Pen(pen.atlas);
  draw(own);
  for (const { n } of own.buckets.values()) for (let i = 0; i < n.length; i += 3) { n[i] = n[i + 2] = 0; n[i + 1] = 1; }
  pen.stamp(own, STILL);
}

/** The stretch of wall to run along: a dark plate with the same bright band as everywhere else in the game. */
export const runway: Look = (pen, { w, h, d, rnd }) => {
  // High up: that is where the eyes are of somebody who has just jumped at it.
  const band = bandOf(h, 0.8);
  pen.ink('main', -0.02);
  sides(pen, w, d, (l) => pen.quad([-l / 2, 0, 0], [l / 2, 0, 0], [l / 2, h, 0], [-l / 2, h, 0]));
  lit(pen, (own) => runSides(own, w, d, (l, side) => runBand(own, l, band, rnd, 'accent', side)));
};

/** Pale all over with a black kerb, so that the way is the clearest thing in every picture. The plates on it are the arena's floor paint: `paintDeck`. */
export const catwalk: Look = (pen, { w, h, d }) => {
  pen.ink('ground', 0.12);
  pen.quad([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]);
  sides(pen, w, d, (l) => {
    pen.ink('main', -0.5); pen.box(l, 0.05, 0.16, 0, h, -0.08, { skip: 'yzxX' });
    pen.ink('main', -0.36); pen.quad([-l / 2, 0, 0], [l / 2, 0, 0], [l / 2, h - 0.34, 0], [-l / 2, h - 0.34, 0]);
  });
  lit(pen, (own) => { own.ink('accent', 0.4); sides(own, w, d, (l) => own.quad([-l / 2, h - 0.34, 0], [l / 2, h - 0.34, 0], [l / 2, h, 0], [-l / 2, h, 0])); });
  pen.ink('main', -0.3);
  pen.quad([-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2]);
  under(pen, w, d);
};
function under(pen: Pen, w: number, d: number): void {
  const long = w >= d, L = long ? w : d, W = long ? d : w;
  pen.at(0, 0, 0, () => {
    pen.ink('main', -0.3);
    for (const z of [-W * 0.32, W * 0.32]) pen.box(L, 0.5, 0.3, 0, -0.5, z, { skip: 'YxX' });
    pen.ink('main', -0.12);
    pen.tube([[-L / 2, -0.4, 0.3], [L / 2, -0.4, 0.3]], 0.3, 7);
  }, long ? 0 : Math.PI / 2);
}

/** The same going up, with treads and the arrows of a wall-run. */
export const climb: Look = (pen, box) => {
  const { w, h, d } = box;
  catwalk(pen, box);
  pen.ink('main', -0.34);
  for (let z = -d / 2 + 0.8; z < d / 2; z += 1.4) pen.box(w - 0.9, 0.04, 0.1, 0, h, z, { skip: 'y' });
  arrows(pen, w * 0.62, d, h + 0.05, false, 3.6);
};

export const handrail: Look = (pen, { w, h, d }) => {
  const long = w >= d, L = long ? w : d, n = Math.max(1, Math.round(L / 2.4));
  pen.at(0, 0, 0, () => {
    pen.ink('main', -0.44);
    pen.one(() => { for (let i = 0; i <= n; i++) pen.box(0.1, h, 0.1, -L / 2 + 0.05 + ((L - 0.1) * i) / n, 0, 0, { skip: 'yY' }); });
    pen.box(L, 0.08, 0.08, 0, h * 0.5, 0, { skip: 'xX' });
    pen.ink('accent', 0.3);
    pen.box(L, 0.13, 0.14, 0, h - 0.13, 0, {});
  }, long ? 0 : Math.PI / 2);
};

/** A burst main across the way, striped, with just enough room under it. */
export const main: Look = (pen, { w, d, rnd }) => {
  const r = w / 2, lie = (z: number, draw: () => void): void => pen.at(0, r, z, draw, 0, Math.PI / 2);
  pen.ink('main', -0.42);
  lie(-d / 2, () => pen.lathe([[r, 0], [r, d]], 16, false));
  for (let z = -d / 2 + 0.5; z < d / 2 - 0.4; z += 1.7) { pen.ink('accent', 0.5); lie(z, () => pen.lathe([[r + 0.05, 0], [r + 0.05, 0.62]], 16, false)); }
  pen.ink('main', -0.34);
  for (const z of [-d / 2, -d * 0.18, d * 0.2, d / 2 - 0.35]) lie(z, () => pen.lathe([[r + 0.14, 0], [r + 0.14, 0.35]], 16));
  // What still runs out of the crack. It dries before it reaches the floor: light on a floor means that it burns.
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const z = between(rnd, -0.42, 0.42) * d, long = between(rnd, 0.3, 0.75), t = between(rnd, 0.06, 0.16);
    pen.ink('lamp');
    pen.at(s * (r + 0.03), r * 0.75, z, () => pen.shape([[-t, 0], [t, 0], [t * 0.6, -long], [0, -long - 0.2], [-t * 0.6, -long]]), (s * Math.PI) / 2);
  }
};

/** The wall of the inner tank, straight ahead of whoever comes in: dark, so that the arrows on it are all there is to see. */
export const vessel: Look = (pen, { w, h, d, rnd }) => {
  // Only the side towards the shaft: the others are inside the shell of the tower, and its corners would stick out of that.
  pen.at(-w / 2, 0, 0, () => {
    plating(pen, d, h - 0.5, Array(12).fill(3), tank(rnd), rnd, 5, 5);
    pen.ink('main', -0.4);
    for (let y = 3; y < h - 1; y += 3) pen.box(d, 0.3, 0.16, 0, y, 0.05, { skip: 'z' });
    pen.ink('accent', 0.34);
    pen.box(d + 0.1, 0.5, 0.2, 0, h - 0.5, 0, { skip: 'zxX' });
  }, -Math.PI / 2);
  // On top it is a piece of the way like any other.
  pen.ink('ground', 0.12);
  pen.quad([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]);
};

// ---------- the shell ----------

/** Its outline from one angle to another, going round the way `shell` wants it. */
const arc = (from: number, to: number, a = HALF): Section[] => { const n = Math.max(2, Math.round((to - from) / 0.2)); return Array.from({ length: n + 1 }, (_, i) => sectionAt(a, a, from + ((to - from) * i) / n, EX)); };
const inwards = (s: readonly Section[]): Section[] => [...s].reverse().map(({ x, z, lx, lz }) => ({ x, z, lx: -lx, lz: -lz }));

/** Paint for each of its four faces, going round from +z: the sunny ones darker, so that all of it prints as one dark shape against the sky. */
const DARK = [0.08, 0.2, -0.33, -0.4];
/** `ring` cut where its faces meet, each piece with its paint. */
function* faces(from: number, to: number): Generator<[number, number, number]> {
  for (let a = from; a < to - 1e-6;) { const n = Math.floor((a + Math.PI / 4 + 1e-6) / (Math.PI / 2)), b = Math.min(to, (n + 0.5) * (Math.PI / 2)); yield [a, b, DARK[((n % 4) + 4) % 4]]; a = b; }
}

/** Tier on tier, hollow, with two doors. `b` stands at the foot of the tower. It throws no shadow: that would lie on half of the way round it. */
export function* towerShell(b: Brush, rnd: Rnd): Generator<void> {
  const low = TOWER.floor, high = DECK.top - 0.8, cuts = new Set([low, high, ...DOORS.flatMap((d) => [d.sill, d.sill + d.high])]);
  for (let y = low + 4.6; y < high - 2; y += 4.6) if ([...cuts].every((c) => Math.abs(c - y) > 1.5)) cuts.add(y);
  const ys = [...cuts].sort((p, q) => p - q);
  for (let i = 0; i + 1 < ys.length; i++) {
    const [y0, y1] = [ys[i], ys[i + 1]], door = DOORS.find((d) => y0 >= d.sill - 0.01 && y1 <= d.sill + d.high + 0.01), gap = door ? Math.atan(door.half / HALF) : 0;
    const [from, to] = door ? [door.turn + gap, door.turn - gap + Math.PI * 2] : [0, Math.PI * 2], ring = arc(from, to);
    for (const [a0, a1, tone] of faces(from, to)) shell(b, arc(a0, a1), [[0, y0], [0, y1]], { value: Math.min(tone, y0 < DECK.balcony ? 1 : -0.16) + (i % 2 ? 0.03 : -0.03) });
    shell(b, inwards(ring), [[-THICK, y0], [-THICK, y1]].map(([o, y]) => [-o, y] as V2), { value: -0.3 });
    if (!door) {
      // Every third hoop is pale: a rim of light that says how high this is.
      hoop(b, ring, y0 + 0.1, 0.3, 0.14, i % 3 ? -0.5 : 0.5, i % 3 ? 'main' : 'accent');
      hoop(b, inwards(arc(0, Math.PI * 2, HALF - THICK)), y0 + 0.55, 0.13, 0.05, 0, 'lamp');
    }
    yield;
  }
  for (const d of DOORS) frame(b, d);
  yield;
  // Lit slots, higher and higher, inside and out: they tell how big it is and how fast you climb.
  b.draw((pen) => {
    pen.ink('lamp');
    for (let y = low + 6, i = 0; y < high - 2; y += 4.6, i++) for (let side = 0; side < 4; side++) {
      const x = ((i * 3 + side * 2) % 5) * 1.5 - 3;
      if (DOORS.some((d) => y > d.sill - 2 && y < d.sill + d.high + 1)) continue;
      pen.at(0, y, 0, () => { for (const k of [0, 1]) { pen.box(0.7, 1.1, 0.1, x + k * 1.1, 0, HALF + 0.02, { skip: 'z' }); pen.box(0.5, 0.8, 0.06, x + k * 1.1, 0, HALF - THICK - 0.05, { skip: 'Z' }); } }, (side * Math.PI) / 2);
    }
    // Risers up its corners, thick as a man is tall. The thin one catches the sun: it is the edge of the tower against the sky.
    for (let k = 0; k < 4; k++) pen.at(0, 0, 0, () => {
      for (const [x, r, ink, v] of [[8.6, 0.5, 'main', -0.36], [7.5, 0.3, 'accent', 0.4]] as const) {
        pen.at(x, low, HALF - 0.1, () => { pen.ink(ink, v); pen.lathe([[r, 0], [r, high - low - 1]], 9, false); pen.ink('main', -0.5); for (let y = 3; y < high - low; y += 6.4) pen.lathe([[r + 0.1, y], [r + 0.1, y + 0.4]], 9); });
      }
    }, (k * Math.PI) / 2);
  });
  yield;
  overgrow(b, onShell(HALF, HALF, high, EX), -44, 44, high - 1, 2.6, rnd, 0.4, 1.8);
  yield;
}

/** Hazard stripes round a doorway, and its thickness. */
function frame(b: Brush, { sill, high, half, turn }: (typeof DOORS)[number]): void {
  b.at(0, sill, 0, turn).draw((pen) => {
    const z = HALF + 0.12;
    pen.ink('main', -0.3);
    for (const s of [1, -1]) pen.box(0.5, high, THICK + 0.5, s * (half + 0.1), 0, HALF - THICK / 2 + 0.05, { skip: 'yY' });
    pen.box(half * 2 + 0.7, 0.5, THICK + 0.5, 0, high - 0.3, HALF - THICK / 2 + 0.05, {});
    for (let x = -half - 0.4; x < half; x += 2) pen.quad([x, high + 0.2, z + 0.2], [Math.min(half + 0.4, x + 2), high + 0.2, z + 0.2], [Math.min(half + 0.4, x + 2), high + 0.9, z + 0.2], [x, high + 0.9, z + 0.2], pen.atlas.cell('hazard'));
  });
}

/** What holds a walkway out from the wall: struts to its outer edge, every few metres. From `x0` to `x1` along a face seen from outside, `out` metres wide. */
export function brackets(b: Brush, turn: number, x0: number, x1: number, y: number, out: number): void {
  b.at(0, y, 0, turn).draw((pen) => {
    pen.ink('main', -0.4);
    for (let x = x0; x <= x1; x += Math.max(3, (x1 - x0) / 4)) { pen.bar([x, -3.6, HALF], [x, -0.9, HALF + out], 0.3); pen.bar([x, -1.05, HALF], [x, -1.05, HALF + out], 0.26); }
  });
}

/** What carries the last corner, far out from the tower: two trestles from the floor of the pit, and beams back to the wall. None of it stands on the way below. */
export function scaffold(pen: Pen, side: number): void {
  const y = 35.5 - 0.9, x = TOWER.out;
  pen.ink('main', -0.4);
  for (const z of [7.5, 18.5]) {
    for (const k of [-1, 1]) pen.bar([x + k * 5, TOWER.floor, side * z], [x + k * 2.6, y, side * z], 0.5);
    for (let h = 0; h < 5; h++) { const a = TOWER.floor + 4 + h * 7.6, w = 5 - (2.4 * (a - TOWER.floor)) / (y - TOWER.floor); pen.bar([x - w, a, side * z], [x + w, a, side * z], 0.24); pen.bar([x - w, a, side * z], [x + w - 0.4, a + 7.4, side * z], 0.18); }
  }
  for (const z of [-3, 3]) { pen.bar([x + 2, y - 0.3, side * z], [-HALF, y - 9, side * z], 0.34); pen.bar([x + 3, y - 0.2, side * z], [-HALF, y - 0.2, side * z], 0.3); }
}

/** Where acid runs down the outside of the upper tower, from a pipe that has burst: along the face, and how high. The first two beside the walkway under the pipes, the others on both sides of the ramp to the top. */
export const LEAKS = [{ face: 0, along: 7.2, y: 36.5, w: 2.4 }, { face: 0, along: -4.6, y: 38.2, w: 3 }, { face: -1, along: 7.4, y: 38.6, w: 2.6 }, { face: -1, along: -7.4, y: 37.4, w: 2.6 }] as const;
/** How far down it runs. */
export const LEAK = 13;
/** Draws at each of them with +z out of the wall and y from the foot of the tower. */
export function onLeaks(pen: Pen, side: number, draw: (leak: (typeof LEAKS)[number]) => void): void {
  for (const l of LEAKS) pen.at(0, 0, 0, () => pen.at(l.face ? l.along * side : l.along, 0, HALF + 0.12, () => draw(l)), l.face ? -Math.PI / 2 : side > 0 ? 0 : Math.PI);
}
export function leaks(pen: Pen, side: number, rnd: Rnd): void {
  onLeaks(pen, side, ({ y, w }) => {
    // In fingers, and only down to the storey below: on the way up it must not stand beside every ramp like a wall of light.
    const n = 5, sheet = (grow: number): V2[] => [[-w / 2 - grow, y + grow], [w / 2 + grow, y + grow], ...Array.from({ length: n * 2 }, (_, i): V2 => { const x = w * (0.62 - (1.24 * (i + 0.5)) / (n * 2)), f = i % 2 ? 0.45 : 1 - 0.13 * (i % 3); return [x * (i % 2 ? 1 : 1.05) + (i < n ? grow : -grow) * 0.5, y - LEAK * f - grow]; })];
    pen.ink('main', -0.5); pen.shape(sheet(0.16), 0.2);
    pen.ink('lamp'); pen.shape(sheet(0), 0.24);
    pen.ink('main', -0.5);
    for (let i = 0; i < 5; i++) { const x = w * (i / 5 - 0.4) + rnd() * 0.2, top = y - between(rnd, 0.6, 3), l = between(rnd, 2.5, 6); pen.fan([[x, top - l, 0.27], [x + 0.09, top - l * 0.4, 0.27], [x, top, 0.27], [x - 0.05, top - l * 0.4, 0.27]]); }
    pen.ink('main', -0.5); pen.at(0, y + 0.5, -0.6, () => pen.lathe([[w * 0.42, 0], [w * 0.42, 1.5], [w * 0.5, 1.5], [w * 0.5, 1.9]], 12), 0, Math.PI / 2);
    pen.ink('lamp'); pen.at(0, y + 0.5, 1.32, () => pen.shape(Array.from({ length: 12 }, (_, i): V2 => [Math.sin((i / 12) * Math.PI * 2) * w * 0.38, Math.cos((i / 12) * Math.PI * 2) * w * 0.38])));
  });
}

// ---------- signs ----------

/** One on every corner, like at a bend in a road, dead ahead of whoever comes round the last one: where it stands, the floor there, where they come from and where they have to go. In the metres of `DECK`. */
const SIGNS: readonly { x: number; y: number; z: number; from: V2; to: V2 }[] = [
  { x: -11.35, y: 0.4, z: 0, from: [1, 0], to: [0, 1] },
  { x: -15.25, y: DECK.corner, z: 18.9, from: [0, 1], to: [1, 0] },
  { x: 18.9, y: DECK.wall, z: 15.3, from: [1, 0], to: [0, -1] },
  { x: 15.25, y: DECK.wall, z: -23.4, from: [0, -1], to: [-1, 0] },
  { x: -18.9, y: DECK.door, z: -15.25, from: [-1, 0], to: [0, 1] },
  { x: -15.25, y: DECK.door, z: 3.9, from: [0, 1], to: [1, 0] },
  { x: 30.9, y: DECK.balcony, z: -1, from: [1, 0], to: [0, 1] },
  { x: 23.25, y: 30, z: 20.9, from: [0, 1], to: [-1, 0] },
  { x: TOWER.out - 3.65, y: 35.5, z: 17.25, from: [-1, 0], to: [0, -1] },
  { x: TOWER.out, y: 35.5, z: -4.4, from: [0, -1], to: [1, 0] },
];
/** Half its width, how high over the floor it hangs, and how high it is. */
const SIGN = { half: 2.9, low: 1.25, high: 1.7 } as const;
/** Draws on each of them, facing whoever comes: +x along the board, `way` is 1 if that is where to go. */
function onSigns(pen: Pen, side: number, draw: (way: number) => void): void {
  for (const { x, y, z, from, to } of SIGNS) {
    const turn = Math.atan2(-from[0], -from[1] * side);
    pen.at(x, y, z * side, () => draw(Math.sign(to[0] * Math.cos(turn) - to[1] * side * Math.sin(turn))), turn);
  }
}
/** Their boards, black so that the arrows are all there is to see. */
export function signBoards(pen: Pen, side: number): void {
  onSigns(pen, side, () => {
    const { half, low, high } = SIGN;
    pen.ink('main', -0.5); pen.box(half * 2, high, 0.12, 0, low, 0, {});
    for (const k of [-1, 1]) pen.box(0.16, low, 0.12, k * (half - 0.5), 0, 0, { skip: 'yY' });
    pen.ink('accent', 0.42);
    for (const y of [low - 0.02, low + high - 0.12]) pen.box(half * 2 + 0.1, 0.14, 0.18, 0, y, 0, {});
  });
}
function signArrows(pen: Pen, side: number): void {
  onSigns(pen, side, (way) => {
    const s = 0.56, y = SIGN.low + SIGN.high / 2;
    for (const k of [-1, 0, 1]) { const x = k * 1.75; pen.shape([[x - way * 0.75, y + s], [x - way * 0.1, y + s], [x + way * 0.65, y], [x - way * 0.1, y - s], [x - way * 0.75, y - s], [x, y]], 0.09); }
  });
}

/** What the Distiller stands on at the top: a tank that hangs on the side of the tower. */
export function perch(b: Brush, rnd: Rnd, side: number): void {
  const { x, y, z } = TOWER.perch, s = section(4.6, 4.6, 20, 3), c = b.at(x, y - 7, side * z, side > 0 ? 0 : Math.PI);
  shell(c, s, [[1.6, -2.4], [0, 0], [0, 7]], { value: -0.36 });
  hoop(c, s, 0.2, 0.4, 0.14, -0.38); hoop(c, s, 6.5, 0.5, 0.16, 0.3, 'accent');
  c.draw((pen) => pen.ink('main', -0.24));
  cap(c, s, 7);
  c.draw((pen) => { pen.ink('main', -0.42); for (const k of [-3, 3]) { pen.bar([k, -1, 3], [k, -8, 5.2], 0.5); pen.bar([k, 5.8, 3], [k, 3, 5.4], 0.5); } });
  overgrow(c, onShell(4.6, 4.6, 7, 3), -14, 14, 6.6, 1.5, rnd, 0.5, 1.8);
}

// ---------- its head ----------

/** Drawn standing, in broad black and cream bands like any chimney: you see from far off that it moves. The side at -z ends up on top once it lies there: a road with arrows from its foot to its tip. */
export function head(pen: Pen): void {
  const { tall: h, wide: w } = HEAD, rnd = createSeededRandom(5), b = new Brush(pen), a = w / 2, s = section(a, a, 24, 6), tiers = 9, each = h / tiers;
  for (let i = 0; i < tiers; i++) shell(b, s, [[0.02, i * each], [0.02, (i + 1) * each]], i % 2 ? { surface: 'accent', value: 0.44 } : { value: -0.4 });
  for (let i = 0; i <= tiers; i++) hoop(b, s, Math.min(h - 0.5, i * each), 0.4, 0.09, -0.5);
  // Torn off at the foot
  pen.ink('main', -0.5); cap(b, s, 0.02, 0, true); pen.ink('main', -0.2); cap(b, s, h);
  // The road up its side: one pale lane between two black edges, and arrows
  pen.at(0, 0, -a, () => {
    const half = 2.3;
    pen.ink('main', -0.5); pen.quad([-half - 0.45, 0.1, 0.05], [half + 0.45, 0.1, 0.05], [half + 0.45, h - 0.1, 0.05], [-half - 0.45, h - 0.1, 0.05]);
    pen.ink('accent', 0.46); pen.quad([-half, 0.1, 0.07], [half, 0.1, 0.07], [half, h - 0.1, 0.07], [-half, h - 0.1, 0.07]);
    for (let y = 2; y < h - 2; y += 4) for (const [ink, t, z] of [['main', -0.2, 0.09], ['lamp', 0.08, 0.11]] as const) { pen.ink(ink, -0.5); pen.shape([[-1.4 + t, y - 0.9 + t], [0, y + 0.6 + t], [1.4 - t, y - 0.9 + t], [1.4 - t, y + 0.1 - t], [0, y + 1.7 - t], [-1.4 + t, y + 0.1 - t]], z); }
  }, Math.PI);
  // Gangways and pipes round the other three sides, where nobody slides
  for (const side of [0, Math.PI / 2, -Math.PI / 2]) pen.at(0, 0, 0, () => {
    pen.ink('main', -0.3);
    pen.at(-1.4, 0, a, () => { pen.lathe([[0.35, 0], [0.35, h * 0.8]], 8, false); });
    for (const y of [h * 0.35, h * 0.68]) { pen.ink('main', -0.4); pen.box(w - 0.8, 0.2, 1.2, 0, y, a + 0.6, {}); pen.ink('accent', 0.3); pen.box(w - 0.8, 0.1, 0.1, 0, y + 1.1, a + 1.15, {}); }
    pen.ink('lamp');
    for (let y = 2.5; y < h - 4; y += each * 2) for (const x of [-0.4, 0.5]) pen.box(0.5, 1.2, 0.1, x, y, a + 0.03, { skip: 'z' });
  }, side);
  // The flare on top
  pen.ink('main', -0.3);
  pen.at(0, h, 0.6, () => { pen.lathe([[1.7, 0], [1.2, 1.6], [0.8, 2.2], [0.8, 6.5], [1.15, 7]], 12); });
  pen.ink('main', -0.42);
  for (const x of [-1, 1]) cable(pen, [x * 3, h, 2.6], [0, h + 6, 0.6], 0.2, 0.06, 4);
  const wrap = onShell(a, a, h, 6);
  for (const [x, y] of [[-5, 20], [5, 27], [-4, 40]] as V2[]) clump(b, wrap, x, y, 1.5, 1.1, rnd, 1.8);
}
/** A piece of the way that is half gone already: grating with holes burnt into it, their rims still glowing. */
export function melting(pen: Pen, { size }: PieceDef): void {
  catwalk(pen, { w: size.x, h: size.y, d: size.z, rnd: createSeededRandom(3), atlas: pen.atlas, occupied: () => false });
  for (const [x, z, r] of [[-1.2, -2.6, 0.9], [0.9, 0.4, 1.25], [-1, 2.9, 0.75], [1.4, -3.6, 0.5]]) pen.at(x, size.y, z, () => {
    const blob = (k: number): V2[] => Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * Math.PI * 2, o = r * k * (1 + 0.16 * Math.sin(i * 2.7 + x)); return [Math.cos(a) * o, Math.sin(a) * o]; });
    pen.ink('lamp'); pen.shape(blob(1.2), 0.03);
    pen.ink('main', -0.5); pen.shape(blob(1), 0.05);
  }, 0, -Math.PI / 2);
}

// ---------- the way on ----------

/** Green, and only green: round every corner, down under the burst main, round both doors of the tower, up the wall to hook, and on the gate. */
export function gateLights(pen: Pen, side: number): void {
  pen.ink('lamp');
  pen.at(0, TOWER.foot, 0, () => {
    signArrows(pen, side);
    for (const { sill, high, half, turn } of DOORS) pen.at(0, sill, 0, () => {
      for (const s of [1, -1]) pen.box(0.18, high - 0.6, 0.1, s * (half - 0.05), 0.2, HALF + 0.36, { skip: 'z' });
      pen.box(half * 2 + 0.1, 0.18, 0.1, 0, high - 0.42, HALF + 0.36, { skip: 'z' });
    }, turn);
    // Up, up, up: on the wall opposite the door, from the height of your eyes to the ring
    pen.at(2.86, 0, 0, () => { for (let i = 0; i < 4; i++) { const y = DECK.door + 0.9 + i * 2.1, k = 1.1; pen.shape([[-k, y], [0, y + 0.9], [k, y], [k, y + 0.62], [0, y + 1.52], [-k, y + 0.62]]); } }, -Math.PI / 2);
    // Down, down: on the face of the main that has to be slid under
    pen.at(-4.35, DECK.door, side * -15.25, () => { for (const z of [-2.2, 0, 2.2]) pen.shape([[z - 0.75, 2.75], [z, 2.05], [z + 0.75, 2.75], [z + 0.75, 2.2], [z, 1.5], [z - 0.75, 2.2]]); pen.box(8, 0.1, 0.1, 0, 1.2, -0.3); }, Math.PI / 2);
    // Over the roof to where the road down begins, and a post on either side of that: from back there you do not see the road itself
    for (let x = -6; x < 10; x += 4) pen.at(x, DECK.top + 0.05, 0, () => pen.shape([[-1.5, -0.9], [0, 0.6], [1.5, -0.9], [1.5, 0], [0, 1.5], [-1.5, 0]]), -Math.PI / 2, -Math.PI / 2);
    for (const s of [1, -1]) pen.box(0.16, 2.6, 0.5, 11.2, DECK.top, s * 4.3, {});
    for (const s of [1, -1]) pen.box(0.2, 5.6, 1.1, 94.8, DECK.gate + 9.6, s * 6, { skip: 'X' });
    pen.at(94.9, DECK.gate + 7.4, 0, () => pen.shape([[-1.6, 1.1], [0, -0.5], [1.6, 1.1], [1.6, 0.2], [0, -1.4], [-1.6, 0.2]]), -Math.PI / 2);
  });
}
