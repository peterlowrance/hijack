import { Pen, VISOR, type P2 } from './pen';

/** Paint values. Cloth prints mostly black so the armour plates carry the shape. */
export const PLATE = 0.04, TRIM = -0.13, CLOTH = -0.33, GUN = -0.14, RUBBER = -0.4;

export interface Build {
  /** Limb and torso thickness. */
  bulk: number;
  /** Trouser legs: loose cloth or bare plate. */
  greaves: 'full' | 'knee';
}

export function legs(p: Pen, { bulk: b, greaves }: Build): void {
  p.pair('thigh', () => {
    p.ink(CLOTH).round([{ y: 0.06, r: 0.098 * b, rz: 0.11 * b }, { y: -0.14, r: 0.1 * b, rz: 0.108 * b, x: 0.008 }, { y: -0.42, r: 0.072 * b, rz: 0.078 * b }], 7, 'none');
    if (greaves === 'full') {
      p.ink(PLATE).at(0.035, -0.17, 0.035, 0, 0.5, 0, () =>
        p.hull([{ y: 0.12, w: 0.17 * b, d: 0.13 * b, c: 0.035, z: 0.02 }, { y: -0.12, w: 0.14 * b, d: 0.12 * b, c: 0.03, z: 0.025 }]));
    }
  });
  p.pair('calf', () => {
    p.ink(CLOTH).round([{ y: 0.05, r: 0.077 * b, rz: 0.08 * b }, { y: -0.13, r: 0.078 * b, rz: 0.088 * b, z: -0.015 }, { y: -0.36, r: 0.058 * b, z: -0.005 }], 7, 'none');
    p.ink(PLATE).slab([[-0.062 * b, -0.075], [0, -0.115], [0.062 * b, -0.075], [0.07 * b, 0.05], [0.035 * b, 0.095], [-0.035 * b, 0.095], [-0.07 * b, 0.05]], 0.01, 0.115 * b, 0.028);
    if (greaves === 'full') {
      p.ink(PLATE).hull([{ y: -0.12, w: 0.135 * b, d: 0.12 * b, c: 0.035, z: 0.032 }, { y: -0.35, w: 0.11 * b, d: 0.115 * b, c: 0.03, z: 0.024 }]);
    }
  });
  p.pair('foot', () => {
    // Boot: cuff and a blocky foot, with a heavy sole.
    p.ink(TRIM).hull([{ y: 0.13, w: 0.135 * b, d: 0.145 * b, c: 0.035, z: 0.0 }, { y: -0.02, w: 0.115 * b, d: 0.16, c: 0.03, z: 0.015 }, { y: -0.075, w: 0.115 * b, d: 0.21, c: 0.025, z: 0.025 }], 'top');
    p.ink(RUBBER).hull([{ y: -0.07, w: 0.125 * b, d: 0.225, c: 0.025, z: 0.022 }, { y: -0.104, w: 0.125 * b, d: 0.225, c: 0.025, z: 0.022 }], 'bottom');
  });
  p.pair('ball', () => {
    p.ink(TRIM).hull([{ y: 0.055, w: 0.09 * b, d: 0.07, c: 0.02, z: -0.02 }, { y: -0.015, w: 0.12 * b, d: 0.17, c: 0.035, z: 0.015 }], 'both');
  });
}

export interface Sleeve { gauntlet: number; bulk: number; pad?: 'round' | 'plate' | 'strap' }

export function arms(p: Pen, { gauntlet, bulk: b, pad }: Sleeve): void {
  p.pair('arm', () => {
    p.ink(CLOTH + 0.04).round([{ y: 0.055, r: 0.07 * b }, { y: -0.08, r: 0.076 * b }, { y: -0.29, r: 0.056 * b }], 7, 'top');
    if (pad === 'round') {
      p.ink(PLATE).at(0.018, 0.0, 0.0, 0, 0, 0.12, () =>
        p.hull([{ y: 0.095, w: 0.09, d: 0.12, c: 0.03, x: -0.012 }, { y: 0.055, w: 0.18, d: 0.2, c: 0.055 }, { y: -0.075, w: 0.2, d: 0.21, c: 0.05, x: 0.008 }, { y: -0.115, w: 0.2, d: 0.21, c: 0.05, x: 0.014 }]));
    } else if (pad === 'plate') {
      p.ink(PLATE).at(0.035, 0.03, 0, 0, 0, 0.42, () =>
        p.hull([{ y: 0.1, w: 0.12, d: 0.15, c: 0.04, x: -0.02 }, { y: 0.04, w: 0.19, d: 0.24, c: 0.05 }, { y: -0.14, w: 0.13, d: 0.21, c: 0.04, x: 0.045 }]));
      p.ink(TRIM).at(0.05, -0.13, 0, 0, 0, 0.12, () => p.hull([{ y: 0.03, w: 0.13, d: 0.18, c: 0.04 }, { y: -0.035, w: 0.12, d: 0.165, c: 0.04 }]));
    } else if (pad === 'strap') {
      p.ink(TRIM).at(0.045, -0.09, 0.01, 0, 0, 0.08, () => p.box(0.015, 0, 0, 0.05, 0.11, 0.09));
    }
  });
  p.pair('fore', () => {
    p.ink(CLOTH + 0.04).round([{ y: 0.05, r: 0.06 * b }, { y: -0.08, r: 0.062 * b }, { y: -0.25, r: 0.045 * b }], 7, 'none');
    p.ink(PLATE).hull([{ y: -0.06, w: 0.135 * gauntlet, d: 0.145 * gauntlet, c: 0.035 }, { y: -0.235, w: 0.1 * gauntlet, d: 0.11 * gauntlet, c: 0.028 }]);
  });
  p.pair('hand', () => {
    // A closed fist around whatever runs along Z. The palm is on the inside.
    p.ink(TRIM).hull([{ y: 0.03, w: 0.075, d: 0.085, c: 0.02 }, { y: -0.045, w: 0.09, d: 0.11, c: 0.025, x: 0.006 }], 'both');
    p.ink(TRIM).hull([{ y: -0.045, w: 0.095, d: 0.105, c: 0.012, x: -0.004 }, { y: -0.12, w: 0.08, d: 0.1, c: 0.02, x: -0.012 }], 'both');
    for (const z of [-0.026, 0.026]) p.ink(TRIM).box(-0.012, -0.119, z, 0.082, 0.02, 0.044);
    p.ink(TRIM).at(-0.035, -0.05, 0.055, 0.5, 0, -0.35, () => p.box(0, -0.03, 0, 0.035, 0.075, 0.032));
  });
}

/** Coat panels, waist to knee. `length` in metres, `flare` at the hem. */
export function coat(p: Pen, length: number, flare: number, paint: number, quilted = false): void {
  const loose = (top: number) => (y: number) => Math.min(Math.max((top - y) / length, 0), 1) ** 1.5;
  for (const front of [true, false]) {
    const z = front ? 1 : -1;
    p.pair(front ? 'skirtF' : 'skirtB', () => {
      const rows = quilted ? 3 : 2;
      for (let i = 0; i < rows; i++) {
        const y0 = -0.02 - (length * i) / rows, y1 = -0.02 - (length * (i + 1)) / rows + (quilted ? 0.006 : -0.012);
        const w = (y: number) => 0.2 + (flare * -y) / length;
        const shape = (y: number, grow: number) => ({ y, w: w(y) + grow, d: 0.055, c: 0.02, x: 0.02 + (flare * -y) / length / 2.4, z: z * (0.012 - y * 0.05) });
        p.ink(paint + (quilted && i % 2 ? 0.08 : 0), loose(1.0)).hull([shape(y0, 0), shape(y1, 0.012)], 'bottom');
      }
    });
  }
}

export function belt(p: Pen, bulk: number, pouches: P2[]): void {
  p.on('pelvis', () => {
    p.ink(CLOTH).hull([{ y: 0.14, w: 0.3 * bulk, d: 0.21 * bulk, c: 0.06, z: 0.045 }, { y: -0.05, w: 0.33 * bulk, d: 0.24 * bulk, c: 0.07, z: 0.045 }, { y: -0.13, w: 0.2 * bulk, d: 0.17 * bulk, c: 0.05, z: 0.045 }]);
    p.ink(TRIM).hull([{ y: 0.115, w: 0.345 * bulk, d: 0.255 * bulk, c: 0.07, z: 0.045 }, { y: 0.045, w: 0.355 * bulk, d: 0.265 * bulk, c: 0.07, z: 0.045 }]);
    p.ink(PLATE).box(0, 0.08, 0.045 + 0.137 * bulk, 0.085, 0.066, 0.03);
    for (const [x, z] of pouches) p.ink(TRIM).box(x, 0.045, z, 0.085, 0.125, 0.075);
  });
}

export function abdomen(p: Pen, b: number, paint = CLOTH): void {
  p.on('spine1', () => {
    p.ink(paint).hull([{ y: -0.02, w: 0.31 * b, d: 0.215 * b, c: 0.07, z: 0.01 }, { y: 0.17, w: 0.33 * b, d: 0.225 * b, c: 0.07, z: 0.005 }], 'none');
  });
}

export const visorSlit = (p: Pen, y: number, z: number, w: number, h: number): void => {
  p.ink(VISOR).box(0, y, z, w, h, 0.012);
};
