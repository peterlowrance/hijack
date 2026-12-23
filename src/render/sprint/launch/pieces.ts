// The big things that come down on the deck. Each is drawn standing on its foot with +z away from the ship:
// that side ends up on top once it has fallen, so whatever sticks out there is in nobody's way.
import type { PieceDef } from '../../../game/core/types';
import type { Pen } from '../../kits/pen';
import { cable, chain, lattice } from '../../kits/shapes';
import type { V2 } from '../../kits/types';

type Draw = (pen: Pen, size: PieceDef['size']) => void;

const crane: Draw = (pen, { x: w, y: h }) => {
  const r = w / 2;
  pen.ink('main', -0.2);
  lattice(pen, [0, 0, 0], [0, h, 0], w * 0.92, w * 0.86, 7, 0.26);
  pen.ink('main', -0.36);
  for (const y of [0, h * 0.34, h * 0.68]) pen.box(w, 0.5, w, 0, y, 0, { bevel: 0.08 });
  pen.box(w, 0.9, w, 0, h - 0.9, 0, { bevel: 0.1 });
  pen.ink('main', 0.3);
  for (const y of [h * 0.34, h * 0.68]) pen.box(w * 0.98, 0.14, w * 0.98, 0, y + 0.5, 0);
  for (const y of [h * 0.17, h * 0.5]) for (const s of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) pen.at(0, y, 0, () => pen.quad([-r, 0, r], [r, 0, r], [r, 0.6, r], [-r, 0.6, r], pen.atlas.cell('hazard')), s);
  // The cab low down, where nobody jumps over it, and a short jib right at the tip
  pen.ink('main', -0.12);
  pen.box(2.1, 2.3, 1.8, 0, 1.2, r + 0.8, { bevel: 0.25 });
  for (const s of [-1, 1]) pen.at(s * 1.06, 2, r + 0.8, () => pen.quad([-0.75, 0, 0], [0.75, 0, 0], [0.75, 1, 0], [-0.75, 1, 0], pen.atlas.cell('window')), (s * Math.PI) / 2);
  pen.ink('main', -0.26);
  lattice(pen, [0, h - 0.6, r], [0, h + 1.4, r + 5.5], 1.1, 0.6, 4, 0.18);
  cable(pen, [0, h * 0.6, r], [0, h + 1.5, r + 5.2], -0.5, 0.06, 4);
  pen.ink('main', -0.42);
  pen.at(0, h + 1.2, r + 5.2, () => chain(pen, 3.6, 0.8, 0.15));
};

const funnel: Draw = (pen, { x: w, y: h }) => {
  const r = w / 2;
  pen.ink('main', -0.1);
  pen.lathe([[r, 0], [r * 0.98, h * 0.62]], 14, false);
  pen.ink('main', 0.28);
  pen.lathe([[r * 1.01, h * 0.62], [r * 1.01, h * 0.78]], 14, false);
  pen.ink('main', -0.44);
  pen.lathe([[r * 0.98, h * 0.78], [r * 0.96, h - 0.4]], 14, false);
  pen.lathe([[r * 1.1, h - 0.5], [r * 1.1, h]], 14);
  pen.ink('main', -0.28);
  for (const y of [0, h * 0.3, h * 0.6]) pen.lathe([[r * 1.06, y], [r * 1.06, y + 0.3]], 14);
  // Steam pipes and ladder up its back
  for (const x of [-0.6, 0.6]) pen.cyl(0.16, h + 0.8, x, 0, r + 0.2, 6);
  pen.box(1.8, 0.25, 1.4, 0, h * 0.8, r + 0.4);
};

const mastPole: Draw = (pen, { x: w, y: h }) => {
  const r = w / 2;
  pen.ink('main', -0.22);
  pen.lathe([[r, 0], [r * 0.9, 0.8], [r * 0.62, 1.2], [r * 0.5, h]], 9);
  pen.ink('main', -0.36);
  for (const y of [h * 0.3, h * 0.62]) pen.box(w, 0.5, w, 0, y, 0, { bevel: 0.1 });
  // Yards along the ship, short enough to run past, and a radar that ends up looking at the sky
  pen.box(3, 0.24, 0.24, 0, h * 0.74, 0.3);
  pen.box(2.2, 0.2, 0.2, 0, h * 0.88, 0.3);
  pen.ink('main', -0.08);
  pen.box(1.8, 1.4, 0.4, 0, h * 0.44, r + 0.4, { bevel: 0.1 });
  pen.at(0, h * 0.66, r + 0.7, () => pen.lathe([[0.2, 0], [1.5, 0.6], [1.6, 0.8]], 12, false), 0, Math.PI / 2);
  pen.ink('main', -0.44);
  for (const s of [-1, 1]) cable(pen, [s * 1.4, h * 0.75, 0.3], [0, h, 0.2], 0, 0.05, 1);
  cable(pen, [0, h, 0.2], [0, h * 0.2, r + 3], 0.3, 0.05, 5);
  pen.ink('lamp');
  pen.box(0.5, 0.5, 0.5, 0, h - 0.1, 0);
};

/** A quarter of a hatch: thick steel, striped along its edge, lit from nowhere. */
const plate: Draw = (pen, { x: w, y: h, z: d }) => {
  pen.ink('main', -0.14);
  pen.box(w - 0.06, h, d - 0.06, 0, 0, 0, { bevel: 0.12 });
  pen.ink('main', 0.02);
  pen.box(w - 1.6, 0.05, d - 1.6, 0, h, 0, { skip: 'y' });
  const e = w / 2 - 0.12, a = d / 2 - 0.12, cell = pen.atlas.cell('hazard');
  for (const s of [1, -1]) pen.at(0, h + 0.012, 0, () => pen.quad([-e, 0, a], [e, 0, a], [e, 0, a - 0.55], [-e, 0, a - 0.55], cell), s > 0 ? 0 : Math.PI);
  pen.ink('main', -0.36);
  for (const x of [-w / 4, w / 4]) pen.box(0.5, 0.5, d - 0.6, x, -0.45, 0);
  // Its edge is torn, which only shows once it flies
  const teeth: V2[] = [[e, 0], [-e, 0]];
  for (let i = 0; i <= 10; i++) teeth.push([-e + (2 * e * i) / 10, -(i % 2 ? 1.1 : 0.3)]);
  for (const s of [0, Math.PI]) pen.at(0, 0.1, 0, () => pen.at(0, 0, a - 0.2, () => pen.slab(teeth, -0.08, 0.08, true)), s);
};

const DRAWN: Record<string, Draw> = { crane, funnel, mast: mastPole, plate };

/** Turned so that its +z looks away from the middle of the ship. */
export function drawPiece(pen: Pen, def: PieceDef): void {
  const draw = DRAWN[def.look];
  if (!draw) { console.warn(`${def.id}: nothing drawn for a piece called ${def.look}`); return; }
  pen.at(0, 0, 0, () => draw(pen, def.size), def.from.at.z < 0 ? Math.PI : 0);
}

/** What stays on the deck where a crane or a mast has broken off. */
export function stump(pen: Pen, def: PieceDef): void {
  const r = def.size.x / 2 + 0.25;
  pen.ink('main', -0.36);
  pen.box(r * 2 + 0.3, 0.24, r * 2 + 0.3, 0, 0, 0, { bevel: 0.08 });
  pen.ink('main', -0.24);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; pen.bar([Math.cos(a) * r, 0.2, Math.sin(a) * r], [Math.cos(a) * (r + 0.15), 0.6 + (i % 3) * 0.3, Math.sin(a) * (r + 0.15)], 0.24, 0.12, true); }
}
