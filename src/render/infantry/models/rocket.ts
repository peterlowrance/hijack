import { CLOTH, GUN, PLATE, RUBBER, TRIM, abdomen, arms, belt, coat, legs } from './body';
import { VISOR, type P2, type Pen } from './pen';

/** docs/concept/05-enemies/rocket-trooper.jpg: great helm with a crest, quilted skirt, ammo pack, shoulder tube. */
export function rocketTrooper(p: Pen): void {
  legs(p, { bulk: 1.12, greaves: 'knee' });
  arms(p, { bulk: 1.2, gauntlet: 1.2 });
  belt(p, 1.08, [[-0.2, 0.0]]);
  coat(p, 0.42, 0.13, PLATE - 0.06, true);
  abdomen(p, 1.08, TRIM + 0.04);

  p.on('spine2', () => p.ink(PLATE - 0.06).hull([{ y: -0.02, w: 0.36, d: 0.26, c: 0.08, z: 0.005 }, { y: 0.13, w: 0.41, d: 0.29, c: 0.09 }], 'bottom'));
  p.on('spine3', () => {
    p.ink(PLATE - 0.02).hull([{ y: -0.02, w: 0.4, d: 0.28, c: 0.09 }, { y: 0.11, w: 0.42, d: 0.29, c: 0.1 }, { y: 0.21, w: 0.26, d: 0.2, c: 0.07, z: -0.01 }]);
    for (const s of [-1, 1]) p.ink(RUBBER).at(s * 0.125, 0.1, 0.13, -0.42, 0, s * 0.1, () => p.box(0, 0, 0, 0.045, 0.24, 0.03));
    // Pack with three spare rockets lying across it
    p.ink(TRIM).hull([{ y: -0.2, w: 0.27, d: 0.17, c: 0.02, z: -0.225 }, { y: 0.13, w: 0.27, d: 0.17, c: 0.02, z: -0.225 }]);
    for (const y of [-0.13, -0.035, 0.06]) {
      p.ink(PLATE).at(0.02, y, -0.335, 0, 0, Math.PI / 2, () => p.round([{ y: -0.13, r: 0.036 }, { y: 0.09, r: 0.036 }, { y: 0.17, r: 0.006 }], 6, 'bottom'));
    }
  });

  p.on('head', () => {
    p.ink(CLOTH).round([{ y: -0.1, r: 0.075 }, { y: 0.0, r: 0.08 }], 7, 'none');
    // Great helm: straight-sided, rounded crown, long face plate with a centre edge
    p.ink(TRIM + 0.06).round([{ y: -0.055, r: 0.108, rz: 0.125 }, { y: 0.13, r: 0.118, rz: 0.138 }, { y: 0.21, r: 0.09, rz: 0.108 }, { y: 0.25, r: 0.035, rz: 0.045 }], 9, 'top');
    const face: P2[] = [[-0.095, 0.17], [-0.105, -0.03], [-0.06, -0.105], [0, -0.12], [0.06, -0.105], [0.105, -0.03], [0.095, 0.17], [0, 0.2]];
    p.ink(PLATE).slab(face, 0.045, 0.158, 0.035);
    p.ink(PLATE).bar(0.12, 0.185, 0.165, 0.085, 0.1);
    p.ink(VISOR).box(0, 0.1, 0.187, 0.115, 0.045, 0.012);
    // Crest: a brush of stiff bristle from brow to nape
    const crest: [number, number][] = [];
    for (let i = 0; i <= 6; i++) { const a = -0.35 + (i / 6) * 2.55; crest.push([Math.sin(a) * -0.215 + 0.0, Math.cos(a) * 0.215 + 0.115]); }
    for (let i = 6; i >= 0; i--) { const a = -0.3 + (i / 6) * 2.45; crest.push([Math.sin(a) * -0.13, Math.cos(a) * 0.12 + 0.115]); }
    p.ink(-0.47);
    for (let i = 0; i < 6; i++) {
      const quad = [crest[i], crest[i + 1], crest[12 - i], crest[13 - i]].map(([z, y]) => [-z, y] as P2);
      p.at(0, 0, 0, 0, Math.PI / 2, 0, () => p.slab(quad, -0.024, 0.024));
    }
  });

  p.on('weapon', () => {
    const y = 0.2;
    p.ink(GUN + 0.04).pipe([[-0.78, 0.062], [0.12, 0.062]], y, 0, 9, 'none');
    p.ink(GUN).pipe([[-0.9, 0.105], [-0.84, 0.098], [-0.76, 0.064]], y, 0, 9);
    p.ink(GUN + 0.12).pipe([[0.12, 0.078], [0.6, 0.078]], y, 0, 9);
    p.ink(GUN).pipe([[0.06, 0.092], [0.14, 0.092]], y, 0, 9);
    p.ink(PLATE).pipe([[0.56, 0.1], [0.66, 0.104]], y, 0, 9, 'bottom');
    p.ink(RUBBER).pipe([[0.655, 0.1], [0.658, 0.1]], y, 0, 9, 'top');
    // Two upright grips on a rail, two sights
    p.ink(GUN).bar(-0.06, 0.36, 0.05, 0.045, 0.105);
    p.ink(RUBBER).box(0, 0.0, 0, 0.045, 0.19, 0.055);
    p.ink(RUBBER).box(0, 0.0, 0.3, 0.045, 0.19, 0.055);
    for (const z of [0.1, 0.61]) p.ink(RUBBER).box(-0.03, y + 0.135, z, 0.022, 0.1, 0.034);
  });
  // The rocket itself: slides in and out of the tube
  p.on('prop', () => {
    p.ink(PLATE).pipe([[-0.1, 0.05], [0.14, 0.066], [0.32, 0.028]], 0, 0, 8, 'both');
  });
}
