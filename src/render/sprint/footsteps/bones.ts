// The dead titan the way goes through: in between its teeth, up its neck and along its back, with its ribs standing on both sides.
import { FIELD } from '../../../game/content/sprints/graveyard.footsteps';
import { lane } from '../../kits/graveyard/changed';
import { shaft } from '../../kits/graveyard/giants';
import { boss, cells, plated, slots, type Rnd } from '../../kits/graveyard/steel';
import { spine } from '../../kits/graveyard/wrecks';
import type { Pen } from '../../kits/pen';
import type { Look, V2, V3 } from '../../kits/types';

const { skull: { half, gap, roof, high } } = FIELD;

/** The head seen from the front with its mouth wide open, `k` of its full size. */
const face = (k: number): V2[] => {
  const right: V2[] = [[half * k, 0], [half * 1.02 * k, high * 0.3 * k], [half * k, high * 0.6 * k], [half * 0.84 * k, high * 0.84 * k], [half * 0.5 * k, high * 0.98 * k]];
  const mouth: V2[] = [[-gap, 0], [-gap, roof - 1.2], [-gap + 0.9, roof], [gap - 0.9, roof], [gap, roof - 1.2], [gap, 0]];
  return [...right, ...[...right].reverse().map(([x, y]): V2 => [-x, y]), ...mouth];
};

/** The head, looking at whoever comes. Drawn by the box over the mouth; the ones beside it only stop people. */
export const skull: Look = (pen, { w }) => pen.at(0, -roof, 0, () => {
  const f = w / 2;
  // Its face, the widest part of it, and the back of the head.
  for (const [z0, z1, k, v] of [[f - 2.6, f, 0.93, -0.06], [-f + 3.4, f - 2.6, 1, -0.15], [-f, -f + 3.4, 0.9, -0.2]] as const) { pen.ink('main', v); pen.slab(face(k), z0, z1, true); }
  // Dark inside, with the bows of its palate.
  pen.ink('main', -0.46);
  for (const k of [1, -1]) pen.quad([k * (gap - 0.03), 0, k * f], [k * (gap - 0.03), 0, -k * f], [k * (gap - 0.03), roof - 1.2, -k * f], [k * (gap - 0.03), roof - 1.2, k * f]);
  pen.quad([-gap + 0.9, roof - 0.03, f], [-gap + 0.9, roof - 0.03, -f], [gap - 0.9, roof - 0.03, -f], [gap - 0.9, roof - 0.03, f]);
  for (let z = -f + 2; z < f - 2; z += 2.4) { pen.ink('main', -0.28); for (const k of [1, -1]) pen.box(0.3, roof - 1, 0.7, k * (gap - 0.12), 0, z, { skip: 'yz' }); pen.box(gap * 2 - 1.6, 0.3, 0.7, 0, roof - 0.32, z, { skip: 'Y' }); }
  pen.at(0, 0, f, () => {
    for (const s of [1, -1]) {
      // Sockets, slanted towards the nose under a brow that hangs over them. One still has a crack of glass in it.
      const eye: V2[] = [[1.1, 7.1], [2.2, 6.6], [4.3, 6.9], [5.2, 8.1], [4.9, 9.1], [3.2, 8.9], [1.4, 7.9]];
      pen.ink('main', 0.06); pen.shape(eye.map(([x, y]): V2 => [s * (3.1 + (x - 3.1) * 1.16), 7.9 + (y - 7.9) * 1.24]), 0.03);
      pen.ink('main', -0.5); pen.shape(eye.map(([x, y]): V2 => [s * x, y]), 0.06);
      if (s > 0) { pen.ink('main', -0.1); pen.shape([[2.3, 6.9], [2.9, 7], [3.9, 8.8], [3.4, 8.7]], 0.09); pen.shape([[3.4, 7], [3.7, 7.1], [4.4, 8.5], [4.2, 8.7]], 0.09); }
      pen.ink('main', -0.02); pen.slab([[s * 0.3, 7.9], [s * 1.5, 8.2], [s * 5.4, 9.7], [s * 5.7, 10.9], [s * 3.6, 11], [s * 0.3, 9.5]], 0, 1.1);
      // Cheekbones, jaw and its bolts
      pen.ink('main', -0.08); pen.slab([[s * 1.6, 6], [s * 3.8, 6.1], [s * 5.7, 7.2], [s * 5.9, 5.8], [s * 4.4, 4.7], [s * gap, 4.9]], 0, 0.7);
      pen.ink('main', -0.24); pen.slab([[s * gap, 0.2], [s * 5.7, 0.2], [s * 5.8, 4.2], [s * 4.6, 4.6], [s * gap, 4.4]], 0, 0.3);
      boss(pen, s * 4.7, 1.3, 0.5, 0.1, 0.45);
      slots(pen, s * 4.65, 2.9, 1.5, 1.4, 4);
    }
    // Its teeth: the upper row still hangs, two of the lower ones stand beside the way.
    for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.86, l = [0.9, 1.25, 0.8, 1.35, 1.1, 0.6, 1.2][i]; pen.ink('main', i % 2 ? 0.26 : 0.18); pen.slab([[x - 0.38, roof + 0.5], [x - 0.34, roof - l], [x + 0.1, roof - l - 0.25], [x + 0.36, roof - l + 0.1], [x + 0.38, roof + 0.5]], -0.3, 0.55, true); }
    for (const s of [1, -1]) { pen.ink('main', 0.2); pen.slab([[s * 2.75, 0], [s * 3.5, 0], [s * 3.4, 1.4], [s * 2.95, 1.1]], -0.3, 0.55, true); }
    pen.ink('main', -0.4); pen.shape([[-0.75, 6.2], [-0.15, 6.5], [0.15, 6.5], [0.75, 6.2], [0.25, 7.8], [-0.25, 7.8]], 0.04);
  });
  // Ears, a crest, and the plate it was hit on
  for (const s of [1, -1]) pen.at(s * half, 6.6, -0.5, () => { pen.ink('main', 0.04); pen.lathe([[2, 0], [2, 0.5], [1.6, 0.8]], 16); pen.ink('main', -0.5); pen.lathe([[0.95, 0.8], [0.9, 0.85]], 14); }, 0, 0, -s * Math.PI / 2);
  pen.ink('main', 0.06); pen.box(1.5, 0.9, w - 3, 0, high * 0.98 - 0.2, -0.4, { bevel: 0.35, skip: 'y' });
}, -Math.PI / 2);

/** One rib on each side: up and out from the bone, and in again high over whoever runs there. The sky shows between their ends. */
function ribs(pen: Pen, x: number, tall: number, short: number, rnd: Rnd): void {
  const line: V3[] = [[0, 1.1, 2.4], [0.2, 2.6, 5], [0.6, 5.4, 6.7], [1.1, 8.2, 6.5], [1.6, 10.4, 5], [2, 11.7, 3]];
  for (const s of [1, -1]) {
    const n = s === Math.sign(short) ? 3 : 5, at = ([a, b, c]: V3): V3 => [x + a, b * tall, s * c];
    for (let i = 0; i < n; i++) shaft(pen, at(line[i]), at(line[i + 1]), 1.35 - i * 0.19, 1.16 - i * 0.19, i % 2 ? 0.04 : -0.04, rnd);
  }
}
/** A few vertebrae and their ribs. */
export const back: Look = (pen, box) => {
  const { w, rnd } = box, n = Math.max(2, Math.round(w / 3.4));
  spine(pen, box);
  for (let i = 0; i < n; i++) ribs(pen, ((i + 0.5) / n - 0.5) * w - 0.6, 0.86 + rnd() * 0.18, rnd() < 0.3 ? rnd() - 0.5 : 0, rnd);
};

/** From its throat up to its back. */
export const neck = (pen: Pen, w: number, h: number, d: number, rnd: Rnd): void => {
  pen.tiled([-w / 2, h, d / 2], [w / 2, h, d / 2], [w / 2, h, -d / 2], [-w / 2, h, -d / 2], 3, cells(pen, 'rust', rnd), rnd);
  for (let i = 0, n = Math.round(d / 1.6); i < n; i++) { const z = ((i + 0.5) / n - 0.5) * d; for (const s of [1, -1]) plated(pen, 1, 1.5, 1.25, s * (w / 2 - 0.1), h - 1.4, z, rnd, { bevel: 0.25 }); }
  pen.ink('main', -0.36); pen.box(w - 0.4, 1.6, d, 0, h - 1.7, 0, { skip: 'Y' });
  pen.at(0, h, 0, () => lane(pen, w - 1.4, d - 0.6));
};
