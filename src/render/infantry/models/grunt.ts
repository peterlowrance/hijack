import { CLOTH, GUN, PLATE, RUBBER, TRIM, abdomen, arms, belt, coat, legs, visorSlit } from './body';
import type { Pen } from './pen';

/** docs/concept/05-enemies/grunt-rifle.jpg: box visor on a flat-topped helmet, round pads, long coat. */
export function grunt(p: Pen): void {
  legs(p, { bulk: 1.05, greaves: 'knee' });
  arms(p, { bulk: 1.12, gauntlet: 1.08, pad: 'round' });
  belt(p, 1, [[-0.18, 0.05], [0.19, 0.02]]);
  coat(p, 0.44, 0.11, TRIM + 0.02);
  abdomen(p, 1);

  p.on('spine2', () => p.ink(TRIM).hull([{ y: 0.0, w: 0.33, d: 0.25, c: 0.07, z: 0.005 }, { y: 0.14, w: 0.38, d: 0.28, c: 0.08, z: 0.002 }], 'bottom'));
  p.on('spine3', () => {
    p.ink(CLOTH + 0.06).hull([{ y: -0.02, w: 0.36, d: 0.26, c: 0.08 }, { y: 0.12, w: 0.39, d: 0.27, c: 0.08 }, { y: 0.2, w: 0.27, d: 0.2, c: 0.07, z: -0.01 }]);
    // Chest plate with a shallow keel
    p.ink(PLATE + 0.08).at(0, 0.04, 0.0, -0.3, 0, 0, () => p.slab([[-0.155, -0.02], [-0.1, -0.085], [0.1, -0.085], [0.155, -0.02], [0.165, 0.06], [0.09, 0.1], [-0.09, 0.1], [-0.165, 0.06]], 0.09, 0.175, 0.04));
    // Harness straps
    for (const s of [-1, 1]) p.ink(TRIM).at(s * 0.115, 0.14, 0.085, -0.5, 0, s * 0.14, () => p.box(0, 0.0, 0, 0.055, 0.17, 0.045));
    // Tall collar the chin sinks into
    p.ink(TRIM).hull([{ y: 0.15, w: 0.26, d: 0.25, c: 0.07, z: 0.01 }, { y: 0.255, w: 0.23, d: 0.23, c: 0.065, z: 0.02 }]);
    // Field pack
    p.ink(TRIM).hull([{ y: -0.08, w: 0.25, d: 0.12, c: 0.03, z: -0.18 }, { y: 0.13, w: 0.23, d: 0.1, c: 0.03, z: -0.17 }]);
    p.ink(CLOTH).at(0, 0.165, -0.18, 0, 0, Math.PI / 2, () => p.round([{ y: -0.15, r: 0.05 }, { y: 0.15, r: 0.05 }], 7));
  });

  p.on('head', () => {
    p.ink(CLOTH).round([{ y: -0.09, r: 0.07 }, { y: 0.0, r: 0.075 }], 7, 'none');
    p.ink(PLATE).hull([{ y: -0.01, w: 0.19, d: 0.23, c: 0.05, z: 0.005 }, { y: 0.12, w: 0.215, d: 0.265, c: 0.055, z: 0.01 }, { y: 0.21, w: 0.2, d: 0.25, c: 0.05, z: 0.008 }, { y: 0.245, w: 0.15, d: 0.19, c: 0.045, z: 0.0 }]);
    // Visor box, wider than the face, with its black slit
    p.ink(PLATE).bar(0.09, 0.195, 0.235, 0.085, 0.115, 0, 0.012);
    visorSlit(p, 0.113, 0.197, 0.17, 0.034);
    // Jaw guard
    p.ink(TRIM).hull([{ y: 0.07, w: 0.15, d: 0.1, c: 0.03, z: 0.115 }, { y: -0.04, w: 0.11, d: 0.09, c: 0.03, z: 0.1 }]);
    for (const s of [-1, 1]) p.ink(TRIM).at(s * 0.11, 0.075, -0.01, 0, 0, Math.PI / 2, () => p.round([{ y: -0.02, r: 0.05 }, { y: 0.02, r: 0.045 }], 7));
  });
  rifle(p);
}

export function rifle(p: Pen): void {
  p.on('weapon', () => {
    p.ink(GUN + 0.08).bar(-0.09, 0.4, 0.07, 0.105, 0.065, 0, 0.018);
    p.ink(GUN).bar(0.2, 0.58, 0.078, 0.062, 0.035, 0, 0.014);
    p.ink(GUN + 0.12).bar(-0.02, 0.46, 0.042, 0.032, 0.132);
    // Stock
    p.ink(GUN).at(0, 0.055, 0, Math.PI / 2, 0, 0, () => p.hull([{ y: -0.08, w: 0.055, d: 0.08 }, { y: -0.31, w: 0.05, d: 0.15, z: 0.028 }]));
    p.ink(RUBBER).bar(-0.335, -0.31, 0.054, 0.155, 0.028);
    p.ink(RUBBER).at(0, -0.045, -0.012, 0.28, 0, 0, () => p.box(0, 0, 0, 0.042, 0.12, 0.055));
    p.ink(RUBBER).pipe([[0.58, 0.021], [0.72, 0.021]], 0.075, 0, 6, 'none');
    p.ink(GUN).pipe([[0.72, 0.033], [0.84, 0.03]], 0.075, 0, 6);
    p.ink(GUN).box(0, 0.125, 0.56, 0.018, 0.06, 0.03);
  });
  p.on('prop', () => p.ink(GUN + 0.04).at(0, 0, 0, 0.16, 0, 0, () => p.box(0, -0.055, 0, 0.044, 0.17, 0.085)));
}
