import type { Builder, Mounts } from './blueprint';
import { mirrorPoly, rect } from './pen';
import type { BackKind } from './types';

type Draw = (b: Builder, m: Mounts) => void;

function antenna(b: Builder, x: number, y: number, z: number, h: number, lean = -0.1): void {
  b.pen.at([x, y, z], [lean, 0, 0], () => {
    b.pen.lathe('frame', [[0.05, -0.05], [0.05, 0.12], [0.03, 0.16], [0.018, h * 0.6], [0.01, h]], 5);
  });
}

const BACKS: Record<BackKind, Draw> = {
  exhausts(b, m) {
    const { pen } = b;
    pen.on('chest', false, () => {
      pen.both(() => pen.at([m.deckSpread, m.deck[1] - 0.05, m.deck[2] + 0.1], [0.08, 0, -0.06], () => {
        pen.hull('armour', [{ y: -0.05, w: 0.62, d: 0.8, c: 0.1 }, { y: 0.52, w: 0.5, d: 0.62, c: 0.09, z: -0.06 }], 0.06);
        pen.at([0, 0.24, 0.35], [-0.16, 0, 0], () => {
          pen.frame('armour', rect(0.5, 0.42, 0.07), rect(0.36, 0.28, 0.05), -0.08, 0.05, 0.025);
          pen.decal('frame', rect(0.37, 0.29, 0.04), 0.01);
          pen.box('armourDark', 0.36, 0.05, 0.04, [0, 0.03, 0.02], [0, 0, 0], 0.01);
        });
        pen.at([0.31, 0.2, 0], [0, Math.PI / 2, 0], () => pen.ticks(-0.2, -0.1, 4, 0.22, 0.09));
      }));
      antenna(b, 0.18, m.deck[1] + 0.25, 0.1, 0.9);
    });
  },
  racks(b, m) {
    const { pen } = b;
    for (const side of ['L', 'R'] as const) {
      const sx = side === 'L' ? 1 : -1;
      const rack = b.plate(`rack${side}`, 'chest', [sx * (m.deckSpread + 0.35), m.deck[1] + 0.75, m.deck[2] + 0.1], [-0.18, sx * 0.05, 0]);
      pen.on(rack, side === 'R', () => {
        pen.prism('armour', rect(1.3, 1.2, 0.16), -0.75, 0.75, 0.1);
        pen.at([0, 0, 0.75], [0, 0, 0], () => {
          pen.frame('armourDark', rect(1.22, 1.12, 0.14), rect(1.04, 0.94, 0.08), -0.05, 0.1, 0.03);
          for (let i = 0; i < 9; i++) pen.at([-0.33 + (i % 3) * 0.33, -0.3 + Math.floor(i / 3) * 0.3, 0], [Math.PI / 2, 0, 0], () => {
            pen.lathe('armourDark', [[0.145, 0], [0.145, 0.05], [0.115, 0.05]], 12, false, 'end');
            pen.lathe('frame', [[0.115, 0.045], [0, 0.03]], 12);
          });
        });
        pen.at([0.65, 0, 0], [0, Math.PI / 2, 0], () => {
          pen.seam([[-0.5, 0.2], [0.1, 0.2], [0.25, -0.05], [0.55, -0.05]], 0.03);
          pen.ticks(-0.4, -0.4, 5, 0.24, 0.09);
        });
        pen.acrossX([-0.2, -0.75, -0.1], () => pen.cyl('frame', 0.2, -0.3, 0.3, 10));
        pen.at([0.65, 0.42, -0.45], [0, 0, -Math.PI / 2], () => pen.mark(0.14, -0.02));
        pen.hull('frame', [{ y: -1.05, w: 0.4, d: 0.5 }, { y: -0.55, w: 0.5, d: 0.6 }], 0.04);
      });
      b.weak(`rack${side}`, rack, [0, 0, 0], 0.8, 'shoot');
    }
    pen.on('chest', false, () => antenna(b, 0.3, m.deck[1] + 0.2, 0, 1.2));
  },
  tanks(b, m) {
    const { pen } = b;
    for (const side of ['L', 'R'] as const) {
      const sx = side === 'L' ? 1 : -1;
      const tank = b.plate(`tank${side}`, 'chest', [sx * 0.78, m.back[1] + 0.3, m.back[2] - 0.3], [0.12, 0, sx * -0.12]);
      pen.on(tank, side === 'R', () => {
        pen.lathe('armour', [[0, -1.12], [0.3, -1.04], [0.48, -0.82], [0.5, -0.5]], 16);
        pen.lathe('armour', [[0.5, -0.42], [0.5, 0.5], [0.46, 0.8], [0.26, 1.06], [0, 1.14]], 16);
        for (const y of [-0.46, 0.44]) pen.lathe('frame', [[0.49, y - 0.09], [0.56, y - 0.06], [0.56, y + 0.06], [0.49, y + 0.09]], 16);
        pen.lathe('signal', [[0.1, 1.05], [0.16, 1.1], [0.16, 1.24], [0.1, 1.28]], 10);
        pen.hose('frame', [[0.3, 1.0, 0.1], [0.5, 1.2, 0.4], [0.5, 0.8, 0.8]], 0.07);
      });
      b.weak(`tank${side}`, tank, [0, 0, 0], 0.7, 'shoot');
    }
    // Chimneys that carry the silhouette above the shoulders.
    pen.on('chest', false, () => pen.both(() => pen.at([0.5, m.deck[1] - 0.1, -0.7], [-0.14, 0, -0.1], () => {
      pen.lathe('armourDark', [[0.2, 0], [0.2, 0.8], [0.28, 0.9], [0.28, 1.12], [0.22, 1.16]], 12);
      pen.lathe('glow', [[0.2, 1.165], [0, 1.1]], 12);
    })));
  },
  coils(b, m) {
    const { pen } = b;
    pen.on('chest', false, () => {
      for (const [x, z, h, lean] of [[0.42, 0.25, 1.55, -0.08], [-0.42, 0.25, 1.55, -0.08], [0.36, -0.42, 2.0, 0.12], [-0.36, -0.42, 2.0, 0.12]]) {
        pen.at([x, m.deck[1] - 0.12, m.deck[2] + z], [-lean, 0, -Math.sign(x) * 0.14], () => {
          pen.cyl('armourDark', 0.3, 0, 0.22, 12);
          pen.cyl('frame', 0.12, 0.1, h, 10, 0.02);
          for (let i = 0; i < 6; i++) {
            const y = 0.36 + (i * (h - 0.66)) / 6;
            const r = 0.27 - i * 0.012;
            pen.lathe('armour', [[r * 0.7, y - 0.07], [r, y - 0.03], [r, y + 0.03], [r * 0.7, y + 0.07]], 12);
          }
          pen.lathe('glow', [[0.12, h - 0.06], [0.23, h + 0.02], [0.25, h + 0.12], [0.17, h + 0.24], [0, h + 0.28]], 12);
        });
      }
      pen.both(() => antenna(b, 0.95, m.deck[1] - 0.3, m.deck[2] - 0.2, 0.9, -0.4));
    });
  },
  jets(b, m) {
    const { pen } = b;
    for (const side of ['L', 'R'] as const) {
      const sx = side === 'L' ? 1 : -1;
      const jet = b.plate(`jet${side}`, 'chest', [sx * 0.62, m.back[1] + 0.35, m.back[2] - 0.3], [0.3, 0, sx * 0.22]);
      pen.on(jet, side === 'R', () => {
        pen.lathe('armour', [[0.44, -0.5], [0.52, -0.3], [0.52, 0.5], [0.42, 0.85]], 14);
        pen.lathe('armourDark', [[0.4, 0.84], [0.46, 0.9], [0.38, 1.05]], 14, false, 'end');
        pen.lathe('frame', [[0.3, 0.8], [0.38, 1.055]], 14, true);
        pen.lathe('armourDark', [[0.56, -1.05], [0.5, -0.86], [0.36, -0.5]], 14, false, 'start');
        pen.lathe('glow', [[0, -0.75], [0.52, -1.055]].reverse() as [number, number][], 14, true);
        pen.lathe('signal', [[0.5, -0.86], [0.57, -0.82], [0.57, -0.72], [0.47, -0.68]], 14);
        // Stub wing.
        pen.at([0.45, 0.1, 0], [0, 0, 0], () => pen.prism('armour', [[0, -0.35], [1.25, 0.5], [1.35, 0.86], [1.05, 0.8], [0, 0.5]], -0.07, 0.07, 0.04));
      });
      b.weak(`jet${side}`, jet, [0, -0.5, 0], 0.6, 'shoot');
    }
  },
  mast(b, m) {
    const { pen } = b;
    pen.on('chest', false, () => {
      pen.at([-0.35, m.deck[1] - 0.1, m.deck[2]], [0, 0, 0], () => {
        pen.hull('frame', [{ y: 0, w: 0.3, d: 0.34 }, { y: 0.5, w: 0.2, d: 0.24 }], 0.04);
        pen.at([0, 0.68, 0.1], [0, 0, 0], () => {
          pen.prism('armour', mirrorPoly([[0.18, 0.2], [0.26, 0], [0.18, -0.2]]), -0.4, 0.4, 0.06);
          pen.at([0, 0, 0.4], [Math.PI / 2, 0, 0], () => {
            pen.lathe('frame', [[0.15, 0], [0.15, 0.05], [0.12, 0.05]], 10);
            pen.lathe('glow', [[0.12, 0.045], [0, 0.03]], 10);
          });
        });
      });
      antenna(b, 0.4, m.deck[1], m.deck[2], 1.4);
      antenna(b, 0.55, m.deck[1] - 0.1, m.deck[2] - 0.1, 0.9, -0.3);
    });
  },
  fins(b, m) {
    b.pen.on('chest', false, () => {
      b.pen.both(() => b.pen.at([0.45, m.deck[1] - 0.2, m.deck[2]], [0, 0, -0.4], () => {
        b.pen.sidePrism('armour', [[0.1, 0], [0.0, 0.5], [-0.9, 1.35], [-0.75, 0.4], [-0.5, -0.1]], -0.06, 0.06, 0.04);
      }));
      antenna(b, 0.12, m.deck[1], m.deck[2], 1.0, -0.5);
      antenna(b, -0.12, m.deck[1], m.deck[2], 0.8, -0.6);
    });
  },
};

export function buildBack(b: Builder, m: Mounts): void {
  BACKS[b.recipe.back.kind](b, m);
  b.socket('back', 'chest', [0, m.deck[1] + 0.05, m.deck[2] - 0.35]);
}
