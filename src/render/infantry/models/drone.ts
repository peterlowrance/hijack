import { GUN, PLATE, RUBBER, TRIM } from './body';
import { VISOR, type P2, type Pen } from './pen';

/** docs/concept/05-enemies/melee-drone.jpg: pointed cowl, one big eye, long blades on jointed arms. */
export function drone(p: Pen): void {
  p.on('body', () => {
    // Cowl: a leaning hood with a keel, sharp at the top and wide at the brow
    p.ink(PLATE).hull([
      { y: 0.0, w: 0.42, d: 0.4, c: 0.12, z: -0.02 }, { y: 0.09, w: 0.4, d: 0.42, c: 0.12, z: -0.03 },
      { y: 0.27, w: 0.24, d: 0.3, c: 0.08, z: -0.1 }, { y: 0.44, w: 0.03, d: 0.05, c: 0.01, z: -0.2 },
    ]);
    p.ink(PLATE + 0.06).at(0, 0.04, 0.0, 0.18, 0, 0, () => p.hull([{ y: 0, w: 0.12, d: 0.47, c: 0.03 }, { y: 0.2, w: 0.05, d: 0.3, c: 0.015, z: -0.05 }]));
    p.ink(TRIM).hull([{ y: 0.015, w: 0.46, d: 0.3, c: 0.12, z: -0.05 }, { y: -0.03, w: 0.42, d: 0.27, c: 0.11, z: -0.05 }]);
    // Machinery underneath
    p.ink(RUBBER).round([{ y: 0.01, r: 0.17 }, { y: -0.1, r: 0.15 }, { y: -0.17, r: 0.08 }], 8, 'bottom');
    // Eye: ring, black ball, glint
    p.ink(PLATE).pipe([[0.12, 0.105], [0.2, 0.115], [0.225, 0.1]], -0.045, 0, 12);
    p.ink(-0.9).pipe([[0.215, 0.08], [0.245, 0.055], [0.255, 0.02]], -0.045, 0, 10, 'top');
    p.ink(VISOR).pipe([[0.245, 0.042], [0.262, 0.036]], -0.045, 0, 8, 'top');
    p.ink(1.4).box(0.032, -0.012, 0.25, 0.024, 0.024, 0.012);
  });
  p.on('jets', () => {
    for (const s of [-1, 1]) {
      p.ink(TRIM).at(s * 0.085, 0, 0.02, 0.35, 0, s * 0.12, () => p.round([{ y: 0.03, r: 0.04 }, { y: -0.1, r: 0.045 }, { y: -0.16, r: 0.052 }], 8, 'bottom'));
      p.ink(RUBBER).at(s * 0.085, 0, 0.02, 0.35, 0, s * 0.12, () => p.round([{ y: -0.158, r: 0.034 }, { y: -0.166, r: 0.034 }], 6, 'bottom'));
    }
    p.ink(TRIM).hull([{ y: 0.02, w: 0.05, d: 0.09, z: -0.08 }, { y: -0.2, w: 0.012, d: 0.02, z: -0.12 }]);
  });
  p.pair('arm', () => {
    p.at(0, 0, 0, 0, 0, -Math.PI / 2, () => {
      p.ink(RUBBER).round([{ y: -0.02, r: 0.06 }, { y: 0.1, r: 0.045 }, { y: 0.17, r: 0.045 }], 7, 'none');
      p.ink(TRIM).round([{ y: 0.15, r: 0.075 }, { y: 0.235, r: 0.075 }], 9);
    });
  });
  p.pair('blade', () => {
    p.ink(GUN).at(0.0, 0, 0, Math.PI / 2, 0, 0, () => p.round([{ y: -0.045, r: 0.05 }, { y: 0.045, r: 0.05 }], 8));
    // Bracket, then a long blade with a ground edge
    const bracket: P2[] = [[-0.045, 0.06], [-0.06, -0.24], [0.05, -0.26], [0.075, 0.02], [0.03, 0.1]];
    p.ink(TRIM).slab(bracket, -0.028, 0.028, 0.01);
    const edge: P2[] = [[0.06, -0.2], [0.085, -0.45], [0.03, -0.8], [-0.03, -0.98], [-0.075, -0.7], [-0.075, -0.2]];
    const spine: P2[] = [[0.045, -0.2], [0.035, -0.45], [-0.005, -0.78], [-0.028, -0.95], [-0.055, -0.7], [-0.055, -0.2]];
    p.ink(PLATE).slab(edge, -0.006, 0.006);
    p.ink(TRIM - 0.04).slab(spine, -0.018, 0.018, 0.008);
  });
}
