import type { Builder, Mounts } from './blueprint';
import { mirrorPos } from './blueprint';
import type { Pen } from './pen';
import { insetPoly, mirrorPoly, rect, type Slice } from './pen';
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
    } else if (kind === 'disc') {
      // Round joint cover, the sniper's thin shoulder.
      pen.acrossX([0.16, 0, 0], () => {
        pen.lathe('armour', [[0.5, -0.18], [0.56, -0.08], [0.56, 0.18], [0.44, 0.32], [0.22, 0.34]], 14);
        pen.lathe('armourDark', [[0.22, 0.32], [0.18, 0.42], [0, 0.44]], 10);
      });
      pen.hull('armour', [{ y: 0.3, w: 0.44, d: 0.7, x: 0 }, { y: 0.7, w: 0.3, d: 0.4, x: -0.06 }], 0.06);
    } else if (kind === 'bombs') {
      // A cradle of three round bombs: the bomber's shoulders.
      pen.hull('armourDark', [{ y: -0.2, w: 0.9, d: 1.3 }, { y: 0.16, w: 1.2, d: 1.7 }], 0.08);
      for (const [x, y, z] of [[0.1, 0.56, 0.46], [0.1, 0.56, -0.46], [0.24, 1.3, 0]]) pen.at([x, y, z], [0, 0, -0.3], () => {
        pen.ball('armour', 0.48, 12);
        pen.lathe('frame', [[0.47, -0.09], [0.52, -0.05], [0.52, 0.05], [0.47, 0.09]], 12);
        pen.cyl('frame', 0.13, 0.42, 0.62, 8, 0.02);
        pen.at([0, 0.7, 0], [0, 0, 0], () => pen.ball('glow', 0.09, 6));
      });
    } else {
      // Swept blade rising up and back, a duelist's collar.
      pen.at([0.08, 0, 0], [0, 0, -0.22], () => {
        pen.sidePrism('armour', [[0.62, -0.3], [0.7, 0.1], [0.1, 0.55], [-1.35, 1.45], [-0.75, 0.4], [-0.6, -0.4], [0, -0.62]], -0.06, 0.24, 0.07, { scale: [0.9, 0.9] });
        pen.sidePrism('armourDark', [[0.3, 0.3], [-0.5, 1.25], [-0.35, 0.3]], -0.02, 0.12, 0.03);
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
  claw: {
    upperLen: 1.15, aims: false,
    draw(b, fore, side, mirror, slim) {
      gauntlet(b, fore, side, mirror, 0.98 * slim);
      b.pen.on(fore, mirror, () => b.pen.at([0, -1.3, 0], [0, 0, 0], () => {
        const { pen } = b;
        pen.hull('armourDark', [{ y: -0.34, w: 0.8, d: 0.66 }, { y: 0.1, w: 0.6, d: 0.56 }], 0.07);
        // Three thick talons, splayed wide.
        for (const [x, z, rx, rz] of [[-0.3, 0.14, -0.35, -0.38], [0.3, 0.14, -0.35, 0.38], [0, -0.26, 0.55, 0]]) {
          digit(pen, 'armour', [x, -0.32, z], [rx, 0, rz], [0.46, 0.4, 0.26], [0, 0.45, 0.55], 0.27);
        }
      }));
      return { muzzle: [0, -2.0, 0] };
    },
  },
  talon: {
    upperLen: 1.2, aims: false,
    draw(b, fore, side, mirror, slim) {
      gauntlet(b, fore, side, mirror, 0.92 * slim);
      b.pen.on(fore, mirror, () => b.pen.at([0, -1.26, 0], [0, 0, 0], () => {
        const { pen } = b;
        pen.hull('frame', [{ y: -0.36, w: 0.6, d: 0.34 }, { y: 0.08, w: 0.4, d: 0.34 }], 0.04);
        for (let i = 0; i < 3; i++) digit(pen, 'armourDark', [-0.24 + i * 0.24, -0.36, 0.06], [-0.25, 0, (i - 1) * 0.3], [0.44, 0.38, 0.34], [0.1, 0.55, 0.65], 0.17);
        digit(pen, 'armourDark', [-0.34, -0.14, -0.04], [0.2, 0.5, -0.9], [0.36, 0.34], [0.2, 0.5], 0.18);
      }));
      return { muzzle: [0, -2.0, 0] };
    },
  },
  bracer: {
    upperLen: 1.2, aims: false,
    draw(b, fore, side, mirror, slim) {
      const { pen } = b;
      gauntlet(b, fore, side, mirror, 0.86 * slim);
      pen.on(fore, mirror, () => pen.at([0, -1.28, 0], [0, 0, 0], () => hand(pen, 0.6, 0.84)));
      // Long slab guard standing off the outside of the forearm.
      const guard = b.plate(`bracer${side}`, fore, mirrorPos([0.56, -0.55, 0], side));
      pen.on(guard, mirror, () => {
        pen.sidePrism('armour', [[-0.4, 1.15], [0.3, 1.25], [0.5, 0.8], [0.46, -1.15], [0.12, -1.45], [-0.46, -1.0]], -0.08, 0.2, 0.08);
        pen.at([0.2, 0, 0], [0, Math.PI / 2, 0], () => {
          pen.seam([[-0.2, 0.7], [0.12, 0.7], [0.12, -0.6]], 0.03);
          pen.ticks(-0.22, -0.9, 4, 0.22, 0.09);
        });
        pen.box('frame', 0.3, 0.5, 0.32, [-0.2, 0.2, 0], [0, 0, 0], 0.04);
      });
      return { muzzle: [0, -1.9, 0] };
    },
  },
  railgun: {
    upperLen: 1.15, aims: true,
    draw(b, fore, _side, mirror) {
      const { pen } = b;
      pen.on(fore, mirror, () => {
        pen.joint([0, 0, 0], 0.3, 0.66);
        // Receiver: a long stepped block with a power cell behind it.
        pen.hull('armour', [{ y: -1.6, w: 0.66, d: 0.92 }, { y: -0.5, w: 0.8, d: 1.08 }, { y: -0.05, w: 0.5, d: 0.6 }], 0.08);
        pen.hull('armourDark', [{ y: -2.15, w: 0.54, d: 0.8 }, { y: -1.58, w: 0.62, d: 0.9 }], 0.05);
        pen.at([0.4, -0.95, 0], [0, Math.PI / 2, 0], () => pen.vent(0.62, 0.55, 3));
        pen.at([0, -0.9, -0.62], [0, 0, 0], () => pen.cyl('armourDark', 0.26, -0.75, 0.55, 12, 0.07));
        pen.at([0, -1.0, 0.66], [0, 0, 0], () => {
          pen.cyl('frame', 0.15, -0.6, 0.6, 10);
          pen.at([0, -0.6, 0], [0, 0, 0], () => pen.cyl('glow', 0.09, -0.04, 0.02, 8, 0.01));
        });
        // Two thick rails the length of the machine's own leg.
        for (const z of [0.25, -0.25]) pen.at([0, 0, z], [0, 0, 0], () => {
          pen.cyl('armourDark', 0.17, -5.5, -2.0, 10, 0.03);
          pen.cyl('armour', 0.23, -5.62, -5.1, 10, 0.05);
          pen.cyl('armour', 0.21, -3.0, -2.55, 10, 0.04);
          pen.lathe('frame', [[0.1, -5.56], [0.1, -5.625], [0.17, -5.625]].reverse() as [number, number][], 10, true);
        });
        for (const y of [-2.75, -4.1]) pen.box('frame', 0.3, 0.16, 0.72, [0, y, 0], [0, 0, 0], 0.04);
        pen.box('glow', 0.07, 2.9, 0.12, [0, -3.6, 0], [0, 0, 0], 0.01);
        pen.hose('frame', [[0.2, -0.1, -0.5], [0.45, -0.9, -0.95], [0.25, -1.9, -0.55], [0.15, -2.2, -0.3]], 0.09, 10, 6);
      });
      return { muzzle: [0, -5.66, 0] };
    },
  },
  flamer: {
    upperLen: 1.05, aims: true,
    draw(b, fore, side, mirror) {
      const { pen } = b;
      pen.on(fore, mirror, () => {
        pen.joint([0, 0, 0], 0.32, 0.72);
        pen.hull('frame', [{ y: -0.5, w: 0.44, d: 0.44 }, { y: 0, w: 0.4, d: 0.4 }], 0.04);
        // Pump housing.
        pen.hull('armour', [{ y: -1.55, w: 0.86, d: 0.9 }, { y: -0.62, w: 0.98, d: 1.06 }, { y: -0.34, w: 0.6, d: 0.66 }], 0.1);
        pen.hull('armourDark', [{ y: -1.72, w: 0.72, d: 0.76 }, { y: -1.52, w: 0.96, d: 0.98 }], 0.05);
        pen.at([0.5, -1.05, 0], [0, Math.PI / 2, 0], () => {
          pen.frame('armourDark', rect(0.66, 0.6, 0.16), rect(0.46, 0.4, 0.1), -0.02, 0.09, 0.025);
          for (const x of [-0.25, 0.25]) for (const y of [-0.22, 0.22]) pen.bolt(x, y);
        });
        // Long ringed nozzle.
        pen.lathe('armourDark', [[0.22, -2.45], [0.22, -1.7]], 12);
        for (const y of [-1.95, -2.22]) pen.lathe('frame', [[0.22, y - 0.09], [0.32, y - 0.06], [0.32, y + 0.06], [0.22, y + 0.09]], 12);
        pen.lathe('armour', [[0.34, -2.75], [0.34, -2.58], [0.24, -2.45], [0.2, -2.42]], 12, false, 'start');
        pen.lathe('frame', [[0.18, -2.5], [0.28, -2.755]].reverse() as [number, number][], 12, true);
        // Pilot light under the mouth.
        pen.at([0, -2.6, 0.45], [0, 0, 0], () => {
          pen.cyl('frame', 0.07, -0.1, 0.1, 6, 0.01);
          pen.at([0, -0.18, 0], [0, 0, 0], () => pen.ball('glow', 0.08, 6));
        });
        // Fat fuel hoses looping under the arm.
        pen.hose('frame', [[0.3, -0.45, -0.55], [0.55, -1.2, -0.95], [0.4, -2.15, -0.7], [0.1, -2.1, -0.3]], 0.13, 12, 7);
        pen.hose('frame', [[-0.1, -0.2, -0.45], [-0.2, -0.9, -1.15], [-0.15, -1.75, -0.95], [-0.05, -1.75, -0.45]], 0.1, 10, 6);
      });
      const flame = b.effect(`flame${side}`, fore, mirrorPos([0, -2.75, 0], side));
      pen.on(flame, false, () => {
        pen.lathe('glow', [[0, -4.6], [0.42, -3.7], [0.9, -2.7], [0.6, -2.0], [0.66, -1.4], [0.28, -0.6], [0.08, 0]], 7);
        for (const [x, z, y, r] of [[0.55, 0.2, -2.2, 0.3], [-0.5, -0.35, -3.0, 0.36], [-0.3, 0.55, -1.7, 0.26], [0.3, -0.5, -3.7, 0.24]]) {
          pen.at([x, y, z], [z * 0.5, 0, -x * 0.5], () => pen.lathe('glow', [[0, -r * 3.2], [r, -r * 0.6], [r * 0.4, r * 0.7], [0, r]], 5));
        }
      });
      return { muzzle: [0, -2.8, 0] };
    },
  },
  blade: {
    upperLen: 1.2, aims: false,
    draw(b, fore, side, mirror, slim) {
      const { pen } = b;
      gauntlet(b, fore, side, mirror, 0.92 * slim);
      pen.on(fore, mirror, () => {
        pen.at([0, -1.24, 0], [0, 0, 0], () => hand(pen, 1.35, 0.86));
        // A greatsword gripped in the fist, longer than the titan's legs.
        pen.at([0, -1.55, 0], [0, 0, 0], () => {
          pen.at([0, 0.02, 0], [Math.PI / 2, 0, 0], () => pen.cyl('frame', 0.11, -0.62, 0.3, 8, 0.02));
          pen.box('armourDark', 0.3, 0.2, 1.3, [0, -0.1, 0.1], [0, 0, 0], 0.06);
          // Glow takes no outline from the ink pass, and cream on snow or sky vanishes, so
          // the blade carries its own: a band of solid ink, proud of both faces.
          const edge: [number, number][] = [[-0.4, -0.2], [0.62, -0.2], [0.78, -3.5], [0.55, -4.15], [-0.34, -4.65], [-0.24, -3.5]];
          pen.sidePrism('glow', edge, -0.07, 0.07, 0.05);
          pen.at([0, 0, 0], [0, Math.PI / 2, 0], () => {
            const core = edge.map(([z, y]) => [-z, y] as [number, number]); // counter-clockwise, so a negative inset grows it
            pen.frame('frame', insetPoly(core, -0.17), core, -0.09, 0.09, 0.02);
          });
          pen.sidePrism('armourDark', [[-0.2, -0.2], [0.34, -0.2], [0.14, -1.0], [-0.08, -1.1]], -0.1, 0.1, 0.02);
        });
      });
      return { muzzle: [0, -6.1, 0] };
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
      const shield = b.plate(`shield${side}`, fore, mirrorPos([0.72, -0.55, 0.15], side));
      pen.on(shield, mirror, () => {
        const outline: [number, number][] = [[-0.78, 2.55], [0.72, 2.55], [1.3, 1.85], [1.3, -1.9], [0.72, -2.75], [-0.72, -2.75], [-1.18, -1.9], [-1.18, 1.85]];
        pen.sidePrism('armour', outline, 0, 0.3, 0.12);
        pen.at([0.3, 0, 0], [0, Math.PI / 2, 0], () => {
          // Raised spine, vision slit and the four square ports of the concept.
          pen.frame('armourDark', rect(2.02, 4.3, 0.44, -0.06, -0.1), rect(1.72, 4.0, 0.36, -0.06, -0.1), -0.02, 0.07, 0.025);
          pen.prism('armourDark', rect(1.3, 0.56, 0.12, -0.06, 1.62), -0.02, 0.09, 0.03);
          pen.decal('frame', rect(1.0, 0.24, 0.05, -0.06, 1.62), 0.098);
          for (const x of [-0.6, -0.3]) for (const y of [0.55, 0.25]) pen.decal('frame', rect(0.18, 0.18, 0.02, x, y), 0.012);
          pen.seam([[-0.86, -0.5], [-0.2, -0.5], [0.1, -0.85], [0.8, -0.85]], 0.05);
          pen.ticks(-0.6, -1.85, 7, 0.44, 0.14, 0.1, 0.045);
        });
      });
      return { muzzle: [0, -2.8, 0] };
    },
  },
  shotgun: {
    upperLen: 1.05, aims: true,
    draw(b, fore, _side, mirror) {
      const { pen } = b;
      pen.on(fore, mirror, () => {
        pen.joint([0, 0, 0], 0.34, 0.76);
        const hi: Slice = { y: -0.3, w: 0.98, d: 1.06 };
        const lo: Slice = { y: -1.5, w: 1.04, d: 1.14 };
        pen.hull('armour', [lo, hi, { y: -0.05, w: 0.56, d: 0.56 }], 0.09);
        pen.face(lo, hi, 'left', (w, h) => pen.vent(w * 0.7, h * 0.56, 3));
        pen.face(lo, hi, 'front', (w) => pen.seam([[-w * 0.3, 0.1], [0, 0.1], [w * 0.3, -0.1]], 0.03));
        pen.box('armourDark', 0.4, 0.5, 0.26, [0, -0.7, 0.66], [0, 0, 0], 0.05);
        for (const [x, z] of [[0.29, 0.29], [-0.29, 0.29], [0.29, -0.29], [-0.29, -0.29]]) pen.at([x, 0, z], [0, 0, 0], () => {
          pen.lathe('armour', [[0.28, -3.05], [0.29, -3.0], [0.29, -2.72], [0.24, -2.68], [0.24, -1.45]], 12, false, 'start');
          pen.lathe('frame', [[0.18, -2.8], [0.18, -3.055], [0.28, -3.055]].reverse() as [number, number][], 12, true);
        });
        pen.box('armourDark', 1.02, 0.24, 1.02, [0, -2.2, 0], [0, 0, 0], 0.2);
      });
      return { muzzle: [0, -3.1, 0] };
    },
  },
  bombs: {
    upperLen: 0.95, aims: true,
    draw(b, fore, _side, mirror) {
      const { pen } = b;
      pen.on(fore, mirror, () => {
        pen.joint([0, 0, 0], 0.3, 0.66);
        pen.lathe('armour', [[0.5, -1.3], [0.68, -1.16], [0.72, -0.6], [0.52, -0.25], [0.24, -0.1]], 14);
        pen.lathe('armourDark', [[0.66, -1.82], [0.74, -1.76], [0.74, -1.4], [0.6, -1.28]], 14, false, 'start');
        pen.lathe('frame', [[0.4, -1.4], [0.66, -1.825]].reverse() as [number, number][], 14, true);
        // The next bomb, sitting in the mouth.
        pen.at([0, -1.7, 0], [0, 0, 0], () => {
          pen.ball('frame', 0.46, 12);
          pen.at([0, -0.46, 0], [0, 0, 0], () => pen.ball('glow', 0.14, 8));
        });
        for (let i = 0; i < 4; i++) pen.at([0, -1.0, 0], [0, (i / 4) * Math.PI * 2 + 0.78, 0], () => pen.box('armourDark', 0.2, 0.62, 0.14, [0, 0, 0.72], [0, 0, 0], 0.04));
      });
      return { muzzle: [0, -2.3, 0] };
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
  b.arms.push({ side, kind: arm.kind, upper, fore, pauldron: shoulderPlate, aims: build.aims, spin: spin ?? null, reach: -muzzle[1] });
}
