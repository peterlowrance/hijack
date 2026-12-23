import { CLOTH, GUN, PLATE, RUBBER, TRIM, abdomen, arms, belt, legs } from './body';
import { GEAR, VISOR, type Pen } from './pen';

/** Told from the rocket trooper by a gun longer than he is, with a barbed spear sticking out of it, and a yellow reel of cable on his back, so big that it stands out round him from every side. */
export function harpooner(p: Pen): void {
  legs(p, { bulk: 1.2, greaves: 'full' });
  arms(p, { bulk: 1.3, gauntlet: 1.45, pad: 'plate' });
  belt(p, 1.14, [[-0.21, 0.03], [0.21, 0.03]]);
  abdomen(p, 1.14, TRIM);
  // Oilskin apron, split down the middle
  p.on('pelvis', () => {
    p.ink(CLOTH + 0.12).slab([[0.02, 0.1], [0.03, -0.34], [0.25, -0.4], [0.21, 0.1]], 0.165, 0.19, 0.01);
    p.ink(CLOTH + 0.12).slab([[-0.21, 0.1], [-0.25, -0.4], [-0.03, -0.34], [-0.02, 0.1]], 0.165, 0.19, 0.01);
  });

  p.on('spine2', () => p.ink(TRIM).hull([{ y: -0.02, w: 0.38, d: 0.28, c: 0.08 }, { y: 0.14, w: 0.43, d: 0.31, c: 0.09 }], 'bottom'));
  p.on('spine3', () => {
    p.ink(PLATE - 0.04).hull([{ y: -0.02, w: 0.42, d: 0.3, c: 0.09 }, { y: 0.12, w: 0.46, d: 0.31, c: 0.1 }, { y: 0.22, w: 0.3, d: 0.22, c: 0.08, z: -0.01 }]);
    // Life jacket collar
    p.ink(PLATE + 0.1).hull([{ y: 0.15, w: 0.4, d: 0.36, c: 0.13, z: 0.01 }, { y: 0.27, w: 0.34, d: 0.31, c: 0.11, z: 0.01 }]);
    // The reel: two discs with the wound cable between them, facing the way he does
    p.at(0, 0.13, -0.36, Math.PI / 2, 0, 0, () => {
      p.ink(GEAR).round([{ y: 0.1, r: 0.46 }, { y: 0.15, r: 0.46 }], 14);
      p.ink(GEAR).round([{ y: -0.15, r: 0.46 }, { y: -0.1, r: 0.46 }], 14);
      p.ink(GUN).round([{ y: -0.2, r: 0.13 }, { y: 0.17, r: 0.13 }], 8);
      for (let i = 0; i < 3; i++) p.ink(i % 2 ? PLATE + 0.1 : CLOTH).round([{ y: -0.1 + i * 0.067, r: 0.36 }, { y: -0.033 + i * 0.067, r: 0.36 }], 12, 'none');
    });
  });

  p.on('head', () => {
    p.ink(CLOTH).round([{ y: -0.1, r: 0.08 }, { y: 0, r: 0.085 }], 7, 'none');
    // Diver's helmet: a ball, a round window with a rim, and a wide brim against the spray
    p.ink(TRIM + 0.05).round([{ y: -0.07, r: 0.12 }, { y: 0.03, r: 0.155 }, { y: 0.13, r: 0.15 }, { y: 0.22, r: 0.09 }, { y: 0.245, r: 0.03 }], 10, 'top');
    p.ink(PLATE + 0.08).pipe([[0.1, 0.105], [0.175, 0.1]], 0.06, 0, 10);
    p.ink(VISOR).pipe([[0.17, 0.07], [0.184, 0.07]], 0.06, 0, 10);
    p.ink(PLATE).at(0, 0.165, 0.02, -0.16, 0, 0, () => p.hull([{ y: 0, w: 0.4, d: 0.42, c: 0.12 }, { y: 0.03, w: 0.36, d: 0.38, c: 0.11 }]));
  });

  p.on('weapon', () => {
    const y = 0.2;
    // A gun off a whaling ship: thick breech, long barrel, a muzzle like a bucket
    p.ink(GUN + 0.04).pipe([[-0.72, 0.085], [-0.66, 0.12], [-0.2, 0.12], [-0.14, 0.09]], y, 0, 9);
    p.ink(PLATE).pipe([[-0.2, 0.13], [-0.1, 0.13]], y, 0, 9);
    p.ink(GUN + 0.1).pipe([[-0.1, 0.075], [0.72, 0.068]], y, 0, 9);
    p.ink(PLATE + 0.06).pipe([[0.6, 0.085], [0.86, 0.15]], y, 0, 10);
    p.ink(RUBBER).pipe([[0.858, 0.13], [0.866, 0.13]], y, 0, 10, 'top');
    p.ink(GUN).bar(-0.06, 0.5, 0.05, 0.045, 0.105);
    p.ink(RUBBER).box(0, 0, 0, 0.045, 0.19, 0.055);
    p.ink(RUBBER).box(0, 0, 0.3, 0.045, 0.19, 0.055);
  });
  // The harpoon sticks out by half its length. The shot takes it back into the barrel, and reloading brings it out again
  p.on('prop', () => {
    p.ink(GUN + 0.12).pipe([[-0.1, 0.03], [1, 0.03]], 0, 0, 6);
    p.ink(PLATE + 0.12).pipe([[0.86, 0.085], [1.14, 0.004]], 0, 0, 4);
    for (const s of [-1, 1]) p.ink(PLATE + 0.12).at(s * 0.075, 0, 0.84, 0, -s * 0.5, 0, () => p.box(0, 0, 0, 0.035, 0.035, 0.24));
  });
}
