import { GUN, PLATE, RUBBER, TRIM } from './body';
import type { Pen } from './pen';

/** docs/concept/05-enemies/climber-swarm.jpg: rounded slab on four spikes, a long neck, two hooked jaws. */
export function climber(p: Pen): void {
  p.on('body', () => {
    p.ink(PLATE).hull([{ y: 0.02, w: 0.42, d: 0.92, c: 0.13, z: -0.02 }, { y: 0.1, w: 0.42, d: 0.92, c: 0.13, z: -0.02 }, { y: 0.17, w: 0.26, d: 0.7, c: 0.08, z: -0.02 }]);
    p.ink(RUBBER).hull([{ y: 0.03, w: 0.3, d: 0.78, c: 0.08 }, { y: -0.07, w: 0.2, d: 0.6, c: 0.05 }], 'bottom');
  });
  for (const leg of ['F', 'B']) {
    p.pair(`hip${leg}`, () => {
      p.ink(TRIM).hull([{ y: 0.05, w: 0.1, d: 0.1 }, { y: -0.18, w: 0.12, d: 0.11 }, { y: -0.39, w: 0.075, d: 0.075 }]);
    });
    p.pair(`shin${leg}`, () => {
      p.ink(PLATE).hull([{ y: 0.06, w: 0.085, d: 0.09, z: 0.01 }, { y: -0.14, w: 0.12, d: 0.11, z: 0.015 }, { y: -0.36, w: 0.08, d: 0.075 }], 'both');
      p.ink(TRIM).hull([{ y: -0.36, w: 0.055, d: 0.055 }, { y: -0.66, w: 0.008, d: 0.008 }], 'top');
    });
  }
  p.on('neck', () => {
    p.ink(RUBBER).pipe([[-0.06, 0.055], [0.34, 0.045]], 0, 0, 6, 'none');
    p.ink(TRIM).bar(0.29, 0.44, 0.12, 0.13, 0.01);
  });
  const jaw = (bone: string, s: number, long: number) => p.on(bone, () => {
    p.ink(s > 0 ? PLATE : GUN).at(0, 0, 0, Math.PI / 2, 0, 0, () =>
      p.hull([{ y: -0.05, w: 0.12, d: 0.07, z: -s * 0.02 }, { y: 0.13, w: 0.13, d: 0.09, z: -s * 0.045 }, { y: long, w: 0.012, d: 0.012, z: s * 0.03 }]));
  });
  jaw('jawT', 1, 0.42);
  jaw('jawB', -1, 0.36);
}
