import type { HandPen, Rig, Sketch, V3 } from './rig';
import { rect } from '../titan/pen';

// Seven guns in decimetres: +Z out of the muzzle, +X to the gun's left, which is the side
// the player sees. The origin is just above the trigger.

export const GUN_IDS = ['shotgun', 'burst', 'handcannon', 'machinegun', 'grenade', 'bow', 'rpg'] as const;
export type GunId = (typeof GUN_IDS)[number];

/** Where a wrist goes, as directions the fingers point and the palm faces. */
export interface Grasp {
  at: V3;
  fingers: V3;
  palm: V3;
  curl: 'grip' | 'trigger' | 'cradle' | 'pinch' | 'open' | 'fist';
}

export interface GunMotion {
  /** Seconds since the last shot, large when idle. */
  sinceShot: number;
  shots: number;
  /** 0..1, or -1 when not reloading. */
  reload: number;
  /** Bow draw, 0..1. */
  charge: number;
}

export interface GunDef {
  /** Resting place in view space: position, and pitch, yaw, roll. */
  hold: { at: V3; turn: V3 };
  muzzle: V3;
  /** What upgrades grow on: from the grip to the end the shots leave by, and half its thickness. A bow has no barrel, so it is its upper limb. */
  barrel: { from: V3; to: V3; thick: number };
  /** Size of the flash star, 0 for none. */
  flash: number;
  /** Shove back, muzzle climb and twist per shot. */
  kick: { back: number; climb: number; roll: number };
  right: Grasp;
  left: Grasp;
  /** Left elbow in view space, when the usual place below the screen does not suit. */
  elbow?: V3;
  sketch(s: Sketch): void;
  /** Poses the moving parts. Returns the support hand while it is busy, or null to keep holding. */
  move?(rig: Rig, m: GunMotion): Grasp | null;
}

const Q = Math.PI / 2;
/** Along the barrel: local +y becomes +z. */
const along = (p: HandPen, x: number, y: number, draw: () => void) => p.at([x, y, 0], [Q, 0, 0], draw);
/** On the gun's left side, facing the player: local x runs forward. */
const onLeft = (p: HandPen, x: number, y: number, z: number, draw: () => void) => p.at([x, y, z], [0, Q, 0], draw);
const tube = (p: HandPen, role: 'armour' | 'armourDark' | 'frame', x: number, y: number, z0: number, z1: number, r: number, seg = 14, bevel = 0.04) =>
  along(p, x, y, () => p.cyl(role, r, z0, z1, seg, bevel));
/** Black mouth of a barrel. */
const bore = (p: HandPen, x: number, y: number, z: number, r: number) =>
  p.at([x, y, z], [0, 0, 0], () => p.decal('frame', Array.from({ length: 12 }, (_, i) => [Math.cos((i / 6) * Math.PI) * r, Math.sin((i / 6) * Math.PI) * r]), 0.015));

/** Pistol grip, trigger and guard shared by most guns. */
function handle(p: HandPen, z = 0, y = -0.25, long = 1.5): void {
  p.sidePrism('armourDark', [[z + 0.12, y], [z - 0.02, y - long * 0.55], [z - 0.12, y - long], [z - 0.72, y - long], [z - 0.62, y - long * 0.4], [z - 0.5, y]], -0.23, 0.23, 0.09);
  p.sidePrism('frame', [[z + 0.42, y + 0.02], [z + 0.34, y - 0.42], [z + 0.26, y - 0.44], [z + 0.3, y + 0.02]], -0.05, 0.05, 0.02);
  p.hose('armourDark', [[0, y, z + 0.95], [0, y - 0.42, z + 0.92], [0, y - 0.6, z + 0.6], [0, y - 0.55, z + 0.05]], 0.07, 9, 6);
}
/** The support hand comes up the near side and folds over the top, knuckles to the player. */
const OVER: { fingers: V3; palm: V3 } = { fingers: [-0.12, 0.9, 0.42], palm: [-1, -0.1, 0.05] };
const TRIGGER_HAND: Grasp = { at: [-0.5, -1.12, -1.32], fingers: [0.05, 0.3, 1], palm: [1, 0, 0], curl: 'trigger' };

/** Smooth keyframes: [time, value] pairs in order. */
export function track(t: number, keys: readonly (readonly [number, number])[]): number {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [b, vb] = keys[i];
    if (t < b) {
      const [a, va] = keys[i - 1], u = (t - a) / (b - a);
      return va + (vb - va) * u * u * (3 - 2 * u);
    }
  }
  return keys[keys.length - 1][1];
}
const grasp = (): Grasp => ({ at: [0, 0, 0], fingers: [0, 0, 1], palm: [0, 1, 0], curl: 'cradle' });
const busy = grasp();
function reach(x: number, y: number, z: number, fingers: V3, palm: V3, curl: Grasp['curl']): Grasp {
  busy.at[0] = x; busy.at[1] = y; busy.at[2] = z;
  busy.fingers = fingers; busy.palm = palm; busy.curl = curl;
  return busy;
}

const AWAY = -4.6; // below the screen, where fresh ammunition comes from

export const GUNS: Record<GunId, GunDef> = {
  shotgun: {
    hold: { at: [2.15, -1.5, -5.6], turn: [0.03, 0.17, 0.06] }, muzzle: [0, 0.5, 6.2], barrel: { from: [0, 0.5, 0.6], to: [0, 0.5, 6.0], thick: 0.64 }, flash: 1.25,
    kick: { back: 1.1, climb: 0.2, roll: 0.05 }, right: TRIGGER_HAND,
    left: { at: [0.82, -1.35, 3.0], ...OVER, curl: 'cradle' },
    sketch(s) {
      s.bone('body', null);
      s.bone('pump', 'body');
      s.bone('shell', 'body', [0, -0.5, 0.9]);
      s.on('body', (p) => {
        handle(p);
        p.sidePrism('armour', [[-1.5, 0.62], [-0.9, 1.0], [1.7, 1.0], [2.25, 0.72], [2.25, -0.2], [1.3, -0.36], [-0.8, -0.36], [-1.5, 0.05]], -0.44, 0.44, 0.13);
        p.sidePrism('armour', [[-1.35, 0.7], [-1.35, -0.1], [-2.3, -0.62], [-3.4, -0.95], [-3.4, 0.3], [-2.4, 0.5]], -0.34, 0.34, 0.14);
        p.sidePrism('frame', [[-3.35, 0.36], [-3.35, -1.02], [-3.6, -1.0], [-3.6, 0.34]], -0.37, 0.37, 0.06);
        onLeft(p, 0.44, 0.42, 0, () => {
          p.prism('armourDark', rect(1.5, 0.42, 0.1, -0.9, 0.12), -0.02, 0.05, 0.03);
          p.seam([[-2.0, -0.42], [-1.3, -0.42], [-1.05, -0.66], [0.6, -0.66]], 0.05, 0.02);
          p.ticks(-0.05, 0.12, 5, 0.34, 0.11, 0.1, 0.035);
          p.bolt(0.9, -0.52, 0.07);
          p.bolt(0.35, -0.6, 0.07);
          p.prism('glow', rect(0.12, 0.36, 0.03, 0.62, 0.1), -0.01, 0.045, 0.012);
        });
        // Barrel in a slotted shroud, magazine tube below, blade sight and ghost ring on top
        tube(p, 'frame', 0, 0.5, 2.0, 6.1, 0.3, 16);
        along(p, 0, 0.5, () => {
          p.lathe('armour', [[0.34, 5.15], [0.42, 5.2], [0.42, 6.08], [0.36, 6.16], [0.27, 6.16]], 16);
          p.lathe('armour', [[0.36, 2.1], [0.4, 2.15], [0.4, 2.6], [0.36, 2.65]], 16);
        });
        bore(p, 0, 0.5, 6.16, 0.27);
        tube(p, 'armourDark', 0, -0.12, 2.0, 5.0, 0.24, 14);
        p.box('armourDark', 0.24, 0.12, 3.6, [0, 0.93, 3.7], [0, 0, 0], 0.03);
        for (let i = 0; i < 7; i++) p.box('frame', 0.3, 0.1, 0.2, [0, 0.99, 2.3 + i * 0.42], [0, 0, 0], 0.02);
        p.sidePrism('armourDark', [[5.6, 0.95], [5.85, 1.4], [6.0, 1.4], [6.0, 0.95]], -0.05, 0.05, 0.02);
        p.box('armourDark', 0.5, 0.14, 0.5, [0, 1.05, 0.5], [0, 0, 0], 0.04);
        p.at([0, 1.36, 0.5], [0, 0, 0], () => p.frame('armourDark', rect(0.56, 0.52, 0.16), rect(0.34, 0.3, 0.09), -0.09, 0.09, 0.02));
        // The hook that gives it its name
        p.sidePrism('armour', [[5.0, 0.1], [5.7, 0.05], [6.7, -0.35], [6.05, -0.3], [5.5, -0.42], [5.1, -0.9], [4.9, -0.3]], -0.06, 0.06, 0.03);
      });
      s.on('pump', (p) => {
        p.hullZ('armourDark', -0.12, [[2.7, 0.62, 0.62], [2.95, 0.8, 0.74], [4.3, 0.74, 0.7], [4.5, 0.6, 0.6]], 0.05);
        for (let i = 0; i < 5; i++) p.box('frame', 0.84, 0.5, 0.09, [0, -0.16, 3.1 + i * 0.27], [0, 0, 0], 0.03);
      });
      s.on('shell', (p) => {
        tube(p, 'armour', 0, 0, -0.28, 0.42, 0.19, 12);
        tube(p, 'frame', 0, 0, -0.42, -0.24, 0.21, 12);
      });
    },
    move(rig, m) {
      const pump = rig.bone('pump'), shell = rig.bone('shell');
      let slide = track(m.sinceShot, [[0.16, 0], [0.27, -1], [0.33, -1], [0.45, 0]]);
      let hand: Grasp | null = null;
      shell.scale.setScalar(0);
      if (m.reload >= 0) {
        const r = m.reload;
        slide = track(r, [[0.8, 0], [0.87, -1], [0.9, -1], [0.97, 0]]);
        if (r < 0.78) {
          const lap = (r / 0.78) * 2 % 1; // two shells
          const y = track(lap, [[0, r < 0.39 ? -0.9 : -1.4], [0.3, AWAY], [0.72, -1.0], [0.86, -0.75], [1, -1.4]]);
          shell.scale.setScalar(lap > 0.3 && lap < 0.88 ? 1 : 0);
          shell.position.set(0, y + 0.45, 0.9 + track(lap, [[0.7, 0], [0.88, 0.5]]));
          hand = reach(0.55, y - 0.15, 0.1, [-0.35, 0.35, 0.9], [-0.35, 0.9, -0.2], 'pinch');
        }
      }
      pump.position.z = slide * 0.95;
      if (hand) return hand;
      return slide < -0.01 ? reach(0.82, -1.35, 3.0 + slide * 0.95, OVER.fingers, OVER.palm, 'cradle') : null;
    },
  },

  burst: {
    hold: { at: [2.15, -1.45, -5.7], turn: [0.03, 0.18, 0.07] }, muzzle: [0, 0.3, 4.6], barrel: { from: [0, 0.3, -0.8], to: [0, 0.3, 4.3], thick: 0.76 }, flash: 1.05,
    kick: { back: 0.62, climb: 0.1, roll: 0.03 }, right: TRIGGER_HAND,
    left: { at: [0.78, -1.45, 2.3], ...OVER, curl: 'cradle' },
    sketch(s) {
      s.bone('body', null);
      s.bone('mag', 'body', [0, -0.3, -1.5]);
      s.on('body', (p) => {
        handle(p, 0.1, -0.35, 1.45);
        // Bullpup shell: a deep block behind the grip, tapering forward
        p.sidePrism('armour', [[-3.1, 0.55], [-2.6, 1.0], [0.5, 1.0], [2.7, 0.72], [2.7, -0.1], [1.5, -0.5], [-0.5, -0.45], [-1.0, -0.62], [-2.7, -0.72], [-3.1, -0.4]], -0.42, 0.42, 0.13);
        p.at([0, 0.12, -3.1], [0, Math.PI, 0], () => {
          p.prism('frame', rect(1.12, 1.6, 0.34), -0.15, 0.42, 0.1);
          p.prism('armourDark', rect(0.76, 0.9, 0.2), 0.36, 0.52, 0.05);
        });
        onLeft(p, 0.42, 0.25, 0, () => {
          p.prism('armourDark', [[-2.4, 0.06], [-2.2, 0.32], [-0.5, 0.32], [-0.2, 0.06], [-0.5, -0.16], [-2.2, -0.16]], -0.02, 0.05, 0.03);
          p.prism('armour', [[-0.2, -0.32], [0.2, 0.02], [1.4, 0.02], [1.4, -0.3]], -0.02, 0.07, 0.03);
          p.seam([[-2.0, 0.55], [0.6, 0.55], [2.2, 0.28]], 0.045, 0.02);
          p.seam([[0.0, 0.3], [0.3, 0.12], [1.2, 0.12]], 0.05, 0.02);
          p.ticks(1.6, -0.22, 5, 0.36, 0.13, 0.1, 0.035);
          p.bolt(0.55, -0.42, 0.06);
          p.bolt(-2.7, -0.5, 0.07);
          p.prism('glow', rect(0.9, 0.09, 0.02, -1.35, 0.08), 0.03, 0.075, 0.012);
        });
        // Rail with teeth, held over an open slot
        p.box('armourDark', 0.42, 0.14, 4.1, [0, 1.3, 0.2], [0, 0, 0], 0.04);
        for (let i = 0; i < 12; i++) p.box('frame', 0.46, 0.12, 0.17, [0, 1.41, -1.4 + i * 0.3], [0, 0, 0], 0.02);
        for (const z of [-1.7, 2.0]) p.sidePrism('armour', [[z - 0.35, 0.85], [z - 0.22, 1.32], [z + 0.22, 1.32], [z + 0.35, 0.72]], -0.2, 0.2, 0.05);
        // Three barrels, one per round of the burst
        for (const [i, y] of [0.82, 0.3, -0.22].entries()) {
          tube(p, 'armourDark', 0, y, 2.4, 4.35 - i * 0.14, 0.2, 12);
          along(p, 0, y, () => p.lathe('armour', [[0.23, 3.8 - i * 0.14], [0.27, 3.84 - i * 0.14], [0.27, 4.4 - i * 0.14], [0.22, 4.46 - i * 0.14], [0.13, 4.46 - i * 0.14]], 12));
          bore(p, 0, y, 4.46 - i * 0.14, 0.14);
        }
        p.sidePrism('frame', [[3.0, 1.12], [3.35, 1.12], [3.35, -0.48], [3.0, -0.48]], -0.26, 0.26, 0.06);
        p.both(() => p.sidePrism('armourDark', [[2.05, 1.3], [2.05, 1.78], [2.3, 1.78], [2.45, 1.3]], 0.1, 0.2, 0.02));
        p.both(() => p.sidePrism('armourDark', [[-1.75, 1.36], [-1.7, 1.72], [-1.45, 1.72], [-1.35, 1.36]], 0.12, 0.24, 0.02));
      });
      s.on('mag', (p) => {
        p.sidePrism('armourDark', [[-0.4, 0.05], [0.4, 0.05], [0.56, -1.2], [-0.2, -1.36]], -0.27, 0.27, 0.07);
        onLeft(p, 0.27, -0.6, 0, () => { for (let i = 0; i < 3; i++) p.seam([[-0.42 + i * 0.03, 0.3 - i * 0.28], [0.28 + i * 0.06, 0.36 - i * 0.28]], 0.05, 0.02); });
      });
    },
    move(rig, m) {
      const mag = rig.bone('mag'), r = m.reload;
      mag.position.y = -0.3;
      if (r < 0) return null;
      mag.position.y += r < 0.4 ? track(r, [[0.12, 0], [0.3, -4.5]]) : track(r, [[0.45, -4.5], [0.68, -0.35], [0.76, 0]]);
      if (r > 0.86) return null;
      const y = r < 0.45 ? track(r, [[0, -1.4], [0.12, -1.7], [0.3, AWAY - 1]]) : mag.position.y - 1.1;
      return reach(0.5, y - 0.35, -2.0, [-0.3, 0.55, 0.8], [-0.5, 0.8, 0], 'cradle');
    },
  },

  handcannon: {
    hold: { at: [1.7, -1.3, -5.8], turn: [0.05, 0.24, 0.05] }, muzzle: [0, 0.78, 4.35], barrel: { from: [0, 0.78, 0], to: [0, 0.78, 4.2], thick: 0.62 }, flash: 1.05,
    kick: { back: 0.75, climb: 0.42, roll: 0.1 }, right: { ...TRIGGER_HAND, at: [-0.5, -1.1, -1.35] },
    left: { at: [0.78, -1.5, -0.35], fingers: [-0.75, 0.35, 0.45], palm: [-0.55, 0.5, 0.35], curl: 'grip' },
    sketch(s) {
      s.bone('body', null);
      s.bone('crane', 'body', [0, 0.05, 0]);
      s.bone('cylinder', 'crane', [0, 0.45, 0.78]);
      s.bone('hammer', 'body', [0, 0.72, -0.62]);
      s.bone('loader', 'body');
      s.on('body', (p) => {
        handle(p, -0.05, -0.2, 1.75);
        p.at([0.235, -1.0, -0.36], [0, Q, 0], () => p.prism('armour', [[0.28, 0.5], [0.12, -0.62], [-0.28, -0.62], [-0.18, 0.5]], -0.02, 0.05, 0.03));
        // Frame: top strap, back plate and the bridge under the cylinder
        p.sidePrism('armour', [[-0.85, 0.85], [-0.5, 1.12], [1.7, 1.18], [1.7, 0.98], [0.1, 0.96], [0.1, 0.0], [1.45, -0.02], [1.7, -0.25], [0.5, -0.38], [-0.55, -0.36], [-0.72, 0.2]], -0.2, 0.2, 0.05);
        // Slab-sided barrel with a full underlug and cut vents
        p.sidePrism('armour', [[1.42, 1.2], [4.3, 1.2], [4.42, 1.05], [4.42, 0.42], [4.1, 0.08], [1.42, -0.12]], -0.3, 0.3, 0.12);
        p.box('armourDark', 0.24, 0.14, 2.9, [0, 1.24, 2.85], [0, 0, 0], 0.03);
        p.sidePrism('armourDark', [[3.5, 1.28], [4.05, 1.62], [4.25, 1.62], [4.25, 1.26]], -0.06, 0.06, 0.02);
        p.both(() => p.sidePrism('armourDark', [[-0.55, 1.1], [-0.55, 1.42], [-0.3, 1.42], [-0.15, 1.12]], 0.06, 0.18, 0.02));
        bore(p, 0, 0.76, 4.42, 0.24);
        p.at([0, 0.76, 4.4], [Q, 0, 0], () => p.lathe('armourDark', [[0.3, 0], [0.3, 0.05], [0.24, 0.05]], 14));
        onLeft(p, 0.3, 0.6, 2.9, () => {
          for (let i = 0; i < 3; i++) p.prism('frame', rect(0.52, 0.13, 0.05, 0.95 - i * 0.74, 0.34), -0.02, 0.025, 0.01);
          p.prism('frame', rect(1.5, 0.12, 0.05, -0.2, -0.28), -0.02, 0.03, 0.01);
          p.seam([[-1.2, 0.06], [1.2, 0.06]], 0.045, 0.02);
          p.prism('glow', rect(0.7, 0.09, 0.02, -0.7, -0.08), -0.01, 0.035, 0.012);
        });
      });
      s.on('cylinder', (p) => {
        along(p, 0, 0, () => p.lathe('armour', [[0.4, -0.62], [0.52, -0.56], [0.52, 0.4], [0.44, 0.6], [0.2, 0.62]], 18));
        for (let i = 0; i < 6; i++) {
          p.at([0, 0, 0], [0, 0, (i / 6) * Math.PI * 2 + 0.26], () => {
            p.at([0, 0.5, 0.18], [-Q, 0, 0], () => p.prism('frame', rect(0.17, 0.72, 0.08), -0.03, 0.035, 0.01));
            p.at([0, 0.33, -0.62], [0, Math.PI, 0], () => p.decal('frame', rect(0.2, 0.2, 0.06), 0.02));
          });
        }
      });
      s.on('hammer', (p) => p.sidePrism('armourDark', [[-0.1, -0.2], [0.1, 0.1], [-0.14, 0.42], [-0.52, 0.62], [-0.62, 0.5], [-0.32, 0.26], [-0.26, -0.2]], -0.08, 0.08, 0.03));
      s.on('loader', (p) => {
        tube(p, 'frame', 0, 0, -0.5, -0.2, 0.36, 12);
        for (let i = 0; i < 6; i++) tube(p, 'armour', Math.sin((i / 6) * 6.283) * 0.27, Math.cos((i / 6) * 6.283) * 0.27, -0.2, 0.42, 0.11, 8, 0.02);
      });
    },
    move(rig, m) {
      const crane = rig.bone('crane'), cyl = rig.bone('cylinder'), hammer = rig.bone('hammer'), loader = rig.bone('loader');
      const step = m.shots + track(m.sinceShot, [[0.12, -1], [0.3, 0]]);
      cyl.rotation.z = (step * Math.PI) / 3;
      hammer.rotation.x = track(m.sinceShot, [[0, 0], [0.14, 0], [0.28, -0.6]]);
      loader.scale.setScalar(0);
      crane.rotation.z = 0;
      const r = m.reload;
      if (r < 0) return null;
      crane.rotation.z = -track(r, [[0.1, 0], [0.2, 1.25], [0.78, 1.25], [0.86, 0]]);
      cyl.rotation.z += track(r, [[0.2, 0], [0.4, 5]]) + track(r, [[0.84, 0], [1, 9]]);
      // The open cylinder sits down and to the left of the gun
      const x = 0.62, y = 0.25, z = track(r, [[0.4, -3.4], [0.62, -0.55], [0.7, -0.4], [0.8, -2]]);
      const drop = track(r, [[0.12, 0], [0.28, -4], [0.36, -4], [0.56, 0]]) + track(r, [[0.7, 0], [0.8, -2.5]]);
      loader.position.set(x, y + drop, z - 0.2);
      loader.scale.setScalar(r > 0.36 && r < 0.68 ? 1 : 0);
      if (r > 0.86) return null;
      return reach(x + 0.35, y + drop - 0.35, z - 1.35, [-0.15, 0.15, 1], [-0.8, 0.5, 0], 'pinch');
    },
  },

  machinegun: {
    hold: { at: [2.2, -1.35, -5.8], turn: [0.03, 0.18, 0.05] }, muzzle: [0, 0.45, 4.3], barrel: { from: [0, 0.45, -0.9], to: [0, 0.45, 4.0], thick: 0.68 }, flash: 0.6,
    kick: { back: 0.22, climb: 0.022, roll: 0.012 }, right: TRIGGER_HAND,
    left: { at: [0.95, -1.75, 1.1], fingers: [-0.6, 0.5, 0.6], palm: [-0.5, 0.85, 0.1], curl: 'cradle' },
    sketch(s) {
      s.bone('body', null);
      s.bone('drum', 'body', [0.12, -1.05, 1.75]);
      s.bone('bolt', 'body');
      s.on('body', (p) => {
        handle(p, 0, -0.3, 1.5);
        p.sidePrism('armour', [[-2.0, 0.95], [-1.6, 1.12], [2.6, 0.95], [2.6, -0.05], [1.9, -0.36], [-1.6, -0.36], [-2.0, -0.1]], -0.42, 0.42, 0.12);
        // Square rear cap with a motor housing
        p.at([0, 0.35, -2.0], [0, Math.PI, 0], () => {
          p.prism('frame', rect(1.14, 1.72, 0.26), -0.2, 0.36, 0.12);
          p.prism('armourDark', rect(0.74, 0.66, 0.12, 0, -0.32), 0.3, 0.56, 0.06);
        });
        onLeft(p, 0.42, 0.35, 0, () => {
          for (const x of [-1.25, -0.8]) p.prism('frame', [[x - 0.06, 0.36], [x + 0.14, 0.36], [x + 0.06, -0.42], [x - 0.14, -0.42]], -0.02, 0.03, 0.01);
          p.seam([[-0.35, -0.3], [0.1, -0.3], [0.35, 0.0], [1.0, 0.0], [1.2, 0.2], [2.2, 0.2]], 0.05, 0.02);
          p.bolt(0.0, 0.2, 0.09);
          p.bolt(-1.6, -0.5, 0.06);
          p.prism('glow', rect(0.74, 0.1, 0.02, 0.66, 0.34), -0.01, 0.04, 0.012);
        });
        p.box('armourDark', 0.4, 0.16, 3.0, [0, 1.16, 0.9], [0, 0, 0], 0.04);
        for (let i = 0; i < 8; i++) p.box('frame', 0.44, 0.12, 0.17, [0, 1.27, 0.6 + i * 0.27], [0.45, 0, 0], 0.02);
        p.both(() => p.sidePrism('armour', [[-1.3, 1.05], [-1.0, 1.62], [-0.72, 1.62], [-0.3, 1.1]], 0.14, 0.32, 0.05));
        // Magnet coils around the barrel
        tube(p, 'frame', 0, 0.45, 2.4, 4.2, 0.17, 10);
        for (let i = 0; i < 4; i++) along(p, 0, 0.45, () => p.lathe('armour', [[0.2, 2.75 + i * 0.36], [0.38, 2.79 + i * 0.36], [0.38, 2.96 + i * 0.36], [0.2, 3.0 + i * 0.36]], 14));
        p.sidePrism('armourDark', [[2.5, 0.0], [4.3, 0.12], [4.3, -0.06], [2.9, -0.5]], -0.12, 0.12, 0.04);
        p.box('armourDark', 0.18, 0.7, 0.18, [0, 0.45, 4.24], [0, 0, 0], 0.03);
        p.at([0, 1.2, 3.1], [0, 0, 0], () => { p.cyl('frame', 0.09, -0.2, 0.62, 8, 0.02); p.cyl('armourDark', 0.17, 0.56, 0.74, 8, 0.03); });
      });
      s.on('drum', (p) => {
        p.acrossX([0, 0, 0], () => {
          p.lathe('armourDark', [[0.98, -0.5], [1.06, -0.42], [1.06, 0.4], [0.98, 0.5]], 22);
          for (const y of [-0.34, 0.1]) p.lathe('armour', [[1.06, y], [1.12, y + 0.04], [1.12, y + 0.18], [1.06, y + 0.22]], 22);
          p.lathe('armour', [[0.98, 0.48], [0.94, 0.56], [0.74, 0.56], [0.7, 0.5]], 22);
          p.lathe('frame', [[0.72, 0.5], [0.0, 0.52]], 16);
          p.lathe('armourDark', [[0.24, 0.5], [0.24, 0.64], [0.16, 0.7]], 10);
          for (let i = 0; i < 5; i++) p.at([Math.sin(i * 1.257) * 0.48, 0.52, Math.cos(i * 1.257) * 0.48], [0, 0, 0], () => p.cyl('armourDark', 0.12, 0, 0.07, 8, 0.02));
        });
        p.box('frame', 0.42, 0.6, 0.62, [-0.06, 1.0, -0.1], [0, 0, 0], 0.05);
      });
      s.on('bolt', (p) => {
        p.acrossX([0.42, 0.68, 1.55], () => { p.cyl('armourDark', 0.13, 0, 0.3, 8, 0.03); p.cyl('armour', 0.19, 0.26, 0.42, 8, 0.04); });
      });
    },
    move(rig, m) {
      const drum = rig.bone('drum'), r = m.reload;
      rig.bone('bolt').position.z = -0.5 * track(m.sinceShot, [[0, 1], [0.07, 0]]) - (r > 0 ? track(r, [[0.84, 0], [0.89, 0.9], [0.94, 0]]) : 0);
      drum.rotation.x = -(m.shots + track(m.sinceShot, [[0, -1], [0.06, 0]])) * 0.35;
      drum.position.set(0.12, -1.05, 1.75);
      if (r < 0) return null;
      const off = r < 0.36 ? track(r, [[0.08, 0], [0.3, 1]]) : track(r, [[0.36, 1], [0.6, 0.18], [0.7, 0]]);
      drum.position.x += off * 1.6;
      drum.position.y -= off * 4.2;
      if (r > 0.92) return null;
      if (r > 0.8) return reach(1.15, 0.45, 0.2 - track(r, [[0.84, 0], [0.89, 0.9], [0.94, 0]]), [-0.3, 0.1, 1], [-1, 0, 0], 'pinch');
      return reach(drum.position.x + 1.05, drum.position.y - 0.3, 0.9, [-0.3, 0.35, 0.9], [-1, 0.3, 0], 'open');
    },
  },

  grenade: {
    hold: { at: [2.0, -1.6, -5.7], turn: [0.05, 0.2, 0.05] }, muzzle: [0, 0.62, 4.0], barrel: { from: [0, 0.62, -0.4], to: [0, 0.62, 3.7], thick: 0.78 }, flash: 0.95,
    kick: { back: 0.85, climb: 0.26, roll: 0.06 }, right: TRIGGER_HAND,
    left: { at: [0.98, -0.95, 2.35], ...OVER, curl: 'cradle' },
    sketch(s) {
      s.bone('body', null);
      s.bone('drum', 'body', [0, 0.28, 1.0]);
      s.bone('round', 'body');
      s.on('body', (p) => {
        handle(p, -0.1, -0.35, 1.45);
        p.sidePrism('armour', [[-1.5, 0.75], [-1.2, 1.2], [0.0, 1.3], [0.0, -0.38], [-0.9, -0.38], [-1.5, 0.1]], -0.4, 0.4, 0.12);
        p.sidePrism('armourDark', [[-1.4, 0.7], [-1.4, 0.05], [-2.6, -0.45], [-3.3, -0.5], [-3.3, 0.35], [-2.5, 0.42]], -0.22, 0.22, 0.09);
        // Top strap over the drum, with the tall ring sight
        p.sidePrism('armour', [[-0.3, 1.18], [-0.3, 1.5], [2.3, 1.5], [2.6, 1.3], [2.6, 1.1], [0.2, 1.2]], -0.2, 0.2, 0.06);
        p.box('armourDark', 0.34, 0.16, 1.5, [0, 1.58, -0.1], [0, 0, 0], 0.04);
        p.both(() => p.sidePrism('armourDark', [[-0.8, 1.6], [-0.7, 1.95], [-0.45, 1.95], [-0.35, 1.6]], 0.1, 0.24, 0.03));
        p.box('armourDark', 0.16, 0.5, 0.3, [0, 1.7, 2.35], [0, 0, 0], 0.03);
        p.at([0, 2.16, 2.35], [Q, 0, 0], () => { p.lathe('armour', [[0.22, -0.1], [0.32, -0.1], [0.32, 0.1], [0.22, 0.1]], 14); p.lathe('armourDark', [[0.22, 0.1], [0.22, -0.1]], 14, true); });
        // Short fat barrel
        along(p, 0, 0.62, () => {
          p.lathe('armourDark', [[0.5, 1.9], [0.62, 1.96], [0.62, 2.4], [0.52, 2.46]], 18);
          p.lathe('armour', [[0.52, 2.4], [0.52, 3.35], [0.62, 3.42], [0.62, 3.92], [0.56, 3.98], [0.42, 3.98]], 18);
        });
        bore(p, 0, 0.62, 3.98, 0.42);
        p.sidePrism('armourDark', [[-0.1, -0.38], [2.2, -0.62], [2.9, -0.2], [2.9, 0.2], [2.3, 0.1], [2.1, -0.4], [0, -0.2]], -0.18, 0.18, 0.05);
        onLeft(p, 0.4, 0.5, -0.6, () => {
          p.seam([[-0.4, 0.3], [0.1, 0.3], [0.3, 0.05]], 0.05, 0.02);
          p.bolt(0.2, -0.5, 0.08);
          p.bolt(-0.4, -0.3, 0.06);
          p.prism('glow', rect(0.5, 0.1, 0.02, 0, 0.05), -0.01, 0.04, 0.012);
        });
      });
      s.on('drum', (p) => {
        along(p, 0, 0, () => p.lathe('armour', [[0.7, -0.92], [0.86, -0.84], [0.86, 0.62], [0.74, 0.8], [0.2, 0.82]], 20));
        p.at([0, 0, -0.92], [0, Math.PI, 0], () => p.decal('armourDark', Array.from({ length: 16 }, (_, i) => [Math.cos(i * 0.3927) * 0.72, Math.sin(i * 0.3927) * 0.72]), 0.01));
        for (let i = 0; i < 6; i++) p.at([0, 0, 0], [0, 0, (i / 6) * Math.PI * 2 + 0.52], () => {
          p.at([0, 0.85, -0.05], [-Q, 0, 0], () => p.prism('frame', rect(0.3, 1.05, 0.14), -0.05, 0.05, 0.02));
          p.at([0, 0.48, -0.93], [0, Math.PI, 0], () => p.at([0, 0, 0], [Q, 0, 0], () => p.cyl('frame', 0.19, 0, 0.1, 10, 0.03)));
        });
      });
      s.on('round', (p) => {
        p.at([0, 0, 0], [Q, 0, 0], () => {
          p.lathe('armour', [[0.0, 0.46], [0.16, 0.42], [0.29, 0.26], [0.33, 0.05], [0.33, -0.1]].reverse() as [number, number][], 14);
          p.lathe('frame', [[0.3, -0.5], [0.33, -0.46], [0.33, -0.12]], 14);
        });
      });
    },
    move(rig, m) {
      const drum = rig.bone('drum'), round = rig.bone('round'), r = m.reload;
      drum.rotation.z = (m.shots + track(m.sinceShot, [[0.1, -1], [0.34, 0]])) * (Math.PI / 3);
      round.scale.setScalar(0);
      if (r < 0) return null;
      const laps = 3, k = Math.min(r / 0.88, 0.9999) * laps, lap = k % 1;
      drum.rotation.z += ((Math.floor(k) + track(lap, [[0.8, 0], [1, 1]])) * Math.PI) / 3;
      const y = track(lap, [[0, -1.4], [0.28, AWAY], [0.62, 0.1], [0.8, 0.15], [1, -1.4]]);
      const z = track(lap, [[0.6, -1.4], [0.8, -0.1]]);
      round.position.set(0.5, y, z);
      round.scale.setScalar(lap > 0.28 && lap < 0.8 ? 1 : 0);
      if (r > 0.88) return null;
      return reach(1.0, y - 0.2, z - 1.15, [-0.25, 0.1, 1], [-0.9, 0.3, 0], 'pinch');
    },
  },

  bow: {
    hold: { at: [2.0, -1.25, -7.0], turn: [0.04, -0.62, -0.14] }, muzzle: [0.24, 0.42, 3.2], barrel: { from: [0, 0.6, 0.3], to: [0, 4.6, -0.3], thick: 0.58 }, flash: 0,
    kick: { back: 0.3, climb: 0.05, roll: -0.12 },
    right: { at: [-0.5, -0.62, -1.0], fingers: [0.15, 0.25, 1], palm: [1, 0, 0], curl: 'fist' },
    elbow: [-7.5, -4.4, -2.4],
    left: { at: [1.6, 0.1, -2.3], fingers: [-0.75, 0.15, 0.7], palm: [-0.7, -0.15, -0.7], curl: 'pinch' },
    sketch(s) {
      s.bone('body', null);
      s.bone('limbT', 'body', [0, 2.5, 0.1]);
      s.bone('limbB', 'body', [0, -2.4, 0.1]);
      s.bone('stringT', 'body');
      s.bone('stringB', 'body');
      s.bone('arrow', 'body');
      s.on('body', (p) => {
        // Riser: cut-out metal spine with a shelf above the hand
        p.sidePrism('armour', [[-0.3, 0.2], [0.3, 0.2], [0.34, 0.75], [0.62, 1.4], [0.5, 2.1], [0.2, 2.75], [-0.22, 2.75], [0.02, 1.9], [0.06, 1.3], [-0.24, 0.7]], -0.2, 0.2, 0.07);
        p.sidePrism('armour', [[-0.2, -1.0], [0.24, -1.0], [0.56, -1.6], [0.2, -2.65], [-0.22, -2.65], [0.04, -1.7]], -0.2, 0.2, 0.07);
        p.sidePrism('frame', [[-0.3, 0.25], [0.26, 0.25], [0.2, -1.05], [-0.34, -1.05]], -0.2, 0.2, 0.09);
        p.box('armourDark', 0.78, 0.24, 0.72, [0.16, 0.22, 0.05], [0, 0, 0], 0.05);
        onLeft(p, 0.2, 0, 0, () => {
          p.prism('frame', [[-0.42, 1.55], [-0.2, 1.5], [-0.12, 2.0], [-0.3, 2.05]], -0.03, 0.02, 0.01);
          p.prism('frame', rect(0.2, 0.5, 0.05, -0.02, 0.92), -0.03, 0.02, 0.01);
          for (let i = 0; i < 4; i++) p.bolt(-0.24 + i * 0.16, 0.45, 0.05);
          p.prism('glow', [[-0.44, -1.6], [-0.32, -1.6], [-0.14, -2.2], [-0.24, -2.2]], -0.01, 0.03, 0.01);
        });
        // Sight block on the outside
        p.box('armourDark', 0.5, 0.3, 0.3, [-0.4, 1.3, 0.35], [0, 0, 0], 0.05);
        p.box('armour', 0.3, 0.85, 0.34, [-0.72, 1.42, 0.4], [0, 0, 0], 0.05);
        p.box('frame', 0.12, 0.6, 0.2, [-0.5, 1.75, 0.4], [0, 0, 0], 0.03);
      });
      for (const [bone, sign] of [['limbT', 1], ['limbB', -1]] as const) s.on(bone, (p) => p.stretch([1, sign, 1], () => {
        p.sidePrism('armourDark', [[0.22, -0.1], [0.34, 0.3], [0.06, 1.5], [-0.7, 2.6], [-0.95, 2.6], [-0.2, 1.4], [0.02, 0.3], [-0.16, -0.1]], -0.17, 0.17, 0.05);
        p.at([0, 2.6, -0.82], [0, 0, 0], () => p.acrossX([0, 0, 0], () => {
          p.lathe('armour', [[0.3, -0.13], [0.36, -0.09], [0.36, 0.09], [0.3, 0.13]], 14);
          p.cyl('frame', 0.12, -0.2, 0.2, 8, 0.03);
        }));
        for (const y of [0.45, 0.7]) p.box('frame', 0.42, 0.1, 0.4, [0, y, 0.12], [0.2, 0, 0], 0.02);
      }));
      // Strings and arrow are one unit long and get stretched into place
      for (const bone of ['stringT', 'stringB']) s.on(bone, (p) => p.at([0, 0, 0], [Q, 0, 0], () => { p.both(() => p.at([0.05, 0, 0], [0, 0, 0], () => p.lathe('frame', [[0.028, 0], [0.028, 1]], 5))); }));
      s.on('arrow', (p) => {
        tube(p, 'armour', 0, 0, -0.1, 4.6, 0.055, 8, 0.01);
        along(p, 0, 0, () => {
          p.lathe('frame', [[0.06, 4.4], [0.16, 4.46], [0.16, 4.95], [0.06, 5.0]], 10);
          p.lathe('glow', [[0.17, 4.55], [0.2, 4.58], [0.2, 4.82], [0.17, 4.85]], 10);
          p.lathe('armour', [[0.14, 5.0], [0, 5.5]], 8);
        });
        for (let i = 0; i < 3; i++) p.at([0, 0, 0], [0, 0, i * 2.094], () => p.sidePrism('armourDark', [[0.1, 0.05], [0.25, 0.26], [0.85, 0.26], [1.15, 0.05]], -0.015, 0.015, 0.005));
      });
    },
    move(rig, m) {
      const r = m.reload, shot = Math.min(m.sinceShot, 9);
      const draw = m.charge;
      const nockZ = -1.15 - draw * 1.3 + (draw < 0.02 ? 0.14 * Math.sin(shot * 70) * Math.exp(-shot * 9) : 0);
      const bend = draw * 0.2;
      rig.bone('limbT').rotation.x = -bend;
      rig.bone('limbB').rotation.x = bend;
      for (const [name, sign] of [['stringT', 1], ['stringB', -1]] as const) {
        const b = rig.bone(name), c = Math.cos(bend), s = Math.sin(bend);
        const ty = sign * (2.45 + 2.6 * c - 0.82 * s), tz = 0.1 - 0.82 * c - 2.6 * s;
        const dy = ty - 0.42, dz = tz - nockZ, len = Math.hypot(dy, dz);
        b.position.set(0.24, 0.42, nockZ);
        b.rotation.set(-Math.atan2(dy, dz), 0, 0);
        b.scale.set(1, 1, len);
      }
      const arrow = rig.bone('arrow');
      arrow.position.set(0.24, 0.42, nockZ);
      const gone = r >= 0 && r < 0.45;
      arrow.scale.setScalar(gone ? 0 : 1);
      if (r >= 0 && r < 0.85) {
        // Over the shoulder for a fresh arrow, then onto the string
        const back = track(r, [[0, 0], [0.35, 1], [0.45, 1], [0.75, 0]]);
        arrow.position.y += back * 2.0;
        arrow.position.x += back * 1.2;
        arrow.position.z -= back * 1.5;
        return reach(1.6 + back * 1.2, 0.1 + back * 1.6, nockZ - 1.15 - back * 2.0, [-0.75, 0.15 + back * 0.5, 0.7], [-0.7, -0.15, -0.7], 'pinch');
      }
      return reach(1.6, 0.1, nockZ - 1.15, [-0.75, 0.15, 0.7], [-0.7, -0.15, -0.7], 'pinch');
    },
  },

  rpg: {
    hold: { at: [2.3, -2.0, -5.4], turn: [0.04, 0.22, 0.05] }, muzzle: [0, 0.6, 4.4], barrel: { from: [0, 0.6, -1.2], to: [0, 0.6, 3.1], thick: 0.86 }, flash: 1.5,
    kick: { back: 1.5, climb: 0.3, roll: 0.07 }, right: TRIGGER_HAND,
    left: { at: [1.12, -1.25, 1.75], ...OVER, curl: 'cradle' },
    sketch(s) {
      s.bone('body', null);
      s.bone('rocket', 'body', [0, 0.6, 0]);
      s.on('body', (p) => {
        handle(p, 0, -0.2, 1.5);
        // One fat tube over the shoulder: a cone at the back for the blast, a thick collar at the mouth
        along(p, 0, 0.6, () => {
          p.lathe('armourDark', [[0.88, -4.0], [0.96, -3.9], [0.62, -2.9], [0.62, -2.7]], 18);
          p.lathe('armour', [[0.64, -2.8], [0.76, -2.7], [0.76, 2.6], [0.64, 2.65]], 20);
          p.lathe('armourDark', [[0.76, 2.3], [0.9, 2.4], [0.9, 3.1], [0.82, 3.2], [0.7, 3.2]], 20);
          for (const y of [-2.45, -1.0]) p.lathe('armourDark', [[0.76, y], [0.85, y + 0.05], [0.85, y + 0.3], [0.76, y + 0.35]], 20);
        });
        bore(p, 0, 0.6, 3.2, 0.7);
        p.at([0, 0.6, -4.0], [0, Math.PI, 0], () => p.decal('frame', Array.from({ length: 14 }, (_, i) => [Math.cos((i / 7) * Math.PI) * 0.86, Math.sin((i / 7) * Math.PI) * 0.86]), 0.01));
        p.sidePrism('armourDark', [[-0.9, 0.0], [0.9, 0.0], [0.7, -0.34], [-0.8, -0.34]], -0.34, 0.34, 0.08);
        p.sidePrism('armourDark', [[-2.6, 0.0], [-1.5, 0.0], [-1.7, -0.5], [-2.7, -0.62]], -0.4, 0.4, 0.12);
        p.sidePrism('armourDark', [[1.2, 0.0], [2.5, 0.0], [2.3, -0.42], [1.4, -0.42]], -0.4, 0.4, 0.1);
        // Side plate, sight and the strip that lights up
        p.box('armour', 0.3, 0.8, 1.7, [0.74, 0.62, 0.1], [0, 0, 0], 0.08);
        onLeft(p, 0.89, 0.62, 0.1, () => {
          p.ticks(0.5, 0.0, 4, 0.42, 0.12, 0.1, 0.035);
          p.bolt(0.68, 0.24, 0.07);
          p.bolt(-0.68, -0.24, 0.07);
          p.prism('glow', rect(0.7, 0.12, 0.03, -0.32, 0.18), -0.01, 0.045, 0.012);
        });
        p.box('armourDark', 0.3, 0.2, 1.5, [0, 1.4, 0.3], [0, 0, 0], 0.04);
        p.at([0, 1.85, 0.85], [0, 0, 0], () => p.frame('armourDark', rect(0.72, 0.72, 0.16), rect(0.48, 0.48, 0.08), -0.1, 0.1, 0.02));
        p.sidePrism('armourDark', [[2.55, 1.45], [2.7, 1.9], [2.84, 1.9], [2.9, 1.45]], -0.06, 0.06, 0.02);
      });
      s.on('rocket', (p) => {
        along(p, 0, 0, () => {
          p.lathe('frame', [[0.24, 1.0], [0.34, 1.05], [0.34, 1.35], [0.28, 1.4]], 12);
          p.lathe('armourDark', [[0.3, 1.35], [0.3, 3.0]], 12);
          p.lathe('armour', [[0.3, 2.9], [0.6, 3.3], [0.66, 3.5], [0.66, 4.5]], 16);
          p.lathe('glow', [[0.66, 3.85], [0.72, 3.89], [0.72, 4.21], [0.66, 4.25]], 16);
          p.lathe('armour', [[0.66, 4.45], [0.52, 5.2], [0.26, 5.9], [0.0, 6.2]], 16);
        });
        for (let i = 0; i < 4; i++) p.at([0, 0, 0], [0, 0, (i / 4) * Math.PI * 2 + 0.785], () => p.sidePrism('armour', [[1.0, 0.28], [0.95, 0.62], [1.4, 0.62], [2.0, 0.28]], -0.035, 0.035, 0.01));
      });
    },
    move(rig, m) {
      const rocket = rig.bone('rocket'), r = m.reload;
      // The next one comes up from inside the tube
      const ready = track(m.sinceShot, [[0.45, -3.6], [0.85, 0.5]]);
      if (r < 0) {
        rocket.position.set(0, 0.6, ready);
        rocket.scale.setScalar(m.sinceShot < 0.45 ? 0 : 1);
        return null;
      }
      // A fresh one from below, in front of the mouth, and pushed home
      const y = track(r, [[0.22, AWAY - 1.4], [0.5, 0.6]]), z = track(r, [[0.5, 3.0], [0.58, 3.0], [0.78, 0.5]]);
      rocket.position.set(0, y, z);
      rocket.scale.setScalar(r > 0.2 ? 1 : 0);
      if (r > 0.9) return null;
      const hand = r < 0.22 ? track(r, [[0, -1.25], [0.2, AWAY - 2]]) : y - 0.55;
      const from = track(r, [[0, 1.75], [0.2, 4.6]]);
      return reach(0.72, hand, r < 0.22 ? from : z + 2.3, [-0.35, 0.7, 0.6], [-0.75, 0.65, 0], 'cradle');
    },
  },
};
