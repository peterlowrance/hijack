import { arrows, runBand } from '../industrial';
import type { Pen } from '../pen';
import { sides } from '../shapes';
import type { Look, V2 } from '../types';
import { between, boss, cells, dusting, plated, slots, socket, sunk, type Rnd } from './steel';
import { hole, limb, pad, rounded } from './wrecks';

// What only shows once an arena of the graveyard has changed: see render/changes/arenas/graveyard.*.ts.

/** A strip of armour to run along, x along it, standing at y 0 with its band facing +z at z 0. It is `l` long and `h` high, torn at both ends. */
export function strip(pen: Pen, l: number, h: number, rnd: Rnd): void {
  const a = l / 2, out: V2[] = [[-a, 0], [a, 0], [a + 0.3, h * 0.3], [a - 0.1, h * 0.55], [a + 0.2, h]];
  for (let x = a - 0.8; x > -a + 0.6; x -= between(rnd, 0.7, 1.9)) out.push([x, h + between(rnd, -0.05, 0.3)]);
  out.push([-a - 0.2, h], [-a + 0.1, h * 0.6], [-a - 0.3, h * 0.25]);
  pen.ink('main', -0.14);
  pen.slab(out, -0.5, 0);
  runBand(pen, l - 0.5, { low: 0.25, high: h - 0.2 }, rnd);
}

/** The joint two bones turn on, `w` across x and round about it: middle at the origin. */
export function hinge(pen: Pen, w: number, r: number): void {
  pen.at(0, 0, 0, () => {
    pen.ink('main', -0.02); pen.lathe([[r, -w / 2 + 0.5], [r, w / 2 - 0.5]], 16, false);
    for (const s of [1, -1]) pen.at(0, 0, 0, () => {
      pen.ink('main', 0.14); pen.lathe([[r + 0.05, w / 2 - 0.9], [r + 0.05, w / 2 - 0.2], [r - 0.3, w / 2], [r * 0.45, w / 2]], 16, false);
      pen.ink('accent', -0.5); pen.lathe([[r * 0.5, w / 2 - 0.04], [r * 0.48, w / 2 - 0.02]], 12);
    }, 0, s > 0 ? 0 : Math.PI);
  }, 0, 0, Math.PI / 2);
}

/** The sand banked against something, without the thing. It stays when the thing goes, or gathers where one came up. */
export const banks = (w: number, h: number, d: number, high: number, rnd: Rnd) => (pen: Pen): void =>
  sunk(() => {}, high)(pen, { w, h, d, rnd, atlas: pen.atlas, occupied: (_, y) => y < 0 });

/** Sand running off an edge at y 0, `l` metres along x and falling `h`. It faces +z. */
export function curtain(pen: Pen, l: number, h: number, rnd: Rnd): void {
  pen.ink('ground');
  // Streams that spread as they fall, some of them only halfway down yet
  for (const z of [0, 0.4]) {
    for (let x = -l / 2 + rnd() * (z ? 3 : 0.6); x < l / 2 - 0.9;) {
      const w = Math.min(l / 2 - x, between(rnd, 0.9, 2.6)), long = h * (rnd() < 0.6 ? 1 : between(rnd, 0.4, 0.8)), mid = x + w / 2, n = 4, out: V2[] = [[x + w, 0], [x, 0], [mid - w * 0.36, -long * 0.3]];
      for (let k = 0; k <= n; k++) out.push([mid + w * 0.62 * ((k / n) * 2 - 1), -long * (k % 2 ? 1 : between(rnd, 0.78, 0.9))]);
      out.push([mid + w * 0.36, -long * 0.3]);
      pen.shape(out, z);
      x += w + between(rnd, 0.4, z ? 4 : 1.8);
    }
  }
}

/** Where sand has begun to run away underneath: broken rings round a black hole, lying flat. */
export function funnel(pen: Pen, r: number, rnd: Rnd): void {
  const arc = (r0: number, r1: number, from: number, to: number): void => {
    const n = 7, at = (k: number, q: number): V2 => { const a = from + ((to - from) * k) / n; return [Math.cos(a) * q, Math.sin(a) * q]; };
    pen.shape([...Array.from({ length: n + 1 }, (_, k) => at(k, r1 * (k % 2 ? 1 : 0.985))), ...Array.from({ length: n + 1 }, (_, k) => at(n - k, r0))]);
  };
  pen.ink('main', -0.5);
  pen.at(0, 0, 0, () => pen.one(() => {
    arc(0, r * 0.16, 0, 3.15); arc(0, r * 0.16, 3.14, 6.29);
    for (const k of [0.32, 0.5, 0.72, 1]) for (let i = 0, a = rnd() * 6; i < 3; i++, a += 2.09) arc(r * k - 0.05 - 0.05 * k, r * k + 0.05, a, a + between(rnd, 1.1, 1.8));
  }), 0, -Math.PI / 2);
}

/**
 * The chest of a titan that lies on its back, neck towards -z: two breast plates, the dead reactor between
 * them, and the plates of its belly. All of that is flat enough to fight on; ribs and shoulders are on the sides.
 */
export const chest: Look = (pen, { w, h, d, rnd }) => {
  const a = w / 2 - 0.9, b = d / 2 - 0.9;
  plated(pen, w, h, d, 0, 0, 0, rnd, { bevel: 1.3, crown: 1, rooted: true, edge: 0.02 });
  pen.ink('accent', -0.5);
  pen.quad([-a, h + 0.01, b], [a, h + 0.01, b], [a, h + 0.01, -b], [-a, h + 0.01, -b]);
  const cut = (value: number, r: number, ...p: V2[]): void => { for (const s of [1, -1]) pad(pen, h, rounded(p.map(([x, z]): V2 => [s * x * a, z * b]), r), value, rnd); };
  cut(0.06, 1.8, [0.05, -1], [0.62, -1], [1, -0.78], [1, -0.2], [0.55, 0], [0.05, -0.12]);
  for (let i = 0; i < 3; i++) { const z = 0.06 + i * 0.32, x = 0.98 - i * 0.12; cut(i % 2 ? -0.14 : -0.03, 0.6, [0.04, z], [x, z], [x - 0.08, z + 0.27], [0.04, z + 0.27]); }
  // The reactor went cold long ago
  pen.at(0, h + 0.1, -b * 0.5, () => {
    pen.ink('main', 0.18);
    pen.lathe([[2.3, -0.1], [2.3, 0.02], [2.15, 0.06], [1.7, 0.06], [1.6, 0]], 20, false);
    pen.ink('accent', -0.5);
    pen.lathe([[1.7, 0], [1.65, 0.01]], 20);
    pen.ink('main', -0.1);
    for (let i = 0; i < 6; i++) pen.at(0, 0.02, 0, () => pen.box(0.34, 0.03, 1.1, 0, 0, 0.95, { skip: 'y' }), (i / 6) * Math.PI * 2);
  });
  sides(pen, w, d, (l, side) => {
    if (side === 2) {
      // The neck came out here, under a collar
      pen.ink('main', 0.02);
      pen.slab([[-l * 0.3, 0], [l * 0.3, 0], [l * 0.36, h * 0.62], [l * 0.2, h * 0.84], [-l * 0.2, h * 0.84], [-l * 0.36, h * 0.62]], -0.02, 0.14);
      pen.at(0, 0, 0.12, () => hole(pen, 0, h * 0.4, h * 0.27, rnd));
      return;
    }
    if (side === 0) { for (const s of [-1, 1]) socket(pen, s * l * 0.27, h * 0.4, h * 0.26, rnd, 4); slots(pen, 0, h * 0.3, l * 0.16, h * 0.4, 5); return; }
    // Seen from the side: a shoulder without an arm, then ribs that lean towards the belly
    const f = side === 1 ? 1 : -1, r = h * 0.29, cx = f * (l / 2 - 1.2 - r * 1.2), y = h * 0.47, x0 = l / 2 - 2 - r * 2.5, n = 6, step = (x0 + l / 2 - 1.1) / n;
    pen.ink('accent', -0.5);
    pen.quad([-l / 2 + 1.1, 0, 0.012], [l / 2 - 1.1, 0, 0.012], [l / 2 - 1.1, h - 1.1, 0.012], [-l / 2 + 1.1, h - 1.1, 0.012]);
    for (let i = 0; i < n; i++) {
      const at = x0 - i * step, wide = step - 0.26, up = h - 1.1 - i * 0.16, x = (v: number, t: number): number => f * (v - Math.sin(t * Math.PI) * 0.35 - t * 0.5);
      pen.ink('main', i % 2 ? -0.17 : -0.07);
      pen.slab([[x(at - wide, 0), 0], [x(at, 0), 0], [x(at, 0.35), up * 0.35], [x(at, 0.7), up * 0.7], [x(at, 1), up], [x(at - wide, 1), up], [x(at - wide, 0.7), up * 0.7], [x(at - wide, 0.35), up * 0.35]], 0, 0.13);
    }
    boss(pen, cx, y, r * 1.42, -0.04, 0.1);
    pen.at(0, 0, 0.09, () => hole(pen, cx, y, r, rnd));
  });
  dusting(pen, w - 3, d - 3, h + 0.14, rnd, 0.5);
};

/** On top of a ramp, at y 0: a dark lane with lit arrows up to -z between two lines of light. It reads as the way up from anywhere, in the sun and in the shade. */
export function lane(pen: Pen, w: number, d: number): void {
  const x = w / 2, a = d / 2;
  pen.ink('main', -0.34);
  pen.quad([-x + 0.7, 0.03, a - 0.5], [x - 0.7, 0.03, a - 0.5], [x - 0.7, 0.03, -a + 0.3], [-x + 0.7, 0.03, -a + 0.3]);
  for (const s of [-1, 1]) {
    pen.at(0, 0, s * (a / 2 + 0.3), () => arrows(pen, w, a - 0.6, 0.03, false, 2.6));
    pen.ink('main', -0.1); pen.box(0.5, 0.2, d - 0.6, s * (x - 0.25), 0, 0, { skip: 'y', bevel: 0.06 });
    pen.ink('lamp'); pen.box(0.14, 0.05, d - 1.4, s * (x - 0.25), 0.2, 0, { skip: 'y' });
  }
}

/**
 * An arm or a leg that lies down from -z, its high end, to the sand. The top is flat and carries lit arrows that point up; the
 * limb itself hangs under it: two sleeves of armour, a joint in the middle and `toes` flat on the ground at the end.
 */
export const limbRamp = (toes: number, rise: number): Look => (pen, { w, h, d, rnd }) => {
  const a = d / 2, x = w / 2, cell = cells(pen, 'rust', rnd), pitch = Math.asin(rise / d);
  const side = (value: number, out: number, ...p: V2[]): void => pen.at(0, 0, 0, () => { pen.ink('main', value); pen.slab(p, -x + out, x - out, true); }, Math.PI / 2);
  side(-0.14, 0.02, [0.7, h - 0.02], [1.2, -1.1], [a * 0.5, -1.7], [a * 0.86, -1.2], [a, -0.3], [a, h - 0.02]);
  side(-0.08, 0.02, [-a, 0], [-a * 0.5, -0.8], [-a * 0.2, -1.25], [-1.1, -1], [-0.7, h - 0.02], [-a, h - 0.02]);
  pen.ink('accent', -0.36);
  pen.box(w - 0.9, h + 0.9, 2.6, 0, -0.94, 0);
  for (const s of [1, -1]) pen.at(s * (x - 0.3), h - 1.22, 0, () => {
    pen.ink('main', 0.06); pen.lathe([[1.35, 0], [1.35, 0.32], [1.15, 0.44]], 16);
    pen.ink('accent', -0.5); pen.lathe([[0.62, 0.44], [0.6, 0.46]], 12);
  }, 0, 0, (-s * Math.PI) / 2);
  for (const [z0, z1] of [[-a, -0.75], [0.75, a]]) pen.tiled([-x, h, z1], [x, h, z1], [x, h, z0], [-x, h, z0], 3, cell, rnd);
  // Over the joint, a cap
  pen.at(0, h, 0, () => { pen.ink('main', 0.1); pen.slab([[-x, -0.9], [x, -0.9], [x, 0.5], [x * 0.5, 1.15], [-x * 0.5, 1.15], [-x, 0.5]], -0.3, 0.1); }, 0, -Math.PI / 2);
  pen.at(0, h, 0, () => lane(pen, w, d));
  // Level again where it meets the sand
  pen.at(0, h, a, () => {
    for (let i = 0; i < toes; i++) {
      const t = toes > 1 ? (i / (toes - 1)) * 2 - 1 : 0, wide = (w * 0.94) / toes, long = toes > 3 ? 2.9 - Math.abs(t) * 0.7 : 2.3 - Math.abs(t) * 0.3;
      pen.at(t * (x - wide / 2), -0.14, -0.4, () => {
        pen.ink('main', 0.04); pen.slab([[-wide * 0.46, 0], [wide * 0.46, 0], [wide * 0.46, -long * 0.5], [-wide * 0.46, -long * 0.5]], -0.2, 0.18);
        pen.ink('main', -0.06); pen.slab([[-wide * 0.43, -long * 0.58], [wide * 0.43, -long * 0.58], [wide * 0.4, -long * 0.9], [wide * 0.2, -long], [-wide * 0.2, -long], [-wide * 0.4, -long * 0.9]], -0.2, 0.13);
      }, t * 0.18, -Math.PI / 2);
    }
  }, 0, -pitch);
};

/** What is left of a shoulder: a step up to the chest from the sand. Its arrows are lit, because it lies in the shade. */
export const shoulder: Look = (pen, box) => {
  const { w, h, d } = box;
  limb(pen, box);
  for (const turn of [0, Math.PI]) pen.at(0, 0, 0, () => {
    pen.ink('main', -0.4); pen.box(w - 1.6, h - 0.7, 0.2, 0, 0.1, d / 2, { skip: 'zy', bevel: 0.08 });
    for (const x of [-1.7, 0, 1.7]) { pen.ink('lamp'); pen.shape([[x - 0.6, h * 0.3], [x, h * 0.3 + 0.55], [x + 0.6, h * 0.3], [x + 0.6, h * 0.3 + 0.5], [x, h * 0.3 + 1.05], [x - 0.6, h * 0.3 + 0.5]], d / 2 + 0.13); }
    pen.box(w - 2, 0.12, 0.06, 0, h - 0.8, d / 2 + 0.12, { skip: 'z' });
  }, turn);
};

/** How far a claw of the great foot reaches in one direction, for a foot `w` by `d`. */
const claws = (w: number, d: number): [turn: number, long: number][] => [0, 1.05, 2.09, 3.14, 4.19, 5.24].map((a) => [a, 1 / Math.hypot((2 * Math.sin(a)) / d, (2 * Math.cos(a)) / w)]);
/** One foot of the Colossus, splayed like a claw, from below the ankle. */
export const claw: Look = (pen, { w, h, d, rnd }) => {
  plated(pen, w * 0.36, h * 0.5, d * 0.28, 0, h * 0.2, 0, rnd, { bevel: 1.2, size: 2.6 });
  plated(pen, w * 0.46, h * 0.44, d * 0.34, 0, h * 0.6, 0, rnd, { bevel: 0.8, size: 2.6 });
  // The heel, that shows from below
  pen.ink('main', 0.3);
  pen.at(0, h * 0.02, 0, () => pen.lathe([[2.2, 0], [2.6, 0.5], [2.6, h * 0.3]], 14));
  for (const [turn, l] of claws(w, d)) pen.at(0, 0, 0, () => {
    const wide = turn % 3.14 < 0.1 ? 1.7 : 1.45;
    pen.ink('main', -0.12);
    pen.slab([[w * 0.17, h * 0.16], [l * 0.6, h * 0.14], [l * 0.66, 0], [l, 0], [l * 0.95, h * 0.24], [l * 0.7, h * 0.5], [w * 0.2, h * 0.74]], -wide, wide, true);
    pen.ink('main', 0.1);
    pen.slab([[w * 0.2, h * 0.66], [l * 0.68, h * 0.47], [l * 0.86, h * 0.3], [l * 0.78, h * 0.5], [w * 0.24, h * 0.86]], -wide * 0.6, wide * 0.6, true);
    pen.ink('accent', -0.4);
    pen.at(w * 0.2, h * 0.72, 0, () => pen.lathe([[0.9, -wide - 0.25], [0.9, wide + 0.25]], 12), 0, Math.PI / 2);
  }, turn);
};

/** What it leaves behind, seen from above: a sunken heel and claws, with the sand squeezed up between them. */
export function footprint(pen: Pen, w: number, d: number, rnd: Rnd): void {
  const flat = (draw: () => void): void => pen.at(0, 0.03, 0, draw, 0, -Math.PI / 2);
  const mark = (grow: number, z: number): void => {
    pen.one(() => {
      const heel: V2[] = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2, k = 0.27 + (i % 2 ? 0.015 : -0.01); return [Math.cos(a) * (w * k + grow), Math.sin(a) * (d * k + grow)]; });
      pen.shape(heel, z);
      for (const [turn, l] of claws(w, d)) pen.at(0, 0, 0, () => pen.shape([[2, -1.5 - grow], [l * 0.8, -1.7 - grow], [l + grow, -0.7], [l + grow, 0.7], [l * 0.8, 1.7 + grow], [2, 1.5 + grow]], z), 0, 0, turn);
    });
  };
  flat(() => { pen.ink('ground', 0.2); mark(0.75, 0); pen.ink('main', -0.5); mark(0.1, 0.02); pen.ink('main', -0.34); mark(-0.7, 0.04); });
  // The ground it squeezed up along both sides of every claw and round its tip: what shows from low down
  pen.ink('ground');
  for (const [turn, l] of claws(w, d)) pen.at(0, 0, 0, () => {
    const clod = (x: number, z: number, along: number): void => { const high = between(rnd, 0.22, 0.42); pen.at(x, -0.02, z, () => pen.slab([[-1, 0], [1, 0], [0.55, high], [-0.35, high * 0.85]], -0.4, 0.4, true), along + between(rnd, -0.2, 0.2)); };
    for (const s of [-1, 1]) for (let x = w * 0.28; x < l - 1.2; x += 2.5) clod(x + 1.2, s * 2.2, 0);
    clod(l + 0.7, 0, Math.PI / 2);
  }, turn);
  // Plates of the ground tipped up round the edge
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + rnd() * 0.2, k = between(rnd, 0.96, 1.12), s = between(rnd, 0.6, 1.5);
    pen.at((Math.cos(a) * w * k) / 2, -0.12, (-Math.sin(a) * d * k) / 2, () => { pen.ink('main', between(rnd, -0.16, 0.14)); pen.box(s, 0.32, s * between(rnd, 0.7, 1.5), 0, 0, 0, { skip: 'y', bevel: 0.08 }); }, a, 0, between(rnd, 0.15, 0.4));
  }
}
