import * as THREE from 'three';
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
    for (const side of ['L', 'R'] as const) {
      const sx = side === 'L' ? 1 : -1;
      const stack = b.plate(`stack${side}`, 'chest', [sx * m.deckSpread, m.deck[1] - 0.05, m.deck[2] + 0.1], [0.08, 0, sx * -0.06]);
      pen.on(stack, side === 'R', () => {
        pen.hull('armour', [{ y: -0.05, w: 0.62, d: 0.8, c: 0.1 }, { y: 0.52, w: 0.5, d: 0.62, c: 0.09, z: -0.06 }], 0.06);
        pen.at([0, 0.24, 0.35], [-0.16, 0, 0], () => {
          pen.frame('armour', rect(0.5, 0.42, 0.07), rect(0.36, 0.28, 0.05), -0.08, 0.05, 0.025);
          pen.decal('frame', rect(0.37, 0.29, 0.04), 0.01);
          pen.box('armourDark', 0.36, 0.05, 0.04, [0, 0.03, 0.02], [0, 0, 0], 0.01);
        });
        pen.at([0.31, 0.2, 0], [0, Math.PI / 2, 0], () => pen.ticks(-0.2, -0.1, 4, 0.22, 0.09));
      });
      b.wound(stack, side === 'R', () => pen.torn(0.28, 0.36));
    }
    pen.on('chest', false, () => antenna(b, 0.18, m.deck[1] + 0.25, 0.1, 0.9));
  },
  racks(b, m) {
    const { pen } = b;
    const tube = () => {
      pen.lathe('armour', [[0.2, 0], [0.2, 0.07], [0.165, 0.07]], 12, false, 'end');
      pen.lathe('frame', [[0.165, 0.06], [0, 0.035]], 12);
    };
    for (const side of ['L', 'R'] as const) {
      const sx = side === 'L' ? 1 : -1;
      const at: [number, number, number] = [sx * (m.deckSpread + 1.3), m.deck[1] + 1.2, m.deck[2] + 0.15];
      const rack = b.plate(`rack${side}`, 'chest', at, [-0.14, sx * 0.04, sx * -0.07]);
      pen.on(rack, side === 'R', () => {
        pen.prism('armour', rect(1.7, 1.015, 0.14, 0, -0.2925), -0.8, 0.8, 0.08);
        pen.at([0, 0, 0.8], [0, 0, 0], () => {
          pen.frame('armourDark', rect(1.66, 0.995, 0.14, 0, -0.2825), rect(1.46, 0.88, 0.1, 0, -0.24), -0.05, 0.12, 0.03);
          for (let i = 0; i < 6; i++) pen.at([-0.46 + (i % 3) * 0.46, -0.43 + Math.floor(i / 3) * 0.43, 0], [Math.PI / 2, 0, 0], tube);
        });
        pen.at([0.85, 0, 0], [0, Math.PI / 2, 0], () => {
          pen.seam([[-0.6, 0.08], [0.1, 0.08], [0.3, -0.2], [0.65, -0.2]], 0.04);
          pen.ticks(-0.5, -0.55, 5, 0.32, 0.11);
        });
        pen.acrossX([-0.3, -0.92, -0.15], () => pen.cyl('frame', 0.24, -0.4, 0.4, 10));
      });
      // The top row of tubes can be blown off. The other two go on firing.
      const top = b.plate(`rackTop${side}`, rack);
      pen.on(top, side === 'R', () => {
        pen.prism('armour', rect(1.7, 0.585, 0.14, 0, 0.5075), -0.8, 0.8, 0.08);
        pen.at([0, 0, 0.8], [0, 0, 0], () => {
          pen.frame('armourDark', rect(1.66, 0.565, 0.14, 0, 0.4975), rect(1.46, 0.45, 0.1, 0, 0.455), -0.05, 0.12, 0.03);
          for (let i = 0; i < 3; i++) pen.at([-0.46 + i * 0.46, 0.43, 0], [Math.PI / 2, 0, 0], tube);
        });
        pen.box('armourDark', 0.5, 0.14, 1.0, [-0.3, 0.86, -0.1], [0, 0, 0], 0.04);
      });
      b.wound(top, side === 'R', () => pen.at([0, 0.24, 0], [0, 0, 0], () => pen.stretch([1.05, 1, 1], () => pen.torn(0.72, 0.5, 4))));
      b.weak(`rack${side}`, rack, [0, 0, 0], 1.0, 'shoot');
      b.socket(`rack${side}`, rack, [0, 0, 0.95]);
      // Launch blast over the tubes.
      const flash = b.effect(`rackFlame${side}`, rack, [0, 0, 0.95]);
      pen.on(flash, false, () => pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => {
        pen.lathe('glow', [[0.55, 0], [0.8, 0.35], [0.3, 0.7], [0, 1.9]], 7);
        for (let i = 0; i < 5; i++) pen.at([0, 0, 0], [0, (i / 5) * Math.PI * 2, 0.9], () => pen.lathe('glow', [[0.22, 0.3], [0.3, 0.8], [0, 1.7]], 5));
      }));
    }
    pen.on('chest', false, () => {
      // Bare struts, with daylight between the racks and the body.
      pen.both(() => {
        const x = m.deckSpread + 1.0;
        pen.along([0.5, m.deck[1] - 0.2, m.deck[2]], [x, m.deck[1] + 0.3, m.deck[2]], (l) => pen.hull('frame', [{ y: -l, w: 0.36, d: 0.4 }, { y: 0, w: 0.5, d: 0.56 }], 0.05));
        pen.hose('armourDark', [[0.7, m.deck[1] - 0.6, m.deck[2] - 0.3], [1.3, m.deck[1] - 0.2, m.deck[2] - 0.4], [x, m.deck[1] + 0.3, m.deck[2] - 0.2]], 0.09, 8, 6);
      });
      antenna(b, 0.3, m.deck[1] + 0.1, 0.1, 1.9, 0);
      pen.at([0.3, m.deck[1] + 2.02, 0.1], [0, 0, 0], () => pen.ball('glow', 0.07, 6));
      pen.hull('armour', [{ y: m.deck[1] - 0.1, w: 0.8, d: 0.7, z: -0.3 }, { y: m.deck[1] + 0.34, w: 0.56, d: 0.5, z: -0.35 }], 0.06);
    });
  },
  tanks(b, m) {
    const { pen } = b;
    for (const side of ['L', 'R'] as const) {
      const sx = side === 'L' ? 1 : -1;
      const tank = b.plate(`tank${side}`, 'chest', [sx * 1.12, m.back[1] + 1.25, m.back[2] + 0.25], [-0.08, 0, sx * -0.42]);
      pen.on(tank, side === 'R', () => {
        pen.lathe('armour', [[0, -1.3], [0.4, -1.18], [0.64, -0.9], [0.66, -0.5]], 14);
        pen.lathe('armour', [[0.66, -0.4], [0.68, 0.62]], 14);
        for (const y of [-0.45, 0.56]) pen.lathe('frame', [[0.65, y - 0.1], [0.75, y - 0.07], [0.75, y + 0.07], [0.65, y + 0.1]], 14);
      });
      // The top with its neck and filler cap blows off; the tank itself stays, because it can be shot.
      const top = b.plate(`tankTop${side}`, tank);
      pen.on(top, side === 'R', () => {
        pen.lathe('armour', [[0.68, 0.62], [0.6, 0.98], [0.34, 1.22], [0.2, 1.26]], 14);
        pen.lathe('armourDark', [[0.28, 1.2], [0.28, 1.56], [0.36, 1.62], [0.36, 1.82], [0.26, 1.86]], 12);
        pen.lathe('frame', [[0.2, 1.865], [0, 1.84]], 10);
        pen.hose('frame', [[0.4, 0.95, 0.3], [0.65, 1.35, 0.6], [0.6, 0.7, 0.95]], 0.09);
      });
      b.wound(top, side === 'R', () => pen.at([0, 0.64, 0], [0, 0, 0], () => pen.torn(0.62, 0.6)));
      b.weak(`tank${side}`, tank, [0, 0, 0], 0.85, 'shoot');
    }
    pen.on('chest', false, () => pen.at([0, m.deck[1] + 0.35, -1.15], [-0.1, 0, 0], () => {
      pen.lathe('armourDark', [[0.24, 0], [0.24, 0.85], [0.34, 0.95], [0.34, 1.2], [0.26, 1.24]], 12);
      pen.lathe('glow', [[0.24, 1.245], [0, 1.16]], 12);
    }));
  },
  coils(b, m) {
    const { pen } = b;
    const tops: THREE.Vector3[] = [];
    // The front two can be shot off, and take their lightning with them.
    const spots = [['coilL', 0.5, 0.2, 1.6, -0.06], ['coilR', -0.5, 0.2, 1.6, -0.06], ['chest', 0.44, -0.55, 2.05, 0.1], ['chest', -0.44, -0.55, 2.05, 0.1]] as const;
    for (const [node, x, z, h, lean] of spots) {
      if (node !== 'chest') b.plate(node, 'chest');
      pen.on(node, false, () => {
        const base: [number, number, number] = [x, m.deck[1] - 0.12, m.deck[2] + z];
        const rot: [number, number, number] = [-lean, 0, -Math.sign(x) * 0.2];
        tops.push(new THREE.Vector3(0, h + 0.3, 0).applyEuler(new THREE.Euler(...rot)).add(new THREE.Vector3(...base)));
        pen.at(base, rot, () => {
          pen.cyl('armourDark', 0.36, 0, 0.24, 12);
          pen.cyl('frame', 0.15, 0.1, h, 10, 0.02);
          for (let i = 0; i < 6; i++) {
            const y = 0.4 + (i * (h - 0.66)) / 6;
            const r = 0.34 - i * 0.008;
            pen.lathe('armour', [[r * 0.62, y - 0.075], [r, y - 0.035], [r, y + 0.035], [r * 0.62, y + 0.075]], 12);
          }
          // Open collar at the top, where the lightning leaves.
          pen.lathe('armour', [[0.18, h - 0.14], [0.34, h], [0.34, h + 0.3], [0.26, h + 0.3], [0.22, h + 0.1]], 12);
          pen.lathe('glow', [[0.23, h + 0.14], [0, h + 0.26]], 10);
        });
        if (node !== 'chest') b.wound(node, false, () => pen.at(base, rot, () => {
          pen.cyl('armourDark', 0.36, 0, 0.24, 12);
          pen.at([0, 0.26, 0], [0, 0, 0], () => pen.torn(0.3, 0.42));
        }));
      });
    }
    pen.on('chest', false, () => pen.both(() => antenna(b, 1.0, m.deck[1] - 0.3, m.deck[2] - 0.3, 1.0, -0.45)));
    for (const [node, pairs] of [['chest', [[2, 3]]], ['coilL', [[0, 2], [0, 3]]], ['coilR', [[1, 3], [1, 2]]]] as const) pen.on(b.effect(`arcs:${node}`, node, [0, 0, 0]), false, () => {
      for (const [i, j] of pairs) {
        const points: [number, number, number][] = [];
        for (let k = 0; k <= 4; k++) {
          const p = tops[i].clone().lerp(tops[j], k / 4);
          if (k % 4) p.add(new THREE.Vector3(((k * 7 + i) % 3 - 1) * 0.28, k % 2 ? 0.42 : -0.18, ((k * 5 + j) % 3 - 1) * 0.28));
          points.push([p.x, p.y, p.z]);
        }
        for (let k = 0; k < 4; k++) pen.hose('glow', [points[k], points[k + 1]], 0.045, 1, 3);
      }
    });
  },
  jets(b, m) {
    const { pen } = b;
    for (const side of ['L', 'R'] as const) {
      const sx = side === 'L' ? 1 : -1;
      const jet = b.plate(`jet${side}`, 'chest', [sx * 0.95, m.back[1] + 0.85, m.back[2] - 0.45], [0.34, 0, sx * -0.36]);
      pen.on(jet, side === 'R', () => {
        pen.lathe('armour', [[0.6, -0.7], [0.72, -0.45], [0.72, 0.85], [0.56, 1.35]], 14);
        pen.lathe('armourDark', [[0.54, 1.34], [0.62, 1.42], [0.52, 1.64]], 14, false, 'end');
        pen.lathe('frame', [[0.42, 1.28], [0.52, 1.645]], 14, true);
        pen.lathe('armourDark', [[0.78, -1.5], [0.7, -1.24], [0.48, -0.7]], 14, false, 'start');
        pen.lathe('glow', [[0, -1.1], [0.72, -1.505]].reverse() as [number, number][], 14, true);
        pen.lathe('signal', [[0.69, -1.24], [0.79, -1.18], [0.79, -1.04], [0.66, -0.98]], 14);
        for (const y of [-0.1, 0.55]) pen.lathe('frame', [[0.72, y - 0.08], [0.78, y - 0.05], [0.78, y + 0.05], [0.72, y + 0.08]], 14);
      });
      const wing = b.plate(`wing${side}`, jet, [sx * 0.62, 0.1, 0]);
      pen.on(wing, side === 'R', () => pen.prism('armour', [[0, -0.55], [1.2, 0.6], [1.3, 1.25], [0.95, 1.2], [0, 0.65]], -0.09, 0.09, 0.05));
      b.wound(wing, side === 'R', () => pen.at([0.06, 0, 0], [0, 0, -Math.PI / 2], () => pen.stretch([1.5, 1, 0.6], () => pen.torn(0.3, 0.5))));
      b.weak(`jet${side}`, jet, [0, -0.7, 0], 0.8, 'shoot');
      const flame = b.effect(`jetFlame${side}`, jet, [0, -1.45, 0]);
      pen.on(flame, false, () => {
        pen.lathe('glow', [[0, -3.4], [0.3, -2.5], [0.66, -1.6], [0.5, -1.0], [0.62, -0.55], [0.6, 0]], 7);
      });
    }
  },
  mast(b, m) {
    const { pen } = b;
    const mast = b.plate('mast', 'chest', [-0.35, m.deck[1] - 0.1, m.deck[2]]);
    pen.on(mast, false, () => {
      pen.hull('frame', [{ y: 0, w: 0.3, d: 0.34 }, { y: 0.5, w: 0.2, d: 0.24 }], 0.04);
      pen.at([0, 0.68, 0.1], [0, 0, 0], () => {
        pen.prism('armour', mirrorPoly([[0.18, 0.2], [0.26, 0], [0.18, -0.2]]), -0.4, 0.4, 0.06);
        pen.at([0, 0, 0.4], [Math.PI / 2, 0, 0], () => {
          pen.lathe('frame', [[0.15, 0], [0.15, 0.05], [0.12, 0.05]], 10);
          pen.lathe('glow', [[0.12, 0.045], [0, 0.03]], 10);
        });
      });
    });
    b.wound(mast, false, () => pen.torn(0.2, 0.4));
    pen.on('chest', false, () => {
      antenna(b, 0.4, m.deck[1], m.deck[2], 1.9);
      antenna(b, 0.55, m.deck[1] - 0.1, m.deck[2] - 0.1, 1.2, -0.3);
      // Ranging lens slung under the cockpit.
      pen.at([0, -0.04, 1.02], [Math.PI / 2, 0, 0], () => {
        pen.lathe('armourDark', [[0.34, -0.4], [0.36, 0.06], [0.28, 0.14], [0.22, 0.14], [0.2, 0.06]], 12);
        pen.lathe('frame', [[0.2, 0.055], [0.1, 0.1], [0, 0.11]], 12);
      });
    });
  },
  fins(b, m) {
    for (const side of ['L', 'R'] as const) {
      const sx = side === 'L' ? 1 : -1, fin = b.plate(`fin${side}`, 'chest', [sx * 0.45, m.deck[1] - 0.2, m.deck[2]], [0, 0, sx * -0.45]);
      b.pen.on(fin, side === 'R', () => b.pen.sidePrism('armour', [[0.1, 0], [0.0, 0.6], [-1.4, 2.0], [-0.95, 0.5], [-0.5, -0.1]], -0.06, 0.06, 0.04));
      b.wound(fin, side === 'R', () => b.pen.at([0, 0.1, -0.2], [0, 0, 0], () => b.pen.stretch([0.7, 1, 1.5], () => b.pen.torn(0.24, 0.42))));
    }
    b.pen.on('chest', false, () => {
      antenna(b, 0.12, m.deck[1], m.deck[2], 1.6, -0.4);
      antenna(b, -0.12, m.deck[1], m.deck[2], 1.2, -0.55);
    });
  },
};

export function buildBack(b: Builder, m: Mounts): void {
  const { kind } = b.recipe.back;
  if (kind !== 'none') BACKS[kind](b, m);
  b.socket('back', 'chest', [0, m.deck[1] + 0.05, m.deck[2] - 0.35]);
}
