import { createSeededRandom } from '../../../game/random';
import type { PieceDef } from '../../../game/core/types';
import { mesa } from '../../kits/graveyard/sand';
import type { Pen } from '../../kits/pen';
import type { SprintSet } from '../set';
import { lane } from '../../kits/graveyard/changed';
import { girder, hull, leg, plate, ramp, turret } from './arms';
import { FootstepsBeats, loose } from './beats';
import { back, skull } from './bones';
import { concrete, field, lights, paintField } from './field';

const slab = (pen: Pen, { id, size: { x, y, z } }: PieceDef): void => {
  const rnd = createSeededRandom(id.charCodeAt(5) * 31), along = x > z ? 0 : Math.PI / 2, long = Math.max(x, z);
  if (id !== 'slab.0') { concrete(pen, x, y, z, rnd); lit(pen, y, z, x); return; }
  // The one that becomes a slope lies along its z, and is as long as three.
  pen.at(0, 0, 0, () => { for (const k of [-1, 0, 1]) pen.at((k * long) / 3, 0, 0, () => concrete(pen, long / 3, y, Math.min(x, z), rnd)); lit(pen, y, Math.min(x, z), long); }, along);
};
/** The lit lane of the road goes on over them, and breaks up with them. */
const lit = (pen: Pen, y: number, wide: number, long: number): void => pen.at(0, y + 0.02, 0, () => lane(pen, wide, long), -Math.PI / 2);
/** Broken out of the road and stood on end: as wide as its x, as high as its y. Bent iron sticks out of the top, and what was the lane on it points to the way through. */
const heap = (pen: Pen, { id, size: { x, y, z } }: PieceDef): void => {
  const rnd = createSeededRandom(id.length * 977);
  for (let i = 0; i < 3; i++) {
    const w = x / 3, at = (i - 1) * w, tall = y - [0, 0.5, 0.2][i];
    pen.at(at, tall / 2, 0, () => pen.at(0, 0, 0, () => pen.at(0, -z / 2, 0, () => concrete(pen, w - 0.06, z, tall, rnd)), 0, Math.PI / 2), 0, 0, (rnd() - 0.5) * 0.06);
    pen.ink('main', -0.44);
    for (let j = 0; j < 3; j++) { const u = at + (j - 1) * w * 0.3, l = 0.5 + rnd() * 0.7; pen.tube([[u, tall - 0.2, 0], [u, tall + l * 0.6, 0], [u + (rnd() - 0.5) * 0.8, tall + l, (rnd() - 0.5) * 0.7]], 0.07, 5); }
  }
  pen.ink('lamp');
  for (const k of [1, -1]) pen.at(0, y * 0.62, 0, () => { for (const u of [-2.9, 0, 2.9]) pen.shape([[u - 0.9, 0.9], [u - 0.1, 0.9], [u + 0.8, 0], [u - 0.1, -0.9], [u - 0.9, -0.9], [u, 0]].map(([a, b]) => [k * a, b] as const), z / 2 + 0.05); }, k > 0 ? 0 : Math.PI);
};
const nothing = (): void => {};

export const FOOTSTEPS: SprintSet = {
  dressing: (plan) => ({ paintGround: paintField, backdrop: field(plan) }),
  // The boxes beside the mouth, those that nobody sees, and the foot itself are drawn with what they belong to.
  looks: { edge: nothing, jaw: nothing, skull, spine: back, ramp, turret, hull, girder, grip: leg, wallrun: plate, bank: mesa, crest: mesa, drift: mesa, side: mesa, cliff: mesa },
  pieces: { slab, heap, foot: nothing, fill: nothing },
  lights, loose,
  beats: (on) => new FootstepsBeats(on),
};
