import type { Pen } from '../pen';
import type { LookContext, V2, V3 } from '../types';
import { between, boss, plated, slots, socket, type Rnd } from './steel';
import { blade, skull } from './wrecks';

// The dead too big for the arena. Scenery only: nobody ever reaches these.

const alone = (w: number, h: number, d: number, rnd: Rnd, pen: Pen): LookContext => ({ w, h, d, rnd, atlas: pen.atlas, occupied: () => false });

/** Eight-sided limb from a to b, w0 thick at a and w1 at b. */
export function shaft(pen: Pen, a: V3, b: V3, w0: number, w1: number, value: number, rnd?: Rnd): void {
  pen.between(a, b, (l) => {
    const ring = (w: number, y: number): V3[] => ([[-0.27, 0.5], [0.27, 0.5], [0.5, 0.27], [0.5, -0.27], [0.27, -0.5], [-0.27, -0.5], [-0.5, -0.27], [-0.5, 0.27]] as const).map(([x, z]) => [x * w, y, z * w]);
    const low = ring(w0, 0), high = ring(w1, l);
    pen.ink('main', value);
    pen.one(() => {
      for (let k = 0; k < 8; k++) pen.quad(low[k], low[(k + 1) % 8], high[(k + 1) % 8], high[k], rnd && k % 2 === 0 ? pen.atlas.cell(`rust${Math.floor(rnd() * 6)}`) : undefined);
      pen.fan(high);
      pen.fan([...low].reverse());
    });
  });
}
const knob = (pen: Pen, x: number, y: number, z: number, r: number): void => {
  pen.at(x, y, z, () => { pen.ink('accent', 0); pen.lathe([[r * 0.75, -r], [r, -r * 0.6], [r, r * 0.6], [r * 0.75, r]], 12); }, 0, 0, Math.PI / 2);
};

/** Four fingers and a thumb. The wrist is at the origin, the palm looks along +z, fingers go up and curl by `curl`. */
function grasp(pen: Pen, s: number, curl: number, rnd: Rnd): void {
  shaft(pen, [0, -6 * s, 0], [0, 0.5 * s, 0], 5 * s, 4.4 * s, -0.2, rnd);
  plated(pen, 8 * s, 7 * s, 3 * s, 0, 0, 0, rnd, { bevel: 0.9 * s });
  pen.at(0, 0, -1.5 * s, () => slots(pen, 0, 2 * s, 4 * s, 2.4 * s, 4), Math.PI);
  for (let f = 0; f < 4; f++) {
    const x = (f - 1.5) * 2.05 * s, long = [0.86, 1, 0.96, 0.78][f];
    let at: V3 = [x, 6.8 * s, 0], a = 0.06 + f * 0.05;
    for (const [l, w] of [[4, 1.9], [3.1, 1.65], [2.4, 1.4]]) {
      const to: V3 = [at[0] + (f - 1.5) * 0.18 * s, at[1] + Math.cos(a) * l * s * long, at[2] + Math.sin(a) * l * s * long];
      knob(pen, at[0], at[1], at[2], w * 0.42 * s);
      shaft(pen, at, to, w * s, w * 0.86 * s, -0.16, rnd);
      at = to;
      a += curl * (0.8 + rnd() * 0.4);
    }
  }
  shaft(pen, [-3.6 * s, 1.6 * s, 0.4 * s], [-6.6 * s, 4.6 * s, 1.6 * s], 2.2 * s, 1.9 * s, -0.16, rnd);
  shaft(pen, [-6.6 * s, 4.6 * s, 1.6 * s], [-6.9 * s, 7.8 * s, 3 * s], 1.8 * s, 1.4 * s, -0.14, rnd);
}
/** A hand reaching out of the sand, about 26 m high at scale 1.4. */
export const reaching = (pen: Pen, s: number, rnd: Rnd): void => pen.at(0, 0, 0, () => grasp(pen, s, 0.42, rnd), 0, 0.16, 0.1);

/** Ribs curving up out of the sand in a row along x, `n` of them, the biggest in the middle. */
export function ribcage(pen: Pen, n: number, tall: number, rnd: Rnd): void {
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), size = tall * (0.5 + 0.5 * Math.sin(Math.PI * (0.12 + t * 0.8))), x = (t - 0.5) * n * tall * 0.27;
    for (const s of [1, -1]) {
      if (s < 0 && i % 4 === 2) continue;
      const steps = 8, stop = s < 0 ? between(rnd, 1.1, 1.9) : between(rnd, 1.9, 2.5);
      const at = (k: number): V3 => { const a = (k / steps) * stop - 0.2; return [x + k * size * 0.022, Math.sin(a) * size, s * (size * 0.12 + (1 - Math.cos(a)) * -size * 0.42 + size * 0.46)]; };
      for (let k = 0; k < steps; k++) shaft(pen, at(k), at(k + 1), size * 0.1 * (1.06 - k * 0.075), size * 0.1 * (0.92 - k * 0.075), k % 2 ? -0.1 : -0.2, rnd);
    }
    pen.at(x, -0.5, 0, () => plated(pen, tall * 0.17, tall * 0.13, tall * 0.2, 0, 0, 0, rnd, { bevel: 0.6 }));
  }
}

/** A giant face down in the desert, up to its shoulder blades in sand, one arm still reaching. Lies along x with the head at +x, 11 m high. */
export function fallen(pen: Pen, rnd: Rnd): void {
  const v = -0.18;
  pen.at(0, -3, 0, () => {
    plated(pen, 21, 12, 17, 0, 0, 0, rnd, { bevel: 2.6, crown: 5 });
    // The spine came through the back plate
    for (let i = 0; i < 6; i++) { pen.ink('main', i % 2 ? 0 : -0.1); pen.box(2.2, 1.9 - Math.abs(i - 2.5) * 0.25, 2.6, -7.5 + i * 3, 11.4, 0, { bevel: 0.5, skip: 'y' }); }
    pen.at(0, 0, 8.5, () => { socket(pen, -4, 7, 2.2, rnd, 4); slots(pen, 4, 6, 6, 2, 4); });
  }, 0, 0, -0.1);
  // Hips twisted over, and a leg that goes under
  pen.at(-17, -3, 1, () => plated(pen, 10, 8, 13, 0, 0, 0, rnd, { bevel: 1.6, crown: 3 }), 0.2, 0.18);
  shaft(pen, [-20, 2, 5], [-33, -2, 9], 6, 5, v, rnd);
  // Shoulder guard, slipped off, and the arm stretched out past the head
  pen.at(10, -1.5, 9.5, () => { plated(pen, 10, 8, 9, 0, 0, 0, rnd, { bevel: 2, crown: 3.4 }); plated(pen, 11, 1.8, 10, 0, 0.6, 0, rnd, { bevel: 0.6 }); }, 0.3, 0.3);
  shaft(pen, [15, 1.4, 11], [25, 0.8, 14], 4.6, 4, v, rnd);
  shaft(pen, [25, 1.2, 14], [36, 0, 13], 5, 4.2, v, rnd);
  for (let f = 0; f < 4; f++) { const z = 10.4 + f * 1.7; shaft(pen, [36, 0.6, z], [40, 1.8, z - 0.2], 1.7, 1.5, -0.1, rnd); shaft(pen, [40, 1.8, z - 0.2], [42.6, -0.8, z - 0.5], 1.5, 1.2, -0.1, rnd); }
  pen.at(15, -3.4, -1, () => skull(pen, alone(7, 8.4, 7, rnd, pen)), Math.PI - 0.5, 0, -0.5);
}

/** A siege gun up to its axles in sand, still pointing at the sky. The barrel goes along +x. */
export function siegeGun(pen: Pen, rnd: Rnd): void {
  plated(pen, 20, 7, 14, -2, -1.5, 0, rnd, { bevel: 1.6 });
  plated(pen, 12, 6, 10, -3, 5, 0, rnd, { bevel: 2 });
  for (const z of [7, -7]) pen.at(-2, 0, z, () => { for (const x of [-6, 0, 6]) { boss(pen, x, 1.2, 2.5, -0.3, 0.9); boss(pen, x, 1.2, 1.3, 0, 1.1); } }, z > 0 ? 0 : Math.PI);
  pen.at(1, 8, 0, () => {
    pen.ink('main', -0.2);
    pen.lathe([[2.2, 0], [2.2, 7], [1.6, 8], [1.35, 24], [1.35, 27]], 12);
    pen.ink('main', -0.08);
    pen.lathe([[1.9, 26], [2.1, 26.6], [2.1, 30.6], [1.7, 31]], 12);
    pen.ink('main', -0.5);
    pen.lathe([[1.3, 31], [1.2, 31.05]], 12);
    for (const y of [10, 14, 18]) { pen.ink('main', -0.04); pen.lathe([[1.75, y], [1.75, y + 0.9]], 12); }
  }, 0, 0, -0.95);
}

/** A sword for a hand that size, leaning in the sand. */
export const greatSword = (pen: Pen, s: number, lean: number, rnd: Rnd): void => pen.at(0, -3, 0, () => blade(pen, alone(5, 19, 1.7, rnd, pen)), 0, 0, lean, s);
export const greatSkull = (pen: Pen, s: number, rnd: Rnd): void => pen.at(0, -1.6 * s, 0, () => skull(pen, alone(8, 9.4, 8, rnd, pen)), Math.PI / 2, 0.12, 0.3, s);

/** One long dune with a bent crest: a slow windward side towards +z and a steep dark one behind. */
export function bigDune(pen: Pen, long: number, high: number, run: number, rnd: Rnd): void {
  const n = 12, bend = between(rnd, -0.25, 0.25) * long, skew = between(rnd, -0.12, 0.12) * long;
  const rows: V3[][] = [[], [], []];
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = (t - 0.5) * long, up = Math.pow(Math.sin(Math.PI * t), 0.75) * high, z = Math.sin(t * Math.PI) * bend + Math.sin(t * 6.28) * skew;
    const w = 0.25 + 0.75 * Math.sin(Math.PI * t);
    rows[0].push([x, -0.4, z + run * w]); rows[1].push([x, up - 0.4, z]); rows[2].push([x, -0.4, z - run * 0.5 * w]);
  }
  pen.ink('ground');
  pen.one(() => { for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) pen.quad(rows[k][i], rows[k][i + 1], rows[k + 1][i + 1], rows[k + 1][i]); });
}

/** Table mountains along the horizon, cut out of paper. */
export function buttes(pen: Pen, radius: number, rnd: Rnd): void {
  for (let i = 0; i < 9; i++) {
    const a = ((i + rnd() * 0.6) / 9) * Math.PI * 2, w = between(rnd, 40, 110), h = between(rnd, 9, 24), out: V2[] = [[w / 2 + 14, -2], [-w / 2 - 14, -2]];
    out.push([-w / 2 - 5, h * 0.4], [-w / 2, h * 0.5], [-w / 2 + 1, h]);
    for (let k = 1; k < 5; k++) out.push([-w / 2 + (w * k) / 5, h * (k % 2 ? 1 : 0.94)]);
    out.push([w / 2 - 2, h * 0.92], [w / 2, h * 0.52], [w / 2 + 6, h * 0.36]);
    pen.ink('main', between(rnd, -0.1, 0.1));
    pen.at(-Math.sin(a) * radius, 0, -Math.cos(a) * radius, () => pen.shape(out), a);
  }
}
