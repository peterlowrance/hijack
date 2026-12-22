import type { Builder, Mounts } from './blueprint';
import { mirrorPos } from './blueprint';
import type { Pen } from './pen';
import { mirrorPoly, rect, type Slice } from './pen';
import type { ArmKind, ArmRecipe, PauldronKind, Side, SurfaceRole, V3 } from './types';

/** Curling digit built from bevelled phalanges. Curl is about local x. */
function digit(pen: Pen, role: SurfaceRole, at: V3, rot: V3, lens: number[], curls: number[], w: number): void {
  const step = (i: number) => {
    if (i === lens.length) return;
    pen.at([0, 0, 0], [curls[i], 0, 0], () => {
      const l = lens[i];
      const s = w * (1 - i * 0.08);
      pen.acrossX([0, 0, 0], () => pen.cyl('frame', s * 0.46, -s * 0.42, s * 0.42, 8, 0.01));
      pen.hull(role, [{ y: -l, w: s * 0.86, d: s * 0.86 }, { y: -l * 0.45, w: s, d: s * 1.04 }, { y: -0.02, w: s * 0.84, d: s * 0.88 }], 0.025);
      pen.at([0, -l, 0], [0, 0, 0], () => step(i + 1));
    });
  };
  pen.at(at, rot, () => step(0));
}

/** Palm at the origin, fingers down -y, palm facing -z. */
function hand(pen: Pen, curl: number, k: number): void {
  pen.at([0, 0, 0], [0, 0, 0], () => {
    pen.hull('frame', [{ y: -0.42, w: 0.66, d: 0.4 }, { y: 0.1, w: 0.44, d: 0.4 }], 0.04);
    // Knuckle guard on the back of the hand.
    pen.at([0, -0.18, 0.19], [0.06, 0, 0], () => {
      pen.prism('armour', mirrorPoly([[0.26, 0.24], [0.38, 0.02], [0.38, -0.26]]), -0.06, 0.13, 0.05, { scale: [0.88, 0.86] });
      pen.seam([[-0.2, 0.0], [0.2, 0.0]], 0.028, 0.14);
    });
    for (let i = 0; i < 4; i++) {
      digit(pen, 'armour', [-0.3 + i * 0.2, -0.42, 0.08], [0, 0, (i - 1.5) * 0.05], [0.34, 0.3, 0.2], [curl * 0.4, curl, curl * 0.95], 0.2);
    }
    digit(pen, 'armour', [-0.34, -0.16, -0.02], [0.35, 0.5, -0.55], [0.32, 0.28], [curl * 0.3, curl * 0.6], 0.21);
  }, k);
}

/** Shoulder armour in its own node, centred on the shoulder. */
function pauldron(b: Builder, kind: PauldronKind, side: Side, at: V3): string | null {
  if (kind === 'none') return null;
  const { pen } = b;
  const name = b.plate(`pauldron${side}`, 'chest', mirrorPos(at, side));
  pen.on(name, side === 'R', () => {
    if (kind === 'dome') {
      // Arched shell: full in the middle, pulled in front and back.
      const arch = [[-0.36, -0.1], [-0.34, 0.42], [-0.08, 0.66], [0.26, 0.6], [0.56, 0.3], [0.72, -0.16], [0.72, -0.74], [0.46, -0.86], [0.3, -0.5], [0.08, -0.2]] as [number, number][];
      pen.prism('armour', arch, -0.86, 0.86, 0.2, { back: 0.2 });
      pen.at([0, 0, 0.86], [0, 0, 0], () => {
        pen.seam([[-0.1, 0.36], [0.2, 0.32], [0.42, 0.06]], 0.028);
        pen.ticks(0.34, -0.5, 4, 0.14, 0.055, 0.03);
      });
      // Darker rim plate low on the outside, the violet band of the concept.
      pen.at([0.73, -0.44, 0], [0, Math.PI / 2, 0], () => {
        pen.prism('armourDark', rect(1.36, 0.56, 0.14), -0.05, 0.07, 0.04);
        pen.at([0, 0, 0.07], [0, 0, 0], () => {
          pen.ticks(-0.46, -0.12, 5, 0.22, 0.07, 0.04);
          pen.bolt(0.5, 0.14);
          pen.bolt(0.5, -0.14);
        });
      });
      pen.at([0.4, 0.46, 0], [0, Math.PI / 2, 0], () => pen.at([0, 0, 0], [-0.86, 0, 0], () => {
        pen.prism('armour', rect(0.86, 0.34, 0.08), -0.06, 0.07, 0.03);
        pen.decal('frame', rect(0.5, 0.09, 0.02), 0.078);
      }));
    } else if (kind === 'slab') {
      pen.at([0.12, -0.08, 0], [0, 0, 0.16], () => {
        pen.sidePrism('armour', [[-0.62, 0.5], [0.62, 0.5], [0.78, 0.2], [0.6, -0.78], [-0.6, -0.78], [-0.78, 0.2]], 0, 0.42, 0.12, { scale: [0.84, 0.86] });
        pen.hull('armour', [{ y: 0.3, w: 0.7, d: 1.16, x: -0.02 }, { y: 0.6, w: 0.5, d: 0.96, x: -0.06 }], 0.08);
        pen.at([0.42, 0, 0], [0, Math.PI / 2, 0], () => {
          pen.seam([[-0.42, 0.1], [0.05, 0.1], [0.2, -0.08], [0.42, -0.08]], 0.03);
          pen.ticks(-0.3, -0.46, 5, 0.2, 0.07);
          pen.bolt(0.34, 0.22);
        });
      });
    } else {
      // Swept blade rising up and back, a duelist's collar.
      pen.at([0.08, 0, 0], [0, 0, -0.22], () => {
        pen.sidePrism('armour', [[0.62, -0.3], [0.7, 0.1], [0.1, 0.5], [-0.9, 1.0], [-0.62, 0.35], [-0.6, -0.4], [0, -0.62]], -0.06, 0.24, 0.07, { scale: [0.9, 0.9] });
        pen.at([0.24, 0, 0], [0, Math.PI / 2, 0], () => {
          pen.seam([[-0.4, -0.06], [0.1, 0.12], [0.5, 0.42]], 0.028);
          pen.ticks(-0.2, -0.34, 4, 0.16, 0.07);
        });
      });
    }
  });
  b.socket(`shoulder${side}`, name, mirrorPos([0.1, 0.66, 0], side));
  return name;
}

interface ArmBuild {
  upperLen: number;
  aims: boolean;
  /** Draws onto the forearm; returns the muzzle in forearm space. */
  draw: (b: Builder, fore: string, side: Side, mirror: boolean, slim: number) => { muzzle: V3; spin?: string };
}

/** Armoured forearm sleeve used by every hand-carrying arm. */
function gauntlet(b: Builder, fore: string, side: Side, mirror: boolean, k: number): void {
  const { pen } = b;
  pen.on(fore, mirror, () => {
    pen.joint([0, 0, 0], 0.3 * k, 0.62 * k);
    pen.hull('frame', [{ y: -1.2, w: 0.42 * k, d: 0.42 * k }, { y: 0, w: 0.36 * k, d: 0.4 * k }], 0.04);
    pen.hose('frame', [[0.12, 0.3, -0.3 * k], [0.16, -0.2, -0.5 * k], [0.1, -0.7, -0.4 * k]], 0.055, 8, 6);
  });
  const plate = b.plate(`forePlate${side}`, fore);
  pen.on(plate, mirror, () => {
    const hi: Slice = { y: -0.2, w: 0.62 * k, d: 0.66 * k, c: 0.14 * k };
    const mid: Slice = { y: -0.52, w: 0.86 * k, d: 0.9 * k, c: 0.2 * k };
    const lo: Slice = { y: -1.02, w: 0.94 * k, d: 0.96 * k, c: 0.22 * k };
    pen.hull('armour', [lo, mid, hi], 0.07);
    pen.hull('armourDark', [{ y: -1.2, w: 0.84 * k, d: 0.86 * k, c: 0.2 * k }, { y: -1.02, w: 1.0 * k, d: 1.02 * k, c: 0.24 * k }], 0.04);
    pen.face(lo, mid, 'front', (w, h) => {
      pen.seam([[-w * 0.4, h * 0.2], [-w * 0.1, h * 0.2], [w * 0.05, 0], [w * 0.4, 0]], 0.03);
      pen.ticks(-w * 0.36, -h * 0.4, 4, 0.14, 0.07);
    });
    pen.face(lo, mid, 'left', (w, h) => {
      pen.prism('armour', rect(w * 0.76, h * 0.76, 0.1), -0.03, 0.08, 0.035);
      pen.decal('frame', rect(w * 0.42, 0.08, 0.02, 0, 0.06), 0.088);
      pen.decal('frame', rect(w * 0.42, 0.08, 0.02, 0, -0.08), 0.088);
    });
  });
}

const ARMS: Record<Exclude<ArmKind, 'none'>, ArmBuild> = {
  fist: {
    upperLen: 1.12, aims: false,
    draw(b, fore, side, mirror, slim) {
      gauntlet(b, fore, side, mirror, 1.06 * slim);
      b.pen.on(fore, mirror, () => b.pen.at([0, -1.24, 0], [0, 0, 0], () => hand(b.pen, slim < 1 ? 0.7 : 1.25, slim < 1 ? 0.92 : 1.28)));
      return { muzzle: [0, -1.8, 0] };
    },
  },
  minigun: {
    upperLen: 1.0, aims: true,
    draw(b, fore, side, mirror) {
      const { pen } = b;
      const spin = b.node(`spin${side}`, fore, [0, 0, 0]);
      pen.on(fore, mirror, () => {
        pen.joint([0, 0, 0], 0.32, 0.7);
        pen.hull('frame', [{ y: -0.5, w: 0.6, d: 0.6 }, { y: 0.05, w: 0.42, d: 0.42 }], 0.05);
        // Motor housing, stepped like a turned casting.
        pen.lathe('armourDark', [[0.3, -0.22], [0.52, -0.34], [0.62, -0.42], [0.62, -0.52]].reverse() as [number, number][], 18);
        pen.lathe('frame', [[0.56, -0.62], [0.56, -0.5]], 18);
        pen.lathe('armour', [[0.62, -1.18], [0.68, -1.12], [0.68, -0.68], [0.62, -0.6]], 18);
        pen.lathe('frame', [[0.44, -1.2], [0.6, -1.19], [0.6, -1.1]], 18);
        for (let i = 0; i < 6; i++) {
          const t = (i / 6) * Math.PI * 2 + 0.2;
          pen.at([Math.sin(t) * 0.68, -0.9, Math.cos(t) * 0.68], [0, t, 0], () => {
            pen.decal('frame', rect(0.2, 0.3, 0.04), 0.008);
            pen.box('armourDark', 0.12, 0.22, 0.03, [0, 0, 0.012], [0, 0, 0], 0.01);
          });
        }
        // Carry rail joining the housing to the muzzle clamp.
        pen.sidePrism('armourDark', [[0.6, -0.5], [0.84, -0.62], [0.84, -1.5], [0.74, -1.62], [0.58, -1.62], [0.58, -1.5], [0.7, -1.42], [0.7, -1.24], [0.58, -1.2]], -0.1, 0.1, 0.03);
        pen.hose('frame', [[0.1, 0.3, -0.24], [0.16, -0.1, -0.56], [0.1, -0.5, -0.56]], 0.07, 8, 6);
      });
      const shroud = b.plate(`gunShroud${side}`, fore);
      pen.on(shroud, mirror, () => {
        pen.sidePrism('armour', [[0.5, -0.3], [0.78, -0.42], [0.98, -0.7], [0.98, -1.18], [0.86, -1.34], [0.62, -1.3], [0.62, -0.5]], -0.34, 0.34, 0.09);
        pen.at([0, -0.94, 0.98], [0, 0, 0], () => {
          pen.seam([[-0.2, 0.12], [0.2, 0.12]], 0.03);
          pen.seam([[-0.2, 0.02], [0.2, 0.02]], 0.03);
          pen.ticks(-0.12, -0.18, 4, 0.12, 0.07);
        });
      });
      // Ammo drum on the outside with its belt; the cap is a rip point.
      const drum = b.plate(`ammoDrum${side}`, fore, mirrorPos([0.86, -0.72, -0.2], side));
      pen.on(drum, mirror, () => {
        pen.acrossX([0, 0, 0], () => {
          pen.lathe('armourDark', [[0.4, -0.2], [0.46, -0.14], [0.46, 0.24], [0.38, 0.32]], 14);
          pen.lathe('armour', [[0.47, 0], [0.5, 0.03], [0.5, 0.11], [0.47, 0.14]], 14);
          pen.lathe('signal', [[0.26, 0.3], [0.26, 0.37], [0.22, 0.4], [0.15, 0.4], [0.13, 0.33]], 12);
          pen.lathe('frame', [[0.13, 0.31], [0, 0.34]], 10);
        });
        for (let i = 0; i < 6; i++) {
          const t = i / 5;
          pen.box('frame', 0.2, 0.09, 0.09, [-0.02 - t * 0.28, 0.36 + Math.sin(t * Math.PI) * 0.12, 0.26 + t * 0.16], [0.4, 0, t * 0.8], 0.015);
        }
      });
      b.weak(`ammoDrum${side}`, drum, mirrorPos([0.3, 0, 0], side), 0.5, 'rip');
      // Six separate barrels through two clamps.
      pen.on(spin, false, () => {
        pen.cyl('frame', 0.16, -2.2, -1.1, 10, 0.02);
        for (let i = 0; i < 6; i++) {
          const t = (i / 6) * Math.PI * 2;
          pen.at([Math.sin(t) * 0.4, 0, Math.cos(t) * 0.4], [0, 0, 0], () => {
            pen.lathe('armour', [[0.145, -2.62], [0.17, -2.58], [0.17, -2.3], [0.135, -2.26], [0.135, -1.15]], 10, false, 'start');
            pen.lathe('frame', [[0.1, -2.44], [0.1, -2.625], [0.145, -2.625]].reverse() as [number, number][], 10, true);
          });
        }
        pen.lathe('armourDark', [[0.2, -2.34], [0.58, -2.34], [0.65, -2.27], [0.65, -2.06], [0.58, -1.99], [0.2, -1.99]], 18);
        pen.lathe('armourDark', [[0.2, -1.62], [0.54, -1.62], [0.58, -1.57], [0.58, -1.47], [0.54, -1.42], [0.2, -1.42]], 18);
      });
      return { muzzle: [0, -2.68, 0], spin };
    },
  },
  railgun: {
    upperLen: 1.15, aims: true,
    draw(b, fore, _side, mirror) {
      const { pen } = b;
      pen.on(fore, mirror, () => {
        pen.joint([0, 0, 0], 0.28, 0.6);
        pen.hull('armour', [{ y: -1.15, w: 0.62, d: 0.8, z: 0.05 }, { y: -0.3, w: 0.7, d: 0.92, z: 0.05 }, { y: -0.05, w: 0.44, d: 0.5 }], 0.07);
        pen.at([0.355, -0.72, 0.05], [0, Math.PI / 2, 0], () => pen.vent(0.5, 0.42, 3));
        pen.hull('frame', [{ y: -1.5, w: 0.4, d: 0.56 }, { y: -1.1, w: 0.46, d: 0.64 }], 0.04);
        // Two rails with the slug channel between them.
        for (const z of [0.2, -0.2]) {
          pen.hull('armourDark', [{ y: -4.1, w: 0.2, d: 0.16, z }, { y: -1.4, w: 0.3, d: 0.24, z }], 0.04);
          pen.hull('armour', [{ y: -4.25, w: 0.26, d: 0.22, z }, { y: -3.8, w: 0.28, d: 0.24, z }], 0.04);
        }
        for (const y of [-1.9, -2.4, -2.9, -3.4]) pen.box('frame', 0.36, 0.12, 0.74, [0, y, 0], [0, 0, 0], 0.03);
        pen.box('glow', 0.06, 2.5, 0.12, [0, -2.7, 0], [0, 0, 0], 0.01);
        // Scope and power cell.
        pen.cyl('frame', 0.11, -1.3, -0.5, 10);
        pen.at([0, 0, 0.62], [0, 0, 0], () => pen.cyl('armourDark', 0.12, -1.2, -0.4, 10));
        pen.at([0, 0, -0.52], [0, 0, 0], () => pen.cyl('armourDark', 0.17, -1.1, -0.3, 10));
      });
      return { muzzle: [0, -4.3, 0] };
    },
  },
  flamer: {
    upperLen: 1.05, aims: true,
    draw(b, fore, side, mirror) {
      const { pen } = b;
      gauntlet(b, fore, side, mirror, 0.95);
      pen.on(fore, mirror, () => {
        for (const x of [0.2, -0.2]) pen.at([x, 0, 0], [0, 0, 0], () => {
          pen.lathe('frame', [[0.12, -1.9], [0.15, -1.85], [0.15, -1.2], [0.12, -1.15]], 10);
          pen.lathe('armourDark', [[0.24, -2.32], [0.24, -2.2], [0.17, -1.86], [0.17, -1.78]], 12, false, 'start');
          pen.lathe('frame', [[0.1, -2.0], [0.21, -2.325]].reverse() as [number, number][], 12, true);
          pen.at([0, -2.12, 0], [0, 0, 0], () => pen.cyl('glow', 0.07, -0.05, 0.05, 8, 0.01));
        });
        pen.hose('armourDark', [[0.34, -0.2, -0.5], [0.42, -0.9, -0.66], [0.3, -1.6, -0.3], [0.2, -1.8, -0.1]], 0.09, 10, 7);
        pen.at([0, 0, -0.62], [0, 0, 0], () => pen.cyl('armour', 0.2, -1.1, -0.3, 12, 0.07));
      });
      return { muzzle: [0, -2.4, 0] };
    },
  },
  blade: {
    upperLen: 1.15, aims: true,
    draw(b, fore, side, mirror, slim) {
      const { pen } = b;
      gauntlet(b, fore, side, mirror, 0.9 * slim);
      pen.on(fore, mirror, () => {
        pen.at([0, -1.24, 0], [0, 0, 0], () => hand(pen, 1.3, 0.8));
        // Blade grows from a housing on top of the forearm.
        pen.at([0, 0, 0.46], [0, 0, 0], () => {
          pen.hull('armourDark', [{ y: -1.5, w: 0.26, d: 0.5 }, { y: -0.5, w: 0.34, d: 0.4 }], 0.05);
          pen.sidePrism('armour', [[-0.3, -1.4], [0.34, -1.3], [0.52, -2.2], [0.44, -3.9], [-0.12, -4.9], [-0.22, -3.6]], -0.06, 0.06, 0.05);
          pen.sidePrism('glow', [[0.36, -1.4], [0.56, -2.2], [0.48, -3.95], [-0.12, -5.0], [0.4, -3.9], [0.46, -2.2]], -0.02, 0.02, 0.005);
        });
      });
      return { muzzle: [0, -4.9, 0.4] };
    },
  },
  shield: {
    upperLen: 1.05, aims: false,
    draw(b, fore, side, mirror) {
      const { pen } = b;
      gauntlet(b, fore, side, mirror, 1.0);
      pen.on(fore, mirror, () => {
        pen.at([0, -1.24, 0], [0, 0, 0], () => hand(pen, 1.25, 1.0));
        pen.box('frame', 0.34, 0.8, 0.5, [0.52, -0.6, 0.05], [0, 0, 0], 0.05);
      });
      const shield = b.plate(`shield${side}`, fore, mirrorPos([0.68, -0.12, 0.2], side));
      pen.on(shield, mirror, () => pen.at([0, 0, 0], [0, 0.22, 0], () => {
        const outline: [number, number][] = [[-0.5, 1.95], [0.62, 1.95], [0.95, 1.45], [0.95, -1.4], [0.55, -2.0], [-0.55, -2.0], [-0.85, -1.4], [-0.85, 1.45]];
        pen.sidePrism('armour', outline, 0, 0.26, 0.1);
        pen.at([0.26, 0, 0], [0, Math.PI / 2, 0], () => {
          pen.frame('armourDark', rect(1.5, 3.1, 0.34, -0.05, -0.02), rect(1.24, 2.84, 0.28, -0.05, -0.02), -0.02, 0.07, 0.025);
          pen.decal('frame', rect(0.8, 0.22, 0.05, -0.05, 1.1), 0.014);
          pen.seam([[-0.66, 0.1], [-0.2, 0.1], [0, -0.12], [0.56, -0.12]], 0.035);
          pen.ticks(-0.5, -0.9, 7, 0.34, 0.1, 0.07);
        });
      }));
      return { muzzle: [0, -1.9, 0] };
    },
  },
  shotgun: {
    upperLen: 1.05, aims: true,
    draw(b, fore, _side, mirror) {
      const { pen } = b;
      pen.on(fore, mirror, () => {
        pen.joint([0, 0, 0], 0.32, 0.7);
        const hi: Slice = { y: -0.3, w: 0.84, d: 0.9 };
        const lo: Slice = { y: -1.2, w: 0.92, d: 1.0 };
        pen.hull('armour', [lo, hi, { y: -0.05, w: 0.5, d: 0.5 }], 0.08);
        pen.face(lo, hi, 'left', (w, h) => pen.vent(w * 0.7, h * 0.6, 3));
        pen.face(lo, hi, 'front', (w) => pen.seam([[-w * 0.3, 0.1], [0, 0.1], [w * 0.3, -0.1]], 0.03));
        for (const [x, z] of [[0.2, 0.2], [-0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]]) pen.at([x, 0, z], [0, 0, 0], () => {
          pen.lathe('armourDark', [[0.19, -2.1], [0.21, -2.06], [0.21, -1.86], [0.17, -1.82], [0.17, -1.15]], 12, false, 'start');
          pen.lathe('frame', [[0.13, -1.9], [0.13, -2.105], [0.19, -2.105]].reverse() as [number, number][], 12, true);
        });
        pen.box('frame', 0.86, 0.16, 0.86, [0, -1.55, 0], [0, 0, 0], 0.08);
      });
      return { muzzle: [0, -2.15, 0] };
    },
  },
  bombs: {
    upperLen: 0.9, aims: true,
    draw(b, fore, _side, mirror) {
      const { pen } = b;
      pen.on(fore, mirror, () => {
        pen.joint([0, 0, 0], 0.28, 0.6);
        pen.lathe('armour', [[0.44, -1.2], [0.56, -1.1], [0.6, -0.6], [0.46, -0.25], [0.24, -0.1]], 14);
        pen.lathe('armourDark', [[0.5, -1.5], [0.56, -1.46], [0.56, -1.24], [0.46, -1.18]], 14, false, 'start');
        pen.lathe('frame', [[0.3, -1.2], [0.5, -1.505]].reverse() as [number, number][], 14, true);
        pen.at([0, -1.44, 0], [0, 0, 0], () => pen.lathe('glow', [[0, -0.22], [0.2, -0.12], [0.28, 0.06]], 12));
      });
      return { muzzle: [0, -1.7, 0] };
    },
  },
};

export function buildArm(b: Builder, side: Side, arm: ArmRecipe, mounts: Mounts): void {
  const shoulderPlate = pauldron(b, arm.pauldron, side, mounts.pauldron);
  // Free hardpoint for boss arms, present on every titan.
  b.socket(`arm${side}`, 'chest', mirrorPos([mounts.shoulder[0] * 0.72, mounts.shoulder[1] + 0.72, mounts.shoulder[2] - 0.3], side), [0, 0, 0]);
  if (arm.kind === 'none') return;
  const { pen } = b;
  const mirror = side === 'R';
  const build = ARMS[arm.kind];
  const L = build.upperLen;
  const slim = b.recipe.torso.kind === 'lean' ? 0.74 : 1;

  const upper = b.node(`upperArm${side}`, 'chest', mirrorPos(mounts.shoulder, side));
  const fore = b.node(`foreArm${side}`, upper, [0, -L, 0]);
  pen.on(upper, mirror, () => {
    pen.joint([0.05, 0, 0], 0.38 * slim, 0.56 * slim);
    pen.hull('frame', [{ y: -L, w: 0.34 * slim, d: 0.38 * slim }, { y: 0, w: 0.46 * slim, d: 0.5 * slim }], 0.05);
    const lo: Slice = { y: -L * 0.82, w: 0.5 * slim, d: 0.54 * slim, x: 0.05 };
    const hi: Slice = { y: -L * 0.36, w: 0.66 * slim, d: 0.72 * slim, x: 0.06 };
    pen.hull('armourDark', [lo, hi], 0.06);
    pen.face(lo, hi, 'front', () => pen.ticks(-0.12, -0.12, 4, 0.18, 0.07, 0.03));
    pen.hose('frame', [[0.0, -0.1, -0.34 * slim], [0.05, -L * 0.6, -0.48 * slim], [0, -L, -0.3 * slim]], 0.055, 8, 6);
  });
  const { muzzle, spin } = build.draw(b, fore, side, mirror, slim);
  b.socket(`muzzle${side}`, fore, mirrorPos(muzzle, side));
  b.arms.push({ side, kind: arm.kind, upper, fore, pauldron: shoulderPlate, aims: build.aims, spin: spin ?? null });
}
