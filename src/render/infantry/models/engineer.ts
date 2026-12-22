import { CLOTH, GUN, PLATE, RUBBER, TRIM, abdomen, arms, belt, legs } from './body';
import { VISOR, type P2, type Pen } from './pen';

/** Told from the riflemen by everything on the back: two fat tanks and a mast with a lamp. Welding mask, leather apron, a lance with a cage at the end. */
export function engineer(p: Pen): void {
  legs(p, { bulk: 1.12, greaves: 'full' });
  arms(p, { bulk: 1.12, gauntlet: 1.4, pad: 'strap' });
  belt(p, 1.08, [[-0.2, 0.05], [-0.2, -0.04], [0.2, 0.05], [0.2, -0.04]]);
  abdomen(p, 1.08);
  // Apron, down to the knees
  p.on('pelvis', () => p.ink(PLATE + 0.02).slab([[-0.17, 0.12], [-0.2, -0.38], [-0.08, -0.44], [0.08, -0.44], [0.2, -0.38], [0.17, 0.12]], 0.165, 0.195, 0.01));

  p.on('spine2', () => p.ink(TRIM).hull([{ y: -0.02, w: 0.35, d: 0.26, c: 0.08 }, { y: 0.14, w: 0.39, d: 0.28, c: 0.08 }], 'bottom'));
  p.on('spine3', () => {
    p.ink(CLOTH + 0.1).hull([{ y: -0.02, w: 0.38, d: 0.27, c: 0.08 }, { y: 0.12, w: 0.4, d: 0.27, c: 0.09 }, { y: 0.21, w: 0.27, d: 0.21, c: 0.07, z: -0.01 }]);
    p.ink(PLATE + 0.02).slab([[-0.13, -0.16], [0.13, -0.16], [0.11, 0.11], [-0.11, 0.11]], 0.14, 0.17, 0.01);
    for (const s of [-1, 1]) {
      // Tanks as tall as the back
      p.ink(PLATE).at(s * 0.125, 0, -0.27, 0, 0, 0, () => p.round([{ y: -0.32, r: 0.06 }, { y: -0.27, r: 0.115 }, { y: 0.22, r: 0.115 }, { y: 0.3, r: 0.05 }], 9));
      for (const y of [-0.16, 0.12]) p.ink(RUBBER).at(s * 0.125, y, -0.27, 0, 0, 0, () => p.round([{ y: -0.025, r: 0.122 }, { y: 0.025, r: 0.122 }], 9));
      p.ink(GUN).at(s * 0.125, 0.33, -0.27, 0, 0, 0, () => p.round([{ y: -0.04, r: 0.03 }, { y: 0.04, r: 0.03 }], 6));
    }
    // The mast, bent forward over the head, and its lamp
    p.ink(GUN + 0.05).box(0, 0.42, -0.3, 0.05, 0.84, 0.05);
    p.ink(GUN + 0.05).at(0, 0.83, -0.2, 0.5, 0, 0, () => p.box(0, 0, 0, 0.045, 0.05, 0.26));
    p.ink(PLATE).box(0, 0.8, -0.05, 0.15, 0.13, 0.12);
    p.ink(VISOR).box(0, 0.8, 0.014, 0.11, 0.09, 0.012);
  });

  p.on('head', () => {
    p.ink(CLOTH).round([{ y: -0.09, r: 0.075 }, { y: 0, r: 0.08 }], 7, 'none');
    p.ink(TRIM).round([{ y: -0.02, r: 0.1, rz: 0.12 }, { y: 0.14, r: 0.112, rz: 0.13 }, { y: 0.22, r: 0.07, rz: 0.085 }], 9, 'top');
    // Welding mask: one flat plate, wider than the head, with a small dark window
    const mask: P2[] = [[-0.12, 0.2], [-0.135, 0.02], [-0.09, -0.12], [0.09, -0.12], [0.135, 0.02], [0.12, 0.2]];
    p.ink(PLATE + 0.08).slab(mask, 0.09, 0.175, 0.04);
    p.ink(RUBBER).box(0, 0.095, 0.17, 0.17, 0.085, 0.02);
    p.ink(VISOR).box(0, 0.095, 0.183, 0.135, 0.05, 0.012);
  });

  p.on('weapon', () => {
    p.ink(GUN + 0.08).bar(-0.2, 0.36, 0.085, 0.11, 0.06, 0, 0.02);
    p.ink(RUBBER).at(0, -0.045, -0.012, 0.28, 0, 0, () => p.box(0, 0, 0, 0.042, 0.12, 0.055));
    p.ink(PLATE).pipe([[0.34, 0.045], [0.62, 0.035]], 0.065, 0, 8);
    // The cage the beam comes out of
    p.ink(GUN).pipe([[0.6, 0.085], [0.65, 0.085]], 0.065, 0, 8);
    for (const [x, y] of [[0, 0.08], [0.07, -0.04], [-0.07, -0.04]] as const) p.ink(GUN).bar(0.62, 0.86, 0.022, 0.022, 0.065 + y, x);
    p.ink(VISOR).pipe([[0.65, 0.04], [0.7, 0.03]], 0.065, 0, 7);
  });
  p.on('prop', () => p.ink(GUN).box(0, -0.04, 0, 0.05, 0.13, 0.08));
}
