// What the dead left behind and people run on: a siege gun, the hull of a ship, and a hand that holds a girder.
import { FIELD, GIRDER } from '../../../game/content/sprints/graveyard.footsteps';
import { lane } from '../../kits/graveyard/changed';
import { bandOf, runSides } from '../../kits/industrial';
import { shaft } from '../../kits/graveyard/giants';
import { wallrun } from '../../kits/graveyard/run';
import { mesa } from '../../kits/graveyard/sand';
import { boss, plated, slots, type Rnd } from '../../kits/graveyard/steel';
import { lattice } from '../../kits/shapes';
import type { Pen } from '../../kits/pen';
import type { Look, V3 } from '../../kits/types';
import { neck } from './bones';

/** Bare sand, the neck of the skeleton, or the barrel of the gun: told apart by how wide they are. */
export const ramp: Look = (pen, { w, h, d, rnd }) => {
  if (w > 10) { pen.ink('ground'); pen.quad([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2]); return; }
  if (w > 4) { neck(pen, w, h, d, rnd); return; }
  // Its muzzle is in the sand and its breech up on the rock. A way for the crew runs along the top.
  const r = 2.3, low = -d / 2 - 5, up = d / 2 + 1;
  pen.at(0, h - r + 0.12, 0, () => {
    pen.ink('main', -0.2); pen.lathe([[r - 0.25, low + 5], [r - 0.25, up * 0.35], [r, up * 0.38], [r, up]], 18);
    pen.ink('main', -0.04); pen.lathe([[r + 0.5, low], [r + 0.6, low + 0.4], [r + 0.6, low + 5.4], [r - 0.1, low + 6.2]], 18);
    for (const y of [-0.62, -0.36, -0.1, 0.16]) { pen.ink('main', 0.06); pen.lathe([[r + 0.02, y * d / 2], [r + 0.02, y * d / 2 + 0.9]], 18, false); }
  }, 0, -Math.PI / 2);
  pen.ink('main', -0.1); pen.box(w, 0.5, d, 0, h - 0.5, 0, { skip: 'y' });
  pen.at(0, h, 0, () => lane(pen, w, d));
};

/** A pillar of rock in the canyon, and on top of it the ring that the gun turned on. */
export const turret: Look = (pen, box) => {
  const { w, h, d, rnd } = box;
  mesa(pen, { ...box, h: h - 1 });
  plated(pen, w + 0.1, 1, d + 0.1, 0, h - 1, 0, rnd, { bevel: 0.2, edge: 0.14 });
  pen.at(0, h, 0, () => { pen.ink('main', -0.4); pen.lathe([[3, 0.01], [3, 0.03], [2.5, 0.03]], 24, false); pen.ink('main', 0.1); for (let i = 0; i < 12; i++) pen.at(0, 0, 0, () => pen.box(0.3, 0.05, 0.3, 0, 0, 3.4, { skip: 'y' }), (i / 12) * Math.PI * 2); });
  // The breech, where the barrel comes in under the floor.
  plated(pen, 5, 7, 6.6, -w / 2 - 1.2, h - 8.2, 0.8, rnd, { bevel: 0.9 });
  for (const s of [1, -1]) pen.at(-w / 2 - 1.2, 0, 0.8 + s * 3.3, () => boss(pen, 0, h - 5, 1.7, 0, 0.5), s > 0 ? 0 : Math.PI);
};

/** A land ship on its side in the rock. Its wheels hang over the canyon, and one plate of it is what people run on. */
export const hull: Look = (pen, { w, h, d, rnd }) => {
  plated(pen, w, h, d, 0, 0, 0, rnd, { bevel: 1.2, size: 4, edge: 0.08 });
  for (const turn of [0, Math.PI]) pen.at(0, 0, 0, () => {
    for (let x = -w / 2 + 4; x < w / 2 - 2; x += 5.2) { boss(pen, x, 4.4, 2.4, -0.3, 0.7); boss(pen, x, 4.4, 1.2, 0.02, 0.95); }
    pen.ink('main', -0.42); pen.slab([[-w / 2 + 1, 1.2], [w / 2 - 1, 1.2], [w / 2 - 0.4, 2], [-w / 2 + 0.4, 2]], d / 2, d / 2 + 0.9);
    for (let x = -w / 2 + 2; x < w / 2 - 1.5; x += 2.6) { pen.ink(rnd() < 0.6 ? 'lamp' : 'main', -0.5); pen.shape([[x, h - 2.7], [x + 1.4, h - 2.7], [x + 1.4, h - 1.9], [x, h - 1.9]], d / 2 + 0.03); }
  }, turn);
  // What stood on its deck: a bridge without glass, two funnels, a mast that broke.
  pen.at(0, h, 0, () => {
    plated(pen, 11, 6, 6, 10, 0, 0, rnd, { bevel: 0.5 }); plated(pen, 7, 3.4, 5, 11, 6, 0, rnd, { bevel: 0.4 });
    for (const turn of [0, Math.PI]) pen.at(10, 0, 0, () => slots(pen, 0, 4.2, 8, 1.1, 6), turn);
    for (const x of [-3, -8]) { pen.ink('main', -0.24); pen.at(x, 0, 0, () => pen.lathe([[1.9, 0], [1.6, 7], [2, 7.2], [2, 7.9]], 14), 0, 0, 0.18); }
    pen.ink('main', -0.3); pen.tube([[-15, 0, 0], [-15.6, 7, 0]], 0.35, 6); pen.tube([[-15.6, 7, 0], [-11.5, 4, 0.6]], 0.3, 6);
  });
};

/** The kit's plate, with bright armour and a row of lit windows over the band: this wall lies in its own shade on one of the two sides the run can have. */
export const plate: Look = (pen, box) => {
  const { w, h, d, rnd } = box, { high } = bandOf(h);
  wallrun(pen, box);
  runSides(pen, w, d, (l) => {
    for (let x = -l / 2 + 2; x < l / 2 - 1.5; x += 3.4) {
      pen.ink('main', 0.34); pen.box(2.9, 1.5, 0.2, x, high + 0.5, 0.1, { bevel: 0.08, skip: 'z' });
      pen.ink('main', -0.5); pen.box(1.7, 0.62, 0.05, x, high + 0.94, 0.3, { skip: 'z' });
      if (rnd() < 0.7) { pen.ink('lamp'); pen.box(1.4, 0.36, 0.06, x, high + 1.07, 0.32, { skip: 'z' }); }
    }
  });
};

/** Lies across the way, from a crane that is long gone. */
export const girder: Look = (pen, { w, h, d }) => {
  for (const y of [0, h - 0.55]) { pen.ink('main', 0.02); pen.box(w, 0.55, d, 0, y, 0, { bevel: 0.08 }); }
  for (const x of [-w / 2 + 0.25, w / 2 - 0.25]) lattice(pen, [x, 0.4, -d / 2 + 0.3], [x, 0.4, d / 2 - 0.3], 0.5, 0.5, 9, 0.2);
  pen.ink('main', -0.34);
  for (let i = 0, n = 6; i < n; i++) { const a = -d / 2 + (d * i) / n, b = a + d / n, up = i % 2; for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) pen.bar([x, up ? h - 0.4 : 0.4, a], [x, up ? 0.4 : h - 0.4, b], 0.34); }
  pen.box(0.24, h - 1, d, 0, 0.5, 0, { skip: 'yYzZ' });
};
export const leg: Look = (pen, { w, h, d, rnd }) => {
  plated(pen, w, h, d, 0, 0, 0, rnd, { bevel: 0.25, rooted: true });
  for (const x of [w / 2, -w / 2]) pen.at(x, 0, 0, () => pen.quad([-d / 2 + 0.2, 0.6, 0.03], [d / 2 - 0.2, 0.6, 0.03], [d / 2 - 0.2, 1.5, 0.03], [-d / 2 + 0.2, 1.5, 0.03], pen.atlas.cell('hazard')), x > 0 ? Math.PI / 2 : -Math.PI / 2);
};

/** Out of the ravine it came, took hold of the girder, and that was the last thing it did. In the world, `s` as in the content file. */
export function hand(pen: Pen, s: number, rnd: Rnd): void {
  const { banks, high } = FIELD, x = banks[1][0] + 5, y = high + GIRDER.low, at = (a: number, b: number, c: number): V3 => [x + a, y + b, s * c];
  shaft(pen, at(3, -22, 21), at(2.6, -5, 14.5), 6.4, 5.4, -0.2, rnd);
  shaft(pen, at(2.6, -5, 14.5), at(1.6, 0.6, 10.6), 5, 4.2, -0.12, rnd);
  pen.at(x + 1.9, y - 0.8, s * 8, () => plated(pen, 3.4, 3.9, 8.4, 0, 0, 0, rnd, { bevel: 0.9 }));
  for (let f = 0; f < 4; f++) {
    const z = 4.9 + f * 2.05, k = [0.94, 1.06, 1, 0.86][f];
    const line = [at(2, 2.6, z), at(0.4, 3.7 * k, z), at(-1.9, 3.1 * k, z), at(-2.5, 1.2, z), at(-1.8, -0.4 / k, z)];
    for (let i = 0; i < 4; i++) shaft(pen, line[i], line[i + 1], 1.7 - i * 0.16, 1.5 - i * 0.16, i % 2 ? -0.02 : -0.12, rnd);
    for (let i = 1; i < 4; i++) { pen.ink('main', 0.1); pen.at(line[i][0], line[i][1], line[i][2], () => pen.lathe([[0.72, -0.95], [0.86, -0.7], [0.86, 0.7], [0.72, 0.95]], 12), 0, Math.PI / 2); }
  }
  shaft(pen, at(2.6, -0.4, 11.6), at(-1.4, -1.6, 9.4), 2, 1.7, -0.06, rnd);
  shaft(pen, at(-1.4, -1.6, 9.4), at(-3, -0.2, 7.4), 1.7, 1.3, -0.02, rnd);
}
