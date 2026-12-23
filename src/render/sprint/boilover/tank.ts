// The main tank, and what the Distiller does to it: cracks that glow after the first blow, a hole with acid coming out of it after the second.
import { TOWER } from '../../../game/content/sprints/refinery.boilover';
import type { Pen } from '../../kits/pen';
import { vat } from '../../kits/refinery/plant';
import { pour, seams } from '../../kits/refinery/torn';
import type { V2 } from '../../kits/types';
import { spot, type Item } from '../stage';

const { tank, foot, floor } = TOWER, HIGH = tank.high - floor;
/** Drawn round its own middle, standing on the floor of the pit. */
export const mainTank = (pen: Pen, rnd: () => number): void => {
  vat(pen, { w: tank.r * 2, h: HIGH, d: tank.r * 2, rnd, atlas: pen.atlas, occupied: () => false });
};

/** What it looks like after each blow, by the place in the list. Its beats know which side of the way it stands on. */
export const WOUND = { cracked: 0, burst: 1, hole: 2, count: 3 } as const;
export function wounds(rnd: () => number): Item[] {
  const at = spot(0, 0, 0);
  return [
    { key: 'cracked', at, draw: (pen) => seams(pen, tank.r * 2, HIGH, 2, rnd) },
    { key: 'burst', at, draw: (pen) => seams(pen, tank.r * 2, HIGH, 3, rnd) },
    { key: 'hole', at, draw: (pen) => hole(pen, rnd) },
  ];
}
/** On the face at +z: a torn mouth as high as a titan, and all of it coming out. */
function hole(pen: Pen, rnd: () => number): void {
  const y = 9.5, w = 6;
  pen.at(0, 0, tank.r + 0.2, () => {
    const lip: V2[] = Array.from({ length: 17 }, (_, i) => { const a = (i / 17) * Math.PI * 2, r = i % 2 ? 1.22 : 0.98; return [Math.cos(a) * w * 0.62 * r, y + Math.sin(a) * 3.1 * r]; });
    pen.ink('main', 0.3); pen.shape(lip, 0.06);
    pen.ink('main', -0.5); pen.shape(lip.map(([x, v]) => [x * 0.86, y + (v - y) * 0.84] as V2), 0.12);
    pen.at(0, 0, 0.1, () => pour(pen, w, y + 0.4, rnd));
  });
}

/** The matrix of the tank for whoever puts a wound on it: turned to face the way. */
export const tankAt = (side: number): ReturnType<typeof spot> => spot(tank.x, floor + foot, side * tank.z, side > 0 ? 0 : Math.PI);
