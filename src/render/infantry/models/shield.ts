import { CLOTH, GUN, PLATE, RUBBER, TRIM, abdomen, arms, belt, legs } from './body';
import { VISOR, type Pen } from './pen';

/** docs/concept/05-enemies/shield-trooper.jpg: peaked helmet, breathing mask, full plate, tall faceted shield. */
export function shieldTrooper(p: Pen): void {
  legs(p, { bulk: 1.2, greaves: 'full' });
  arms(p, { bulk: 1.2, gauntlet: 1.15, pad: 'plate' });
  belt(p, 1.12, [[-0.21, 0.05], [0.21, 0.05]]);
  abdomen(p, 1.12);

  p.on('spine2', () => p.ink(TRIM).hull([{ y: -0.02, w: 0.35, d: 0.26, c: 0.08, z: 0.005 }, { y: 0.14, w: 0.44, d: 0.31, c: 0.09 }], 'bottom'));
  p.on('spine3', () => {
    p.ink(CLOTH).hull([{ y: -0.02, w: 0.4, d: 0.28, c: 0.08 }, { y: 0.12, w: 0.43, d: 0.29, c: 0.09 }, { y: 0.21, w: 0.28, d: 0.2, c: 0.07, z: -0.01 }]);
    // One big breastplate, dropping to a point like the concept's
    p.ink(PLATE + 0.08).at(0, 0.05, 0.0, -0.32, 0, 0, () => p.slab([[-0.2, -0.03], [-0.12, -0.12], [0, -0.15], [0.12, -0.12], [0.2, -0.03], [0.2, 0.07], [0.11, 0.125], [-0.11, 0.125], [-0.2, 0.07]], 0.07, 0.19, 0.05));
    for (const s of [-1, 1]) p.ink(TRIM).at(s * 0.13, 0.115, 0.17, -0.25, 0, 0, () => p.box(0, 0, 0, 0.07, 0.05, 0.03));
    p.ink(PLATE).slab([[0.19, 0.17], [-0.19, 0.17], [-0.2, -0.02], [-0.1, -0.12], [0.1, -0.12], [0.2, -0.02]].map(([x, y]) => [x, y] as const), -0.18, -0.1);
    p.ink(TRIM).hull([{ y: 0.15, w: 0.24, d: 0.22, c: 0.07, z: 0.0 }, { y: 0.225, w: 0.2, d: 0.19, c: 0.06, z: 0.01 }]);
  });

  p.on('head', () => {
    p.ink(CLOTH).round([{ y: -0.1, r: 0.075 }, { y: 0.02, r: 0.08 }], 7, 'none');
    // Dome, peak, cheek guards
    p.ink(PLATE).round([{ y: 0.09, r: 0.122, rz: 0.145 }, { y: 0.17, r: 0.118, rz: 0.14 }, { y: 0.23, r: 0.085, rz: 0.1 }, { y: 0.255, r: 0.035, rz: 0.04 }], 9, 'top');
    p.ink(PLATE).at(0, 0.115, 0.05, 0.1, 0, 0, () => p.hull([{ y: -0.014, w: 0.27, d: 0.3, c: 0.07, z: 0.02 }, { y: 0.014, w: 0.25, d: 0.28, c: 0.07, z: 0.02 }]));
    for (const s of [-1, 1]) p.ink(TRIM).at(s * 0.103, 0.045, 0.005, 0, 0, s * -0.12, () => p.hull([{ y: 0.06, w: 0.035, d: 0.2, z: -0.01 }, { y: -0.05, w: 0.03, d: 0.12, z: 0.02 }]));
    // Black face behind the mask, lit when aiming
    p.ink(VISOR).box(0, 0.068, 0.105, 0.155, 0.05, 0.03);
    p.ink(TRIM).hull([{ y: 0.045, w: 0.1, d: 0.09, c: 0.03, z: 0.115 }, { y: -0.055, w: 0.075, d: 0.08, c: 0.025, z: 0.1 }]);
    for (const s of [-1, 1]) p.ink(RUBBER).at(s * 0.05, -0.02, 0.135, Math.PI / 2, 0, s * -0.5, () => p.round([{ y: 0, r: 0.032 }, { y: 0.05, r: 0.028 }], 6));
  });

  p.on('weapon', () => {
    // Stubby one-handed scatter tube
    p.ink(GUN + 0.12).pipe([[-0.06, 0.04], [0.32, 0.04]], 0.05);
    p.ink(PLATE).pipe([[0.32, 0.052], [0.42, 0.052]], 0.05);
    p.ink(RUBBER).pipe([[0.405, 0.03], [0.424, 0.03]], 0.05, 0, 6);
    p.ink(RUBBER).at(0, -0.045, -0.012, 0.28, 0, 0, () => p.box(0, 0, 0, 0.045, 0.13, 0.055));
    p.ink(GUN).bar(0.1, 0.27, 0.06, 0.05, 0.0);
  });

  // The handle is at the origin; the plate is in front of it.
  p.on('prop', () => {
    const rim: [number, number][] = [[-0.2, -0.78], [0.2, -0.78], [0.29, -0.66], [0.29, 0.1], [0.2, 0.26], [0.2, 0.6], [0.15, 0.66], [-0.15, 0.66], [-0.2, 0.6], [-0.2, 0.26], [-0.29, 0.1], [-0.29, -0.66]];
    p.ink(TRIM).slab(rim, 0.07, 0.115, 0.02);
    // Raised centre: upper block with the viewing slot, lower keel
    p.ink(PLATE).slab([[-0.145, 0.2], [0.145, 0.2], [0.17, 0.27], [0.165, 0.57], [0.13, 0.62], [-0.13, 0.62], [-0.165, 0.57], [-0.17, 0.27]], 0.1, 0.175, 0.03);
    p.ink(VISOR).box(0, 0.47, 0.172, 0.21, 0.055, 0.016);
    p.ink(PLATE).at(0, 0, 0.1, 0, 0, 0, () => p.hull([{ y: 0.17, w: 0.36, d: 0.13, c: 0.06 }, { y: -0.3, w: 0.4, d: 0.17, c: 0.08 }, { y: -0.74, w: 0.26, d: 0.08, c: 0.03 }]));
    for (const [x, y] of [[-0.24, 0.05], [0.24, 0.05], [-0.24, -0.58], [0.24, -0.58]]) p.ink(RUBBER).box(x, y, 0.117, 0.03, 0.03, 0.02);
    p.ink(RUBBER).box(0, 0, 0, 0.16, 0.035, 0.035);
    for (const s of [-1, 1]) p.ink(RUBBER).box(s * 0.08, 0, 0.04, 0.03, 0.05, 0.08);
  });
}
