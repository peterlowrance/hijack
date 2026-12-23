import { CLOTH, GUN, PLATE, RUBBER, TRIM, abdomen, arms, belt, legs, visorSlit } from './body';
import { rifle } from './grunt';
import { GEAR, type Pen } from './pen';

/** Where the flames come out, from the joint between the shoulders. The left one: the other is its mirror. */
export const NOZZLE = [0.37, -0.5, -0.3] as const;

/** Told from the riflemen by the pack: two yellow tanks fatter than he is and taller than his shoulders, spread wide, with bells under them and fins outside. Short jacket, bare round helmet, goggles. */
export function jetpack(p: Pen): void {
  legs(p, { bulk: 1.08, greaves: 'full' });
  arms(p, { bulk: 1.05, gauntlet: 1.15, pad: 'strap' });
  belt(p, 1, [[-0.19, 0.03], [0.19, 0.03]]);
  abdomen(p, 1);

  p.on('spine2', () => p.ink(TRIM).hull([{ y: -0.02, w: 0.33, d: 0.25, c: 0.07 }, { y: 0.14, w: 0.38, d: 0.27, c: 0.08 }], 'bottom'));
  p.on('spine3', () => {
    p.ink(CLOTH + 0.08).hull([{ y: -0.02, w: 0.37, d: 0.26, c: 0.08 }, { y: 0.12, w: 0.39, d: 0.26, c: 0.08 }, { y: 0.2, w: 0.27, d: 0.2, c: 0.07, z: -0.01 }]);
    // Harness: a big buckle and two straps over the shoulders
    p.ink(PLATE + 0.08).slab([[-0.09, -0.1], [0.09, -0.1], [0.11, 0.02], [0, 0.07], [-0.11, 0.02]], 0.12, 0.175, 0.03);
    for (const s of [-1, 1]) p.ink(TRIM).at(s * 0.125, 0.1, 0.125, -0.3, 0, s * 0.2, () => p.box(0, 0, 0, 0.065, 0.24, 0.035));
    p.ink(GUN).box(0, -0.02, -0.2, 0.52, 0.2, 0.12);
    for (const s of [-1, 1]) p.at(s * 0.31, -0.02, -0.3, 0, 0, s * 0.13, () => {
      p.ink(GEAR).round([{ y: -0.3, r: 0.12 }, { y: -0.24, r: 0.18 }, { y: 0.38, r: 0.18 }, { y: 0.5, r: 0.12 }, { y: 0.56, r: 0.03 }], 10);
      for (const y of [-0.17, 0.27]) p.ink(RUBBER).at(0, y, 0, 0, 0, 0, () => p.round([{ y: -0.028, r: 0.187 }, { y: 0.028, r: 0.187 }], 10));
      p.ink(GUN).round([{ y: -0.47, r: 0.13 }, { y: -0.38, r: 0.075 }, { y: -0.29, r: 0.06 }], 9, 'none');
      p.ink(RUBBER).round([{ y: -0.44, r: 0.1 }, { y: -0.42, r: 0.1 }], 9);
      // Fin, swept down and out
      p.ink(TRIM + 0.04).slab([[s * 0.14, 0.12], [s * 0.3, -0.2], [s * 0.3, -0.36], [s * 0.14, -0.2]].map(([x, y]) => [x, y] as const).sort((a, b) => Math.atan2(a[1] + 0.16, a[0] - s * 0.22) - Math.atan2(b[1] + 0.16, b[0] - s * 0.22)), -0.015, 0.015);
    });
  });

  p.on('head', () => {
    p.ink(CLOTH).round([{ y: -0.09, r: 0.07 }, { y: 0, r: 0.078 }], 7, 'none');
    p.ink(PLATE).round([{ y: 0.03, r: 0.115, rz: 0.13 }, { y: 0.14, r: 0.12, rz: 0.138 }, { y: 0.21, r: 0.09, rz: 0.105 }, { y: 0.245, r: 0.03, rz: 0.04 }], 10, 'top');
    // Goggles, and a breathing mask with a hose to the pack
    p.ink(RUBBER).bar(0.09, 0.165, 0.215, 0.09, 0.1, 0, 0.02);
    visorSlit(p, 0.1, 0.167, 0.165, 0.045);
    p.ink(TRIM).hull([{ y: 0.05, w: 0.13, d: 0.1, c: 0.03, z: 0.11 }, { y: -0.06, w: 0.09, d: 0.1, c: 0.03, z: 0.105 }]);
    p.ink(RUBBER).at(0.075, -0.05, 0.03, 0.9, 0.5, 0, () => p.round([{ y: -0.12, r: 0.026 }, { y: 0.1, r: 0.026 }], 6));
  });
  rifle(p);
}
