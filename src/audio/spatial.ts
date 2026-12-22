// Where a sound is, turned into level, pan and dullness. Pure maths.

export interface Point { x: number; y: number; z: number }

export interface Heard {
  gain: number;
  /** -1 left .. 1 right. */
  pan: number;
  /** Low-pass cutoff in Hz. */
  cutoff: number;
}

export interface Ears {
  x: number; y: number; z: number;
  /** Unit forward direction on the ground. */
  fx: number; fz: number;
}

/** Past this a sound that is not a warning is not worth a voice. */
export const FAR = 160;

/**
 * Fills `out`. `ref` is the distance that still plays at full level; `clear`
 * sounds (warnings) keep a floor and stay bright so their direction reads.
 */
export function hear(ears: Ears, p: Point, ref: number, clear: boolean, out: Heard): Heard {
  const dx = p.x - ears.x, dy = p.y - ears.y, dz = p.z - ears.z;
  const flat = Math.hypot(dx, dz);
  const d = Math.hypot(flat, dy);
  let gain = ref / (ref + Math.max(0, d - ref));
  // Right-hand direction for a y-up world is (-fz, 0, fx).
  const side = flat > 1e-3 ? (dx * -ears.fz + dz * ears.fx) / flat : 0;
  const front = flat > 1e-3 ? (dx * ears.fx + dz * ears.fz) / flat : 1;
  // Very close sounds sit in the middle.
  out.pan = side * 0.9 * Math.min(1, flat / 3);
  // Stereo cannot say "behind", so behind is duller and a little quieter.
  const back = Math.max(0, -front) * Math.min(1, flat / 3);
  let cutoff = Math.max(1400, 20000 * Math.exp(-Math.max(0, d - ref) / 55)) * (1 - 0.7 * back);
  gain *= 1 - 0.2 * back;
  if (clear) {
    gain = Math.max(0.35, gain);
    cutoff = Math.max(back > 0.3 ? 3000 : 9000, cutoff);
  } else if (d > FAR) gain = 0;
  out.gain = gain;
  out.cutoff = cutoff;
  return out;
}
