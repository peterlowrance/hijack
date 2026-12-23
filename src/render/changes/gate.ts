import { gateBetween } from '../kits/shipyard/backdrop';
import type { Show } from './look';

const UP = { x: 0, y: 1, z: 0 }, HIGH = 7.5;
const p = { x: 0, y: 0, z: 0 };

/** The dock gate gives way between two places along it: sections of the backdrop, which nobody can touch. Call it once. */
export function breakGate({ arena, fx, quake }: Show, z0: number, z1: number): void {
  const { size } = arena.plan;
  for (const name of gateBetween(size, z0, z1)) arena.showEdge(name, false);
  p.x = -size.x / 2 + 0.5;
  const n = Math.max(2, Math.round((z1 - z0) / 5));
  for (let i = 0; i < n; i++) {
    p.z = z0 + ((i + 0.5) / n) * (z1 - z0); p.y = HIGH * (i % 2 ? 0.7 : 0.35);
    fx.debris(p, { x: 0.8, y: 0.5, z: 0 }, 7, 0.4, 13, 0);
    fx.sparks(p, UP, 6, 0xffc93a, 12);
    fx.spray(p, { x: 0.7, y: 0.6, z: 0 }, 1.5, 5, 11);
  }
  p.y = HIGH / 2; p.z = (z0 + z1) / 2;
  quake(p, 0.7, 110);
}
