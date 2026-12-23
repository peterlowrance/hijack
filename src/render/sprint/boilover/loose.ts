// What flies about: the head of the tower, bubbles as big as cars, tanks that tear loose, birds. A place in the list each, so that the beats find them.
import type { Pen } from '../../kits/pen';
import type { V2, V3 } from '../../kits/types';
import { spot, type Item } from '../stage';
import { WOUND, wounds } from './tank';
import { head } from './tower';

/** Where each kind begins in the list, and how many there are of it. */
export const LOOSE = { head: WOUND.count, bubbles: { at: WOUND.count + 1, n: 9 }, drums: { at: WOUND.count + 10, n: 8 }, birds: { at: WOUND.count + 18, n: 9 }, streaks: { at: WOUND.count + 27, n: 14 } } as const;

export function loose(rnd: () => number): Item[] {
  const at = spot(0, 0, 0), many = (key: string, n: number, draw: (pen: Pen) => void): Item[] => Array.from({ length: n }, () => ({ key, draw, at }));
  return [...wounds(rnd), { key: 'flare stack', draw: head, at }, ...many('bubble', LOOSE.bubbles.n, bubble), ...many('drum', LOOSE.drums.n, drum), ...many('bird', LOOSE.birds.n, bird), ...many('streak', LOOSE.streaks.n, streak)];
}

/** Half a ball, one metre high: lit like any round thing, or it would be light on light, with a black foot and one glint towards the sun. */
function bubble(pen: Pen): void {
  const on = (a: number, e: number, r: number): V3 => [Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r, Math.cos(a) * Math.cos(e) * r];
  const patch = (a0: number, a1: number, e0: number, e1: number, r: number): void => pen.one(() => { for (let i = 0; i < 4; i++) { const p = a0 + ((a1 - a0) * i) / 4, q = a0 + ((a1 - a0) * (i + 1)) / 4, k = (j: number): number => Math.sin((j / 4) * Math.PI) * (e1 - e0) * 0.5, m = (e0 + e1) / 2; pen.quad(on(p, m - k(i), r), on(q, m - k(i + 1), r), on(q, m + k(i + 1), r), on(p, m + k(i), r)); } });
  pen.ink('main', -0.12);
  pen.lathe(Array.from({ length: 7 }, (_, i): V2 => { const e = (i / 6) * (Math.PI / 2); return [Math.max(0.001, Math.cos(e)), Math.sin(e)]; }), 16, false);
  pen.ink('main', -0.5);
  pen.lathe([[1.22, -0.1], [1.02, 0.2]], 16, false);
  pen.ink('accent', 0.5);
  patch(-2.85, -1.75, 0.66, 0.98, 1.02);
}

/** A tank off the side of the tower, about its own middle: bands, so that you see it turn. */
function drum(pen: Pen): void {
  const r = 1.7, l = 5.4, n = 5;
  for (let i = 0; i < n; i++) { pen.ink(i % 2 ? 'main' : 'accent', i % 2 ? -0.4 : 0.46); pen.lathe([[r, -l / 2 + (l * i) / n], [r, -l / 2 + (l * (i + 1)) / n]], 16, i === 0 || i === n - 1); }
  pen.ink('main', -0.5);
  for (const y of [-l / 2, l / 2 - 0.2]) pen.lathe([[r + 0.12, y], [r + 0.12, y + 0.2]], 16);
  // What held it, torn off
  pen.ink('main', -0.3);
  for (const y of [-1.4, 1.5]) pen.bar([r - 0.1, y, 0], [r + 1.6, y + 0.7, 0.3], 0.22);
  pen.tube([[0, l / 2, 0], [0, l / 2 + 0.8, 0], [0.9, l / 2 + 1.5, 0]], 0.28, 7);
}

/** Two wings, tips a metre up: whoever puts it somewhere makes it flap by squashing it. */
function bird(pen: Pen): void {
  pen.ink('main', -0.5);
  for (const s of [1, -1]) pen.one(() => {
    const root: V3[] = [[0, 0, 0.35], [0, 0, -0.35]], mid: V3[] = [[s * 0.8, 0.55, 0.05], [s * 0.8, 0.55, -0.5]], tip: V3 = [s * 1.9, 1, -0.9];
    for (const back of [false, true]) { const f = (p: V3[]): void => pen.fan(back ? [...p].reverse() : p); f([root[0], mid[0], mid[1], root[1]]); f([mid[0], tip, mid[1]]); }
  });
}

/** A dark fold in acid that runs down a wall facing +z: they are what makes it run. */
function streak(pen: Pen): void {
  pen.ink('main', -0.5);
  for (const [x, y, w, l] of [[0, 0, 0.16, 1.5], [0.55, 1.1, 0.11, 1], [-0.5, 1.6, 0.12, 1.2]]) pen.shape([[x, y - l], [x + w, y], [x + w * 0.4, y + l * 0.7], [x - w, y + l * 0.2]]);
}
