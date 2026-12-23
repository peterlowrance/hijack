// How far every spot on a flat surface is from the nearest thing that sticks out of it, for the foam round it.
import type { PlanSolid } from '../kits/types';

/** Metres between two spots, and the farthest that is told apart. */
export const CELL = 0.25, FAR = 4;
export interface Field { x: number; z: number; w: number; d: number; across: number; down: number }

export const fieldOf = (x: number, z: number, w: number, d: number): Field => ({ x: x - w / 2, z: z - d / 2, w, d, across: Math.ceil(w / CELL), down: Math.ceil(d / CELL) });

/** One byte a spot, 255 for `FAR` or more. Every yield is a point where a long build may pause. */
export function* shoreOf(f: Field, solids: readonly PlanSolid[], level: number): Generator<void, Uint8Array> {
  const { across, down } = f, cells = new Float32Array(across * down).fill(FAR);
  for (const { c, h, yaw = 0, pitch = 0 } of solids) {
    const s = Math.sin(yaw), k = Math.cos(yaw), sp = Math.sin(pitch), kp = Math.cos(pitch), reach = Math.hypot(h.x, h.y, h.z), y = level - c.y;
    if (Math.abs(y) > reach) continue;
    const from = (at: number, low: number): number => Math.max(0, Math.floor((at - reach - low) / CELL)), to = (at: number, low: number, most: number): number => Math.min(most, Math.ceil((at + reach - low) / CELL));
    for (let j = from(c.z, f.z), jj = to(c.z, f.z, down); j < jj; j++) for (let i = from(c.x, f.x), ii = to(c.x, f.x, across); i < ii; i++) {
      // The same turn as toSolid in src/game/collision/solids.ts, the other way round.
      const x = f.x + (i + 0.5) * CELL - c.x, z = f.z + (j + 0.5) * CELL - c.z, along = x * s + z * k;
      if (Math.abs(x * k - z * s) <= h.x && Math.abs(y * kp + along * sp) <= h.y && Math.abs(along * kp - y * sp) <= h.z) cells[j * across + i] = 0;
    }
  }
  yield;
  // Two sweeps, each spot asking the neighbours that have been done already.
  const straight = CELL, slant = CELL * Math.SQRT2, ask = (i: number, j: number, di: number, dj: number, more: number): void => {
    const x = i + di, z = j + dj;
    if (x < 0 || z < 0 || x >= across || z >= down) return;
    const n = j * across + i, d = cells[z * across + x] + more;
    if (d < cells[n]) cells[n] = d;
  };
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) { ask(i, j, -1, 0, straight); ask(i, j, 0, -1, straight); ask(i, j, -1, -1, slant); ask(i, j, 1, -1, slant); }
  yield;
  for (let j = down - 1; j >= 0; j--) for (let i = across - 1; i >= 0; i--) { ask(i, j, 1, 0, straight); ask(i, j, 0, 1, straight); ask(i, j, 1, 1, slant); ask(i, j, -1, 1, slant); }
  yield;
  return Uint8Array.from(cells, (d) => Math.min(255, Math.round((d / FAR) * 255)));
}
