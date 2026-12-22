import { Builder, type Mounts } from './blueprint';
import { mirrorPoly, rect, scalePoly, type Slice } from './pen';
import * as THREE from 'three';
import type { V2, V3 } from './types';

const WINDOW: V2[] = mirrorPoly([[0.34, 0.7], [0.6, 0.38], [0.56, -0.24], [0.33, -0.68]]);
const WINDOW_TILT = -0.2;

/**
 * Cockpit pod: an armoured egg with a real opening, a dark cavity, a seated
 * pilot and a faceted canopy hinged along its top edge.
 */
function pod(b: Builder, at: V3, scale = 1): void {
  const { pen } = b;
  b.node('pod', 'chest', at);
  const windowAt: V3 = [0, 1.46 * scale, 1.14 * scale];
  const s = (p: V3): V3 => [p[0] * scale, p[1] * scale, p[2] * scale];

  pen.on('pod', false, () => pen.at([0, 0, 0], [0, 0, 0], () => {
    // Window surround and the cavity behind it.
    pen.at([0, 1.46, 1.14], [WINDOW_TILT, 0, 0], () => {
      const outer = mirrorPoly([[0.5, 1.0], [0.86, 0.5], [0.84, -0.36], [0.56, -0.92]]);
      pen.frame('armour', outer, WINDOW, -0.42, 0, 0.07);
      const ring = (z: number, k: number) => WINDOW.map(([x, y]) => new THREE.Vector3(x * k, y * k, z));
      pen.loft('frame', [ring(-1.0, 0.96), ring(-0.02, 1)], true, false, true);
      // Consoles, seat and a dim instrument glow.
      pen.both(() => {
        pen.box('armourDark', 0.2, 0.2, 0.5, [0.44, -0.42, -0.34], [0, 0, 0.35], 0.04);
        pen.box('glow', 0.05, 0.03, 0.16, [0.37, -0.31, -0.24], [0, 0, 0.35], 0.006);
      });
      pen.hull('armourDark', [{ y: -0.55, w: 0.62, d: 0.16, z: -0.86 }, { y: 0.42, w: 0.5, d: 0.14, z: -0.88 }], 0.04);
    });
    // Cheeks carry the egg shape back to the engine block.
    pen.both(() => {
      pen.sidePrism('armour', [[1.2, 0.5], [1.12, 1.5], [0.86, 2.24], [0.45, 2.62], [-0.35, 2.5], [-0.35, 0.3], [0.8, 0.16]], 0.6, 0.93, 0.13, { scale: [0.86, 0.84], back: 0 });
      pen.at([0.93, 1.36, 0.36], [0, Math.PI / 2, 0], () => {
        pen.seam([[-0.35, 0.72], [-0.35, 0.1], [-0.12, -0.1], [0.42, -0.1]], 0.03);
        pen.ticks(0.08, 0.3, 4, 0.2, 0.08, -0.05);
      });
    });
    // Crown and brow over the canopy.
    const brow: Slice = { y: 2.52, w: 1.3, d: 1.24, z: 0.2, c: 0.32 };
    const crown: Slice = { y: 2.84, w: 0.78, d: 0.78, z: 0.06, c: 0.22 };
    pen.hull('armour', [{ y: 2.1, w: 1.5, d: 1.42, z: 0.24, c: 0.32 }, brow, crown], 0.06);
    pen.face(brow, crown, 'front', () => pen.seam([[-0.24, -0.08], [-0.16, 0.06], [0.16, 0.06], [0.24, -0.08]], 0.03));
    pen.box('armourDark', 0.46, 0.1, 0.24, [0, 2.36, 0.93], [-0.35, 0, 0], 0.03);
    // Chin, darker than the crown, ending in a keel.
    const chinLo: Slice = { y: 0.16, w: 1.02, d: 1.36, z: 0.42, c: 0.2 };
    const chinHi: Slice = { y: 0.62, w: 1.5, d: 1.62, z: 0.44, c: 0.26 };
    pen.hull('armourDark', [{ y: -0.34, w: 0.6, d: 0.8, z: 0.36, c: 0.14 }, chinLo, chinHi], 0.07);
    pen.face(chinLo, chinHi, 'front', (w, h) => {
      pen.prism('armourDark', mirrorPoly([[w * 0.42, h * 0.46], [w * 0.42, -h * 0.1], [w * 0.26, -h * 0.52]]), -0.04, 0.07, 0.03);
      pen.seam([[-0.24, -0.14], [0.24, -0.14]], 0.025, 0.08);
      pen.both(() => pen.bolt(w * 0.33, -h * 0.02));
      // Release latch: the smaller rip mark under the hatch.
      pen.box('signal', 0.42, 0.055, 0.05, [0, 0.1, 0.085], [0, 0, 0], 0.012);
      pen.box('signal', 0.34, 0.035, 0.05, [0, 0.015, 0.085], [0, 0, 0], 0.01);
    });
    pen.both(() => pen.face(chinLo, chinHi, 'left', (w) => pen.ticks(-w * 0.32, -0.14, 5, 0.24, 0.09, 0.05)));
  }, scale));

  pilot(b, 'pod', s([0, 0.84, 0.42]), scale);

  // The hatch's origin is its hinge line, so opening it is one rotation.
  const hingeUp = 0.78 * scale;
  const hinge: V3 = [0, windowAt[1] + Math.cos(WINDOW_TILT) * hingeUp, windowAt[2] + Math.sin(WINDOW_TILT) * hingeUp];
  b.node('hatch', 'pod', hinge, [WINDOW_TILT, 0, 0]);
  pen.on('hatch', false, () => pen.at([0, -hingeUp, 0], [0, 0, 0], () => {
    pen.frame('signal', scalePoly(WINDOW, 1.16, 1.13), scalePoly(WINDOW, 0.97, 0.98), 0.0, 0.13, 0.035);
    // A solid lower half, so it is a hatch and not a hoop once it lies torn off. Open above it, so the pilot reads.
    pen.prism('armour', mirrorPoly([[0.575, -0.02], [0.555, -0.24], [0.335, -0.67]]), 0.01, 0.1, 0.035);
    pen.both(() => pen.seam([[0.12, -0.16], [0.4, -0.16]], 0.04, 0.105));
    for (const y of [-0.3, -0.42, -0.54]) pen.decal('frame', rect(0.5, 0.06, 0.02, 0, y), 0.104);
    pen.hose('signal', [[-0.5, 0.36, 0.08], [0, 0.42, 0.16], [0.5, 0.36, 0.08]], 0.028, 4, 4);
    pen.seam([[-0.42, 0.14], [-0.16, 0.52]], 0.05, 0.08, 'glass');
    pen.seam([[-0.36, -0.02], [-0.26, 0.13]], 0.03, 0.08, 'glass');
    pen.both(() => {
      pen.acrossX([0.27, 0.81, 0.04], () => pen.cyl('frame', 0.075, -0.1, 0.1, 10, 0.015));
      pen.box('signal', 0.12, 0.16, 0.1, [0.27, -0.79, 0.09], [0.2, 0, 0], 0.02);
    });
    // Grab bar: this is what the player pulls.
    pen.box('signal', 0.6, 0.07, 0.07, [0, -0.86, 0.15], [0, 0, 0], 0.02);
  }, scale));
  b.weak('hatch', 'hatch', [0, -hingeUp, 0.1], 0.8 * scale, 'rip');
  b.socket('cockpit', 'pod', s([0, 1.62, 0.5]));
}

/** Seated pilot, readable at 1.8 m scale: pale face, shoulders, hands on the sticks. */
function pilot(b: Builder, parent: string, at: V3, scale: number): void {
  const { pen } = b;
  const k = scale * 1.12;
  b.node('pilot', parent, at);
  b.node('pilotHead', 'pilot', [0, 0.66 * k, 0.02 * k]);
  pen.on('pilot', false, () => pen.at([0, 0, 0], [0, 0, 0], () => {
    pen.hull('armour', [{ y: 0.04, w: 0.36, d: 0.26 }, { y: 0.36, w: 0.5, d: 0.32 }, { y: 0.58, w: 0.36, d: 0.24 }], 0.04);
    pen.at([0, 0.34, 0.165], [0, 0, 0], () => {
      pen.seam([[-0.15, 0.12], [0, -0.04], [0.15, 0.12]], 0.035);
      pen.seam([[0, -0.04], [0, -0.22]], 0.035);
    });
  }, k));
  pen.on('pilotHead', false, () => pen.at([0, 0, 0], [0, 0, 0], () => {
    pen.hull('armourDark', [{ y: -0.02, w: 0.2, d: 0.24, c: 0.06 }, { y: 0.12, w: 0.3, d: 0.32, c: 0.09 }, { y: 0.26, w: 0.28, d: 0.3, c: 0.09 }, { y: 0.34, w: 0.14, d: 0.18, c: 0.05 }], 0.03);
    // A lit face under the helmet: the one bright spot in a dark cavity.
    pen.at([0, 0, 0.172], [0, 0, 0], () => {
      pen.decal('glow', mirrorPoly([[0.095, 0.2], [0.09, 0.09], [0.04, 0.025]]), 0);
      pen.seam([[-0.07, 0.15], [0.07, 0.15]], 0.028, 0.006);
    });
    pen.both(() => pen.acrossX([0.15, 0.13, 0], () => pen.cyl('armour', 0.06, -0.01, 0.035, 8, 0.008)));
  }, k));
  // Limbs hang on their own nodes so a thrown pilot can flail.
  for (const [side, sx] of [['L', 1], ['R', -1]] as const) {
    const arm = b.node(`pilotArm${side}`, 'pilot', [sx * 0.29 * k, 0.48 * k, 0]);
    pen.on(arm, side === 'R', () => pen.at([0, 0, 0], [0, 0, 0], () => {
      pen.hull('armour', [{ y: -0.1, w: 0.18, d: 0.2 }, { y: 0.09, w: 0.16, d: 0.18 }], 0.03);
      pen.along([0.02, -0.06, 0.02], [0.08, -0.32, 0.12], (l) => pen.hull('armourDark', [{ y: -l, w: 0.12, d: 0.13 }, { y: 0, w: 0.14, d: 0.15 }], 0.02));
      pen.along([0.08, -0.32, 0.1], [-0.02, -0.38, 0.44], (l) => pen.hull('armour', [{ y: -l, w: 0.1, d: 0.11 }, { y: 0, w: 0.12, d: 0.13 }], 0.02));
    }, k));
    const leg = b.node(`pilotLeg${side}`, 'pilot', [sx * 0.12 * k, 0.06 * k, 0.04 * k]);
    pen.on(leg, side === 'R', () => pen.at([0, 0, 0], [0, 0, 0], () => {
      pen.along([0, 0, 0], [0.05, 0.02, 0.4], (l) => pen.hull('armourDark', [{ y: -l, w: 0.15, d: 0.14 }, { y: 0, w: 0.18, d: 0.18 }], 0.03));
      pen.along([0.05, 0.02, 0.4], [0.06, -0.36, 0.46], (l) => pen.hull('armour', [{ y: -l, w: 0.13, d: 0.14 }, { y: 0, w: 0.14, d: 0.14 }], 0.02));
    }, k));
  }
}

/** Waist ring and the hoses that cross it; shared by every upright torso. */
function waist(b: Builder, r: number): void {
  const { pen } = b;
  pen.on('chest', false, () => {
    pen.lathe('frame', [[r * 0.8, -0.34], [r, -0.26], [r, -0.16], [r * 0.84, -0.12], [r * 0.84, -0.04], [r * 1.08, 0], [r * 1.08, 0.2]], 16);
    pen.lathe('armourDark', [[r * 1.02, -0.02], [r * 1.18, 0.03], [r * 1.18, 0.12], [r * 1.02, 0.17]], 16);
  });
}

/** Glowing core on the back with a ring to rip: every titan has one in the same place. */
function reactor(b: Builder, at: V3): void {
  b.node('reactor', 'chest', at, [0, Math.PI, 0]);
  b.pen.on('reactor', false, () => b.pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => {
    b.pen.lathe('armourDark', [[0.52, -0.05], [0.52, 0.08], [0.44, 0.15], [0.38, 0.15], [0.35, 0.06]], 12);
    b.pen.lathe('signal', [[0.35, 0.05], [0.35, 0.17], [0.31, 0.21], [0.24, 0.21], [0.22, 0.1]], 12);
    b.pen.lathe('glow', [[0.22, 0.08], [0.14, 0.15], [0, 0.17]], 12);
  }));
  b.weak('reactor', 'reactor', [0, 0, 0.1], 0.5, 'shoot');
}

function bulk(b: Builder, w: number): Mounts {
  const { pen } = b;
  waist(b, 0.62);
  pod(b, [0, 0.12, 0.2], 0.92);
  pen.on('chest', false, () => {
    // Engine block.
    const lo: Slice = { y: 0.5, w: 2.3 * w, d: 0.95, z: -0.62, c: 0.2 };
    const hi: Slice = { y: 1.9, w: 2.7 * w, d: 1.15, z: -0.62, c: 0.24 };
    pen.hull('armourDark', [{ y: 0.12, w: 1.5 * w, d: 0.7, z: -0.45, c: 0.16 }, lo, hi, { y: 2.38, w: 2.3 * w, d: 0.85, z: -0.5, c: 0.2 }], 0.07);
    pen.face(lo, hi, 'back', () => pen.both(() => pen.at([0.86 * w, 0.02, 0], [0, 0, 0], () => pen.vent(0.62, 1.0, 5, 'armour'))));
    pen.both(() => {
      // Frame behind the breakable chest plate: ribs and pipes, so a broken plate shows a machine.
      pen.prism('frame', [[0.72, 0.45], [1.42 * w, 0.45], [1.52 * w, 1.0], [1.52 * w, 1.92], [1.28 * w, 2.18], [0.72, 2.16]], -0.7, 0.62, 0.06);
      for (let i = 0; i < 4; i++) pen.box('armourDark', 0.6 * w, 0.09, 0.08, [1.14 * w, 1.2 + i * 0.24, 0.64], [0, 0, 0], 0.02);
      pen.hose('armourDark', [[0.92 * w, 1.05, 0.62], [0.88 * w, 1.4, 0.76], [1.0 * w, 1.75, 0.76], [0.94 * w, 2.05, 0.6]], 0.055, 8, 6);
      // Intake box under it.
      pen.prism('armourDark', [[0.86, 0.36], [1.34 * w, 0.36], [1.56 * w, 0.62], [1.56 * w, 1.04], [0.84, 1.04]], -0.66, 0.8, 0.07);
      pen.at([1.2 * w, 0.72, 0.8], [0, 0, 0], () => pen.vent(0.56, 0.46, 3, 'armour', 'armourDark'));
      pen.at([1.56 * w, 0.8, 0.1], [0, Math.PI / 2, 0], () => pen.ticks(-0.5, -0.1, 5, 0.22, 0.09, 0.04));
      // Shoulder axle.
      pen.acrossX([1.66 * w, 1.62, -0.05], () => {
        pen.cyl('frame', 0.36, -0.2, 0.34, 14);
        pen.lathe('armourDark', [[0.46, -0.16], [0.46, 0.0], [0.38, 0.06]], 14);
      });
      // Waist hoses.
      pen.hose('frame', [[0.86, 0.5, 0.45], [0.98, 0.1, 0.55], [0.72, -0.35, 0.42]], 0.07);
      pen.hose('frame', [[1.02, 0.5, 0.05], [1.14, 0.02, 0.1], [0.7, -0.42, 0.1]], 0.055);
    });
  });
  for (const side of ['L', 'R'] as const) {
    const name = b.plate(`chest${side}`, 'chest');
    pen.on(name, side === 'R', () => {
      pen.prism('armour', [[0.76, 1.08], [1.6 * w, 1.08], [1.66 * w, 1.9], [1.34 * w, 2.36], [0.76, 2.32]], -0.6, 0.95, 0.14, { scale: [0.94, 0.94], back: 0.06 });
      pen.at([1.18 * w, 1.66, 0.95], [0, 0, 0], () => {
        pen.seam([[-0.3, -0.24], [0.06, -0.24], [0.16, -0.14], [0.32, -0.14]], 0.03);
        pen.seam([[0.06, 0.28], [-0.02, 0.18], [-0.02, 0.06], [0.06, -0.02], [0.14, 0.06], [0.14, 0.18], [0.06, 0.28]], 0.022);
        pen.bolt(-0.26, 0.32);
        pen.bolt(-0.26, -0.36);
        pen.ticks(0.12, -0.42, 3, 0.12, 0.07);
      });
      // Top deck: two dark slots under a raised lip.
      pen.at([1.06 * w, 2.31, 0.32], [-Math.PI / 2, 0, 0], () => {
        pen.prism('armour', rect(0.5, 0.62, 0.08), -0.02, 0.07, 0.03);
        for (const y of [-0.16, 0, 0.16]) pen.decal('frame', rect(0.34, 0.075, 0.02, 0, y), 0.078);
      });
      pen.at([1.63 * w, 1.55, 0.2], [0, Math.PI / 2, 0], () => {
        pen.seam([[-0.6, 0.12], [0.1, 0.12], [0.25, -0.05], [0.7, -0.05]], 0.03, 0.03);
      });
    });
  }
  reactor(b, [0, 1.25, -1.22]);
  return { shoulder: [1.94 * w, 1.62, -0.05], pauldron: [2.06 * w, 1.9, -0.05], deck: [0, 2.36, -0.45], back: [0, 1.5, -1.15], deckSpread: 1.0 * w };
}

/** Hunched, narrow-waisted body for the sniper, duelist and bomber. */
function lean(b: Builder, w: number): Mounts {
  const { pen } = b;
  waist(b, 0.44);
  pod(b, [0, 0.1, 0.16], 0.86);
  pen.on('chest', false, () => {
    const lo: Slice = { y: 0.4, w: 0.9, d: 0.7, z: -0.3 };
    const hi: Slice = { y: 1.5, w: 1.9 * w, d: 0.95, z: -0.45, c: 0.22 };
    pen.hull('armourDark', [lo, hi, { y: 2.2, w: 1.7 * w, d: 0.7, z: -0.5, c: 0.2 }], 0.07);
    pen.face(lo, hi, 'back', () => pen.vent(0.5, 0.6, 4, 'armour'));
    pen.both(() => {
      pen.along([0.6, 1.5, -0.1], [1.36 * w, 1.72, -0.12], (l) => pen.hull('frame', [{ y: -l, w: 0.42, d: 0.46 }, { y: 0, w: 0.6, d: 0.7 }], 0.05));
      pen.acrossX([1.34 * w, 1.7, -0.12], () => pen.cyl('frame', 0.28, -0.1, 0.26, 12));
      pen.hose('frame', [[0.5, 0.7, 0.2], [0.62, 0.25, 0.4], [0.42, -0.3, 0.3]], 0.05);
      pen.hose('frame', [[0.55, 0.9, -0.5], [0.72, 0.3, -0.5], [0.4, -0.25, -0.25]], 0.05);
    });
  });
  for (const side of ['L', 'R'] as const) {
    const name = b.plate(`chest${side}`, 'chest');
    pen.on(name, side === 'R', () => {
      pen.at([0.98 * w, 1.62, 0.1], [0, 0.28, -0.12], () => {
        pen.prism('armour', [[-0.3, -0.62], [0.12, -0.5], [0.44, 0.02], [0.4, 0.42], [-0.3, 0.6]], -0.5, 0.52, 0.12, { scale: [0.72, 0.78], back: 0.05 });
        pen.at([0, 0, 0.52], [0, 0, 0], () => {
          pen.seam([[-0.18, 0.1], [0.04, 0.02], [0.22, 0.02]], 0.028);
          pen.ticks(-0.12, -0.3, 3, 0.16, 0.07, 0.05);
          pen.bolt(-0.16, 0.3, 0.036);
        });
      });
    });
  }
  reactor(b, [0, 1.72, -1.0]);
  return { shoulder: [1.6 * w, 1.7, -0.12], pauldron: [1.68 * w, 1.98, -0.12], deck: [0, 2.2, -0.5], back: [0, 1.5, -0.95], deckSpread: 0.62 * w };
}

/** Round pressure vessel for the furnace. */
function boiler(b: Builder, w: number): Mounts {
  const { pen } = b;
  waist(b, 0.6);
  pod(b, [0, 0.02, 0.68], 0.94);
  pen.on('chest', false, () => {
    // Belly porthole: the firebox showing through vertical bars.
    pen.at([0, -0.18, 1.62], [0.08, 0, 0], () => {
      pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => {
        pen.lathe('armour', [[0.74, -0.5], [0.76, 0.06], [0.68, 0.18], [0.58, 0.18], [0.54, 0.06]], 16, false, 'end');
        pen.lathe('glow', [[0.54, 0.05], [0, 0.09]], 16);
      });
      for (const x of [-0.3, -0.1, 0.1, 0.3]) pen.box('armourDark', 0.085, 2 * Math.sqrt(0.29 - x * x), 0.07, [x, 0, 0.13]);
      for (let i = 0; i < 8; i++) pen.at([Math.sin((i / 8) * 6.283) * 0.65, Math.cos((i / 8) * 6.283) * 0.65, 0.18], [0, 0, 0], () => pen.bolt(0, 0, 0.05));
    });
    // Domed head over the cockpit with two round eyes.
    pen.at([0, 2.66, -0.05], [0, 0, 0], () => {
      pen.lathe('armour', [[0.86, -0.2], [0.84, 0.16], [0.68, 0.46], [0.4, 0.66], [0, 0.72]], 16);
      pen.lathe('frame', [[0.9, -0.24], [0.93, -0.12], [0.86, -0.08]], 16);
      pen.both(() => pen.at([0.34, 0.14, 0.78], [Math.PI / 2 - 0.18, 0, 0], () => {
        pen.lathe('frame', [[0.21, -0.2], [0.21, 0.06], [0.16, 0.08]], 12);
        pen.lathe('glow', [[0.15, 0.075], [0, 0.11]], 12);
      }));
    });
    pen.at([0, 0, -0.35], [0, 0, 0], () => pen.stretch([w, 1, 0.86], () => {
      pen.lathe('armourDark', [[0.6, 0.1], [1.1, 0.4], [1.3, 0.75], [1.3, 0.86]], 20);
      pen.lathe('armourDark', [[1.26, 0.84], [1.42, 1.15], [1.42, 1.55], [1.26, 1.86]], 20);
      pen.lathe('armour', [[1.3, 1.84], [1.4, 1.98], [1.24, 2.32], [0.8, 2.55], [0.45, 2.6]], 20);
      for (const y of [1.08, 1.6]) pen.lathe('frame', [[1.39, y - 0.06], [1.47, y - 0.04], [1.47, y + 0.04], [1.39, y + 0.06]], 20);
      // Furnace grate glowing between the vessel's staves.
      for (let i = 0; i < 9; i++) {
        const t = Math.PI * (0.62 + (i / 8) * 0.76);
        pen.at([Math.sin(t) * 1.27, 1.34, Math.cos(t) * 1.27], [0, t, 0], () => pen.box('glow', 0.1, 0.34, 0.03));
      }
    }));
    pen.both(() => {
      pen.acrossX([1.46 * w, 1.6, -0.2], () => {
        pen.cyl('frame', 0.36, -0.3, 0.36, 14);
        pen.lathe('armourDark', [[0.46, -0.16], [0.46, 0.0], [0.38, 0.06]], 14);
      });
      pen.hose('armourDark', [[0.8, 2.3, -0.9], [1.35 * w, 2.5, -0.7], [1.6 * w, 1.9, -0.45]], 0.1);
      pen.hose('frame', [[0.8, 0.5, 0.35], [0.98, 0.1, 0.5], [0.7, -0.35, 0.4]], 0.07);
    });
  });
  for (const side of ['L', 'R'] as const) {
    const name = b.plate(`chest${side}`, 'chest');
    pen.on(name, side === 'R', () => {
      // Three curved staves over the vessel.
      for (const [i, t] of [0.72, 1.12, 1.52].entries()) {
        pen.at([Math.sin(t) * 1.3 * w, 1.35, -0.35 + Math.cos(t) * 1.3], [0, t, 0], () => {
          pen.prism('armour', rect(0.5, 0.92, 0.1), -0.04, 0.12, 0.05);
          pen.at([0, 0, 0.12], [0, 0, 0], () => {
            pen.bolt(0, 0.32);
            pen.bolt(0, -0.32);
            if (i === 0) pen.ticks(-0.1, -0.1, 4, 0.2, 0.06);
            else pen.seam([[-0.14, 0.04], [0.14, 0.04]], 0.03);
          });
        });
      }
    });
  }
  reactor(b, [0, 1.35, -1.66]);
  return { shoulder: [1.8 * w, 1.6, -0.2], pauldron: [1.9 * w, 1.9, -0.2], deck: [0, 2.5, -0.5], back: [0, 1.5, -1.6], deckSpread: 0.75 * w };
}

/** Wide armoured saucer slung between four legs. */
function saucer(b: Builder, w: number): Mounts {
  const { pen } = b;
  waist(b, 0.8);
  pod(b, [0, -0.34, 0.95], 0.8);
  pen.on('chest', false, () => {
    pen.hull('armourDark', [{ y: 0.1, w: 1.7 * w, d: 1.9, c: 0.5 }, { y: 0.6, w: 3.3 * w, d: 2.6, c: 0.9 }, { y: 0.72, w: 3.3 * w, d: 2.6, c: 0.9 }], 0.04);
    pen.hull('armour', [{ y: 0.7, w: 3.1 * w, d: 2.4, c: 0.85 }, { y: 1.24, w: 1.9 * w, d: 1.7, c: 0.5 }], 0.04);
    pen.hull('armour', [{ y: 1.2, w: 2.2 * w, d: 1.8, c: 0.5, z: -0.1 }, { y: 1.8, w: 1.4 * w, d: 1.2, c: 0.35, z: -0.15 }], 0.08);
    // Cockpit hood and the dome hatch beside it.
    pen.hull('armour', [{ y: 1.1, w: 1.24, d: 0.9, z: 0.8 }, { y: 1.56, w: 0.96, d: 0.6, z: 0.7 }], 0.07);
    pen.at([0.86, 1.6, 0.1], [0, 0, -0.2], () => {
      pen.cyl('armourDark', 0.28, -0.1, 0.18, 12);
      pen.cyl('frame', 0.18, 0.18, 0.3, 10);
    });
    pen.both(() => {
      pen.seam([[0.4, 0.3], [1.1, 0.3], [1.3, 0.55]], 0.035, 1.31);
    });
  });
  for (const side of ['L', 'R'] as const) {
    const name = b.plate(`chest${side}`, 'chest');
    pen.on(name, side === 'R', () => {
      // Wing plate: a long wedge sweeping out past the legs.
      pen.at([0.72, 1.06, -0.05], [0, 0, -0.24], () => {
        pen.at([0, 0, 0], [-Math.PI / 2, 0, 0], () => {
          pen.prism('armour', [[0, -1.2], [1.2 * w, -0.9], [2.15 * w, -0.05], [2.15 * w, 0.12], [0.9 * w, 1.15], [0, 1.2]], -0.24, 0.16, 0.08, { scale: [0.86, 0.82] });
          pen.prism('armourDark', [[0, -0.95], [0.9 * w, -0.75], [1.6 * w, 0], [0.7 * w, 0.9], [0, 0.95]], -0.5, -0.22, 0.1);
          pen.at([0, 0, 0.16], [0, 0, 0], () => {
            pen.seam([[0.2, 0.9], [0.8 * w, 0.6], [0.8 * w, -0.5], [0.3, -0.9]], 0.035);
            pen.seam([[0.8 * w, 0.1], [1.5 * w, 0.1]], 0.03);
            pen.ticks(1.0 * w, -0.45, 5, 0.26, 0.08, 0.05);
            pen.bolt(0.35, 0.5);
            pen.bolt(0.35, -0.5);
          });
        });
      });
    });
  }
  reactor(b, [0, 0.95, -1.2]);
  return { shoulder: [1.6 * w, 0.9, 0.6], pauldron: [1.6 * w, 1.2, 0.6], deck: [0, 1.72, -0.2], back: [0, 1.0, -1.25], deckSpread: 0.5 * w };
}

export function buildTorso(b: Builder): Mounts {
  const w = b.recipe.torso.width ?? 1;
  return { bulk, lean, boiler, saucer }[b.recipe.torso.kind](b, w);
}
