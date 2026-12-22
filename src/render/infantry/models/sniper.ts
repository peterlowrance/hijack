import { CLOTH, GUN, PLATE, RUBBER, TRIM, abdomen, arms, belt, legs } from './body';
import { VISOR, type P2, type Pen } from './pen';

/** docs/concept/05-enemies/sniper.jpg: pointed hood, ragged cape, thin limbs, a rifle longer than its owner. */
export function sniper(p: Pen): void {
  legs(p, { bulk: 0.92, greaves: 'knee' });
  arms(p, { bulk: 0.92, gauntlet: 0.85, pad: 'strap' });
  belt(p, 0.9, [[-0.17, 0.09], [-0.17, -0.02], [0.17, 0.05]]);
  p.on('thighR', () => p.ink(TRIM).box(-0.1, -0.2, 0.0, 0.05, 0.2, 0.09));
  abdomen(p, 0.88);

  p.on('spine2', () => p.ink(CLOTH + 0.08).hull([{ y: -0.02, w: 0.29, d: 0.22, c: 0.07, z: 0.005 }, { y: 0.15, w: 0.34, d: 0.24, c: 0.08 }], 'bottom'));
  p.on('spine3', () => {
    p.ink(CLOTH + 0.08).hull([{ y: -0.02, w: 0.33, d: 0.23, c: 0.07 }, { y: 0.12, w: 0.35, d: 0.23, c: 0.08 }, { y: 0.2, w: 0.24, d: 0.18, c: 0.06, z: -0.01 }]);
    // Shoulder mantle: two wrapped layers of cloth, falling in points
    p.ink(PLATE - 0.02).hull([{ y: 0.02, w: 0.46, d: 0.32, c: 0.13, z: 0.0 }, { y: 0.14, w: 0.47, d: 0.31, c: 0.13, z: -0.015 }, { y: 0.235, w: 0.24, d: 0.22, c: 0.08, z: 0.0 }], 'none');
    p.ink(PLATE - 0.1).at(0, 0.12, 0.02, 0.25, 0, 0.16, () => p.hull([{ y: -0.02, w: 0.36, d: 0.34, c: 0.13 }, { y: 0.1, w: 0.27, d: 0.27, c: 0.09 }], 'none'));
    p.ink(PLATE - 0.02).slab([[-0.17, 0.05], [-0.04, -0.17], [0.03, -0.12], [0.15, 0.05]], 0.12, 0.165);
  });

  p.on('head', () => {
    // Hood: a sharp peak drawn up and back, open at the front
    p.ink(PLATE - 0.04).hull([
      { y: -0.1, w: 0.27, d: 0.24, c: 0.08, z: -0.02 }, { y: 0.05, w: 0.25, d: 0.27, c: 0.08, z: -0.01 },
      { y: 0.14, w: 0.2, d: 0.29, c: 0.07, z: -0.015 }, { y: 0.2, w: 0.1, d: 0.24, c: 0.03, z: -0.03 }, { y: 0.245, w: 0.03, d: 0.1, c: 0.01, z: -0.09 },
    ]);
    // Its rim stands proud of the shadow inside, longest at the brow
    const arch: P2[] = [[-0.115, -0.11], [-0.125, 0.04], [-0.085, 0.135], [0, 0.195], [0.085, 0.135], [0.125, 0.04], [0.115, -0.11]];
    const inner: P2[] = [[-0.088, -0.11], [-0.097, 0.035], [-0.064, 0.108], [0, 0.152], [0.064, 0.108], [0.097, 0.035], [0.088, -0.11]];
    p.ink(PLATE + 0.06).at(0, 0, 0, 0.12, 0, 0, () => {
      for (let i = 0; i < 6; i++) p.slab([arch[i], inner[i], inner[i + 1], arch[i + 1]], 0.05, 0.19);
    });
    p.ink(-0.9).slab([...inner], 0.1, 0.132);
    // One lens in the dark
    p.ink(VISOR).box(-0.03, 0.045, 0.134, 0.05, 0.026, 0.014);
  });

  const loose = (top: number, len: number) => (y: number) => Math.min(Math.max((top - y) / len, 0), 1);
  p.on('cape1', () => {
    p.ink(-0.44, loose(1.5, 1.1)).hull([{ y: 0.0, w: 0.4, d: 0.07, c: 0.02 }, { y: -0.25, w: 0.6, d: 0.1, c: 0.04, z: -0.02 }, { y: -0.52, w: 0.72, d: 0.05, c: 0.02, z: -0.06 }], 'none');
  });
  p.on('cape2', () => {
    p.ink(-0.44, loose(1.5, 1.1)).hull([{ y: 0.02, w: 0.71, d: 0.045, c: 0.02, z: 0.01 }, { y: -0.2, w: 0.8, d: 0.045, c: 0.02 }], 'none');
    // Torn hem
    const tears = [[-0.4, -0.23, 0.42], [-0.23, -0.1, 0.3], [-0.1, 0.05, 0.47], [0.05, 0.2, 0.33], [0.2, 0.4, 0.45]];
    for (const [x0, x1, drop] of tears) p.slab([[x0, -0.2], [(x0 + x1) / 2 + 0.03, -drop], [x1, -0.2]], -0.02, 0.02);
  });

  p.on('weapon', () => {
    p.ink(GUN + 0.06).bar(-0.1, 0.42, 0.058, 0.085, 0.06, 0, 0.015);
    p.ink(GUN).bar(0.2, 0.6, 0.06, 0.05, 0.035, 0, 0.012);
    p.ink(GUN).at(0, 0.05, 0, Math.PI / 2, 0, 0, () => p.hull([{ y: -0.09, w: 0.045, d: 0.07 }, { y: -0.34, w: 0.045, d: 0.14, z: 0.03 }]));
    p.ink(RUBBER).at(0, -0.045, -0.012, 0.28, 0, 0, () => p.box(0, 0, 0, 0.038, 0.115, 0.05));
    p.ink(GUN + 0.02).pipe([[0.42, 0.021], [1.2, 0.017]], 0.075, 0, 6, 'none');
    p.ink(GUN).pipe([[0.82, 0.028], [0.87, 0.028]], 0.075, 0, 6);
    p.ink(GUN + 0.1).pipe([[1.18, 0.036], [1.32, 0.032]], 0.075, 0, 6);
    // Scope with flared ends
    p.ink(GUN + 0.1).pipe([[-0.06, 0.034], [0.0, 0.024], [0.2, 0.024], [0.26, 0.042], [0.34, 0.042]], 0.165, 0, 7);
    for (const z of [0.03, 0.17]) p.ink(GUN).box(0, 0.12, z, 0.026, 0.05, 0.03);
  });
  p.on('prop', () => p.ink(GUN).box(0, -0.03, 0, 0.04, 0.09, 0.08));
}
