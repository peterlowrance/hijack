// The green marks that are the same on every run up to a boss: what to hook, and what gives back health.
import type { Pen } from '../kits/pen';

/** Green is nobody's but the way on: the gate, the beam to hook, health. */
export const GO = 0x2dff7c;

/** A ring to throw the hook at, facing whoever comes from -x, with arrows pointing in at it from both sides. */
export function hookMark(pen: Pen): void {
  pen.ink('lamp');
  pen.at(0, 0, 0, () => {
    const ring = (r: number, t: number): void => pen.one(() => { for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, b = ((i + 1) / 20) * Math.PI * 2; pen.quad([Math.cos(a) * r, Math.sin(a) * r, 0], [Math.cos(a) * (r + t), Math.sin(a) * (r + t), 0], [Math.cos(b) * (r + t), Math.sin(b) * (r + t), 0], [Math.cos(b) * r, Math.sin(b) * r, 0]); } });
    ring(0.95, 0.32);
    pen.box(0.7, 0.7, 0.05, 0, -0.35, 0, { skip: 'z' });
    for (const s of [1, -1]) for (let i = 0; i < 2; i++) pen.shape([[s * (2.2 + i * 1.7), 0.7], [s * (1.5 + i * 1.7), 0], [s * (2.2 + i * 1.7), -0.7], [s * (2.75 + i * 1.7), -0.7], [s * (2.05 + i * 1.7), 0], [s * (2.75 + i * 1.7), 0.7]]);
  }, -Math.PI / 2);
}

/** Big enough to be seen from the far end of the deck. */
const CASE = 1.7;
/** A cross on a flat case. */
export function healthCase(pen: Pen): void {
  pen.at(0, 0, 0, () => {
    pen.ink('main', 0.3);
    pen.box(1.1, 0.8, 0.5, 0, 0, 0, { bevel: 0.12 });
    pen.ink('main', -0.4);
    pen.box(0.5, 0.14, 0.14, 0, 0.8, 0);
  }, 0, 0, 0, CASE);
}
export function healthCross(pen: Pen): void {
  pen.ink('lamp');
  for (const s of [0, Math.PI]) pen.at(0, 0.4 * CASE, 0, () => pen.one(() => { pen.box(0.5, 0.17, 0.03, 0, -0.085, 0.27, { skip: 'z' }); pen.box(0.17, 0.5, 0.03, 0, -0.25, 0.27, { skip: 'z' }); }), s, 0, 0, CASE);
}
