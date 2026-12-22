// The Stormcaller: a high-voltage pylon that learned to fly. A ring with four lightning rods
// growing out of it hangs on a stack of porcelain insulators, on the legs of a wading bird.
// Volumes in metres are divided by 11 / 6 here, and the chest is 3.37 up: see
// `content/bosses/stormcaller.ts`.
import * as THREE from 'three';
import { mirrorPos, type ArmBuild, type Builder, type Mounts, type Pen, type Side, type SurfaceRole, type V2, type V3 } from '../../titan';
import { mirrorPoly, rect } from '../../titan/pen';
import { bossLook } from '../define';
import { arc, corona, insulator, rod } from './stormcaller/shapes';

/** Height of the ring's axis in the chest: the first two cores sit on it, front and back. */
const AXIS = 0.99, RING = 1.0;
/** Where the upper rods leave the ring, and how they stand: up, and swept back. */
const ROOT: V3 = [0.9, AXIS + 0.5, -0.22], RAISE = 0.5, SWEEP = 0.16;
const UPPER = 3.95, LOWER = 3.2;
const HORN: V3 = [0.86, 3.5, 0.1];

/** One frame of a pointed body: z, half width and height of the upper edge, half width and height of the lower edge. */
type Station = readonly [z: number, wide: number, top: number, narrow: number, low: number];
function plating(pen: Pen, role: SurfaceRole, stations: readonly Station[]): void {
  pen.loft(role, stations.map(([z, w, top, n, low]) => [[n, low], [w, top], [-w, top], [-n, low]].map(([x, y]) => new THREE.Vector3(x, y, z))));
}

/** The conductor itself, along +x: what is left when the blade around it has been shot off. */
function conductor(pen: Pen, length: number): void {
  pen.at([0, 0, 0], [0, 0, -Math.PI / 2], () => {
    pen.cyl('frame', 0.17, -0.12, 0.06, 10, 0.02);
    insulator(pen, 0.04, 0.46, 0.27, 0.22, 3);
    rod(pen, 'armour', 0.06, 0.44, length, 0.09);
  });
}

/** A long blade along +x, stepped a third of the way out, broad side to the front. */
function blade(pen: Pen, length: number, deep: number): void {
  const l = length - 0.72;
  pen.prism('armour', [[0.46, 0.16], [0.74, 0.38], [l * 0.4, 0.42], [l * 0.47, 0.25], [l, 0.07], [l + 0.2, 0], [l * 0.7, -0.12], [l * 0.42, -0.17], [0.8, -0.2], [0.46, -0.15]], -0.085, 0.085, 0.03);
  // The darker trailing half hangs behind it, in two feathers
  pen.prism('armourDark', [[0.66, -0.08], [l * 0.94, -0.02], [l * 0.72, -0.2 - deep * 0.3], [l * 0.52, -0.3 - deep * 0.6], [l * 0.5, -0.24 - deep * 0.4], [l * 0.36, -0.36 - deep], [0.84, -0.32 - deep * 0.7]], -0.055, 0.045, 0.02);
  for (const turn of [0, Math.PI]) pen.at([turn ? l : 0, 0, 0], [0, turn, 0], () => pen.at([0, 0, 0.085], [0, 0, 0], () => {
    const x = (at: number) => (turn ? l - at : at);
    pen.seam([[x(0.7), 0.24], [x(l * 0.38), 0.27], [x(l * 0.46), 0.12], [x(l * 0.86), 0.03]], 0.028);
    for (let i = 0; i < 3; i++) pen.decal('frame', rect(0.06, 0.2, 0.02, x(l * 0.27 + i * 0.12), 0.03));
    pen.ticks(Math.min(x(l * 0.55), x(l * 0.55) - (turn ? 0.4 : 0)), -0.1, 5, 0.13, 0.085, 0.05, 0.02);
    pen.bolt(x(l * 0.48), 0.02, 0.035);
  }));
}

function head(pen: Pen): void {
  insulator(pen, 1.56, 1.98, 0.29, 0.24, 3);
  // A weathercock's head: narrow, one edge from the crest to the point of the beak, a lamp for each eye
  pen.hull('armourDark', [{ y: 1.94, w: 0.36, d: 0.44, z: 0.0 }, { y: 2.22, w: 0.5, d: 0.72, z: 0.04, c: 0.16 }, { y: 2.6, w: 0.42, d: 0.66, z: -0.02, c: 0.14 }], 0.04);
  plating(pen, 'armour', [[-0.78, 0.02, 3.2, 0.03, 2.84], [-0.3, 0.1, 2.92, 0.24, 2.6], [0.2, 0.12, 2.78, 0.25, 2.54], [0.5, 0.09, 2.6, 0.17, 2.3], [0.92, 0.05, 2.34, 0.08, 2.12], [1.3, 0.012, 1.9, 0.015, 1.82]]);
  plating(pen, 'armourDark', [[0.2, 0.18, 2.24, 0.1, 1.98], [0.6, 0.1, 2.16, 0.05, 1.98], [0.98, 0.012, 1.98, 0.01, 1.93]]);
  pen.both(() => {
    pen.at([0.22, 2.36, 0.24], [0, 0.95, 0], () => pen.at([0, 0, 0], [Math.PI / 2 - 0.1, 0, 0], () => {
      pen.lathe('frame', [[0.2, -0.1], [0.2, 0.09], [0.15, 0.13]], 14);
      pen.lathe('glow', [[0.145, 0.12], [0.1, 0.17], [0, 0.19]], 12);
    }));
    pen.along([0.2, 2.52, -0.14], HORN, () => pen.at([0, 0, 0], [Math.PI, 0, 0], () => { insulator(pen, 0, 0.26, 0.13, 0.1, 2, 'frame', 8); rod(pen, 'armour', 0.04, 0.24, 1.15, 0.06); }));
  });
}

function torso(b: Builder): Mounts {
  const { pen } = b;
  pen.on('chest', false, () => {
    // Waist: five sheds of porcelain, the narrowest thing about it
    pen.cyl('frame', 0.18, -0.6, 0.5, 10);
    insulator(pen, -0.36, 0.42, 0.42, 0.34, 5, 'frame', 14);
    // Drum with the ring round it, and a mounting at each end
    pen.at([0, AXIS, 0], [Math.PI / 2, 0, 0], () => {
      pen.lathe('armourDark', [[0.4, -0.56], [0.56, -0.46], [0.66, -0.24], [0.66, 0.1], [0.58, 0.34], [0.5, 0.4]], 18);
      for (const y of [-0.24, 0.1]) pen.lathe('armour', [[0.65, y - 0.05], [0.7, y - 0.03], [0.7, y + 0.03], [0.65, y + 0.05]], 18);
      for (const [y, s] of [[0.36, 1], [-0.5, -1]]) pen.at([0, y, 0], s > 0 ? [0, 0, 0] : [Math.PI, 0, 0], () => {
        pen.lathe('frame', [[0.5, 0], [0.5, 0.08], [0.42, 0.13], [0.33, 0.13], [0.3, 0.05]], 14);
        for (let i = 0; i < 6; i++) pen.at([Math.sin(i * 1.047) * 0.42, 0.12, Math.cos(i * 1.047) * 0.42], [-Math.PI / 2, 0, 0], () => pen.bolt(0, 0, 0.045, 'armour'));
      });
    });
    pen.at([0, AXIS, -0.16], [0, 0, 0], () => corona(pen, 'armour', RING, 0.105, 32, 8));
    pen.at([0, AXIS, -0.44], [0, 0, 0], () => corona(pen, 'armourDark', RING * 0.88, 0.07, 28, 6));
    for (const t of [0.5, 2.64, -0.56, -2.58]) pen.along([Math.cos(t) * 0.5, AXIS + Math.sin(t) * 0.5, -0.2], [Math.cos(t) * RING, AXIS + Math.sin(t) * RING, -0.2], (l) => pen.hull('frame', [{ y: -l, w: 0.24, d: 0.26 }, { y: 0, w: 0.32, d: 0.4 }], 0.03));
    // Slats over the empty mounting in front
    for (const x of [-0.17, 0, 0.17]) pen.box('armourDark', 0.07, 0.52, 0.05, [x, AXIS, 0.43], [0, 0, 0], 0.012);
    head(pen);
    pen.both(() => {
      pen.at(ROOT, [0, SWEEP, RAISE], () => conductor(pen, UPPER));
      // Cross-arm of a pylon, with a cradle at its end and a string of insulators below
      pen.along([0.4, 0.5, 0.02], [1.6, -0.06, 0.18], (l) => pen.hull('armourDark', [{ y: -l, w: 0.16, d: 0.22 }, { y: 0, w: 0.22, d: 0.34 }], 0.03));
      pen.along([0.62, 0.9, -0.24], [1.5, -0.02, -0.02], (l) => pen.cyl('frame', 0.05, -l, 0, 6, 0.01));
      pen.along([0.24, -0.1, 0.0], [1.4, -0.08, 0.14], (l) => pen.cyl('frame', 0.05, -l, 0, 6, 0.01));
      pen.at([1.64, 0.02, 0.2], [0, 0, 0], () => {
        pen.lathe('armourDark', [[0.2, -0.2], [0.44, -0.08], [0.44, 0.02], [0.36, 0.05]], 14);
        pen.lathe('armour', [[0.43, -0.07], [0.48, -0.05], [0.48, 0.0], [0.43, 0.02]], 14);
        pen.at([0, -0.16, 0], [Math.PI, 0, 0], () => { insulator(pen, 0, 0.3, 0.21, 0.14, 2, 'frame', 10); pen.at([0, 0.36, 0], [0, 0, 0], () => pen.ball('armour', 0.1, 8)); });
      });
      pen.hose('frame', [[0.3, 1.52, -0.3], [0.62, 1.86, -0.5], [0.95, 1.7, -0.4]], 0.045, 8, 5);
      pen.hose('frame', [[0.3, 0.42, -0.4], [0.42, 0.05, -0.5], [0.2, -0.3, -0.3]], 0.05, 8, 5);
    });
    // Mast for the third gun, looking over the head
    pen.along([0, 1.42, -0.34], [0, 1.92, -0.94], (l) => pen.hull('frame', [{ y: -l, w: 0.28, d: 0.24 }, { y: 0, w: 0.4, d: 0.32 }], 0.04));
    pen.at([0, 1.94, -0.98], [-0.5, 0, 0], () => pen.lathe('armourDark', [[0.2, -0.16], [0.42, -0.05], [0.42, 0.04], [0.34, 0.07]], 14));
  });
  // The brass that can be shot off it: two halves of a gorget, a prow over the waist, the blades
  for (const side of ['L', 'R'] as const) {
    pen.on(b.plate(`gorget${side}`, 'chest'), side === 'R', () => {
      pen.at([0.02, AXIS, 0.02], [0, 0, 0], () => pen.prism('armour', [[0.06, 0.62], [0.36, 0.5], [0.8, 0.62], [0.92, 0.86], [0.56, 0.84], [0.12, 0.98]], -0.34, 0.3, 0.06, { scale: [0.9, 0.86] }));
      pen.at([0.46, AXIS + 0.72, 0.32], [0, 0, 0], () => pen.ticks(-0.12, -0.08, 4, 0.14, 0.08, 0.04));
    });
    pen.on(b.plate(`wing${side}`, 'chest', mirrorPos(ROOT, side)), side === 'R', () => pen.at([0, 0, 0], [0, SWEEP, RAISE], () => blade(pen, UPPER, 0.26)));
  }
  pen.on(b.plate('prow', 'chest'), false, () => pen.at([0, 0.2, 0.42], [0.2, 0, 0], () => {
    pen.prism('armour', mirrorPoly([[0.34, 0.26], [0.4, 0.1], [0.16, -0.42], [0, -0.6]]), -0.08, 0.1, 0.05, { scale: [0.8, 0.86] });
    pen.seam([[-0.2, 0.06], [0, -0.06], [0.2, 0.06]], 0.028, 0.112);
    pen.seam([[0, -0.06], [0, -0.38]], 0.028, 0.112);
  }));
  // Lightning between the horns and the rods while it fires
  pen.on(b.effect('arcs', 'chest', [0, 0, 0]), false, () => {
    const tip: V3 = [ROOT[0] + Math.cos(RAISE) * (UPPER - 0.25), ROOT[1] + Math.sin(RAISE) * (UPPER - 0.25), 0];
    arc(pen, HORN, tip, 1, 0.24, 0.05, 7);
    arc(pen, [-HORN[0], HORN[1], 0], [-tip[0], tip[1], 0], 2, 0.24, 0.05, 7);
    arc(pen, [-HORN[0], HORN[1], 0], HORN, 3, 0.16, 0.04, 5);
  });
  b.seat('arm0', { pos: [-1.64, 0.07, 0.2], scale: 0.95 });
  b.seat('arm1', { pos: [1.64, 0.07, 0.2], scale: 0.95 });
  b.seat('arm2', { pos: [0, 2.0, -1.0], rot: [-0.5, 0, 0], scale: 0.85 });
  b.seat('core0', { pos: [0, AXIS, 0.5], scale: 0.95 });
  b.seat('core1', { pos: [0, AXIS, -0.62], rot: [0, Math.PI, 0], scale: 0.95 });
  b.seat('core2', { node: 'hips', pos: [0, 0.1, 0.46], scale: 0.72 });
  return { shoulder: [0.86, AXIS - 0.54, -0.26], pauldron: [1, AXIS, 0], deck: [0, 1.9, -0.6], back: [0, AXIS, -0.6], deckSpread: 0.6 };
}

const THIGH = 1.3, SHIN = 1.6, ANKLE = 0.36;

/** A wader's leg: knee behind, one long bare rod, three claws round a jet. */
function leg(b: Builder, side: Side): void {
  const { pen, recipe } = b, mirror = side === 'R', { spread } = recipe.stance, hip = mirrorPos([0.5, -0.08, 0], side);
  const thigh = b.node(`thigh${side}`, 'hips', hip), shin = b.node(`shin${side}`, thigh, [0, -THIGH, 0]), foot = b.node(`foot${side}`, shin, [0, -SHIN, 0]);
  b.legs.push({
    id: side, thigh, shin, foot, hip, rest: mirrorPos([spread, 0, 0.12], side), yaw: mirror ? -0.1 : 0.1,
    thighLen: THIGH, shinLen: SHIN, ankle: ANKLE, pole: mirrorPos([0.1, 0.1, -1], side), front: -1, group: mirror ? 1 : 0,
    hang: mirror ? -0.15 : 0, // it hovers, and its feet are what glows
  });
  pen.on(thigh, mirror, () => {
    pen.joint([0.02, 0, 0], 0.27, 0.42);
    pen.hull('frame', [{ y: -THIGH, w: 0.2, d: 0.22 }, { y: 0, w: 0.28, d: 0.3 }], 0.03);
    pen.joint([0, -THIGH, 0], 0.2, 0.46);
  });
  pen.on(b.plate(`thighPlate${side}`, thigh), mirror, () => {
    const lo = { y: -THIGH * 0.86, w: 0.3, d: 0.32, z: 0.02 }, mid = { y: -THIGH * 0.36, w: 0.46, d: 0.62, z: 0.06, x: 0.03 }, hi = { y: 0.2, w: 0.34, d: 0.44, z: 0.04, x: 0.06 };
    pen.hull('armour', [lo, mid, hi], 0.05);
    pen.face(lo, mid, 'left', (w, h) => { pen.seam([[-w * 0.4, h * 0.3], [w * 0.1, h * 0.3], [w * 0.3, -h * 0.2]], 0.026); pen.ticks(-w * 0.35, -h * 0.35, 3, 0.16, 0.08); });
    pen.face(mid, hi, 'front', (w, h) => pen.seam([[-w * 0.4, -h * 0.1], [w * 0.4, -h * 0.1]], 0.026));
  });
  pen.on(shin, mirror, () => {
    pen.lathe('frame', [[0.11, -SHIN], [0.1, -SHIN * 0.5], [0.14, 0]], 9);
    insulator(pen, -SHIN * 0.88, -SHIN * 0.6, 0.16, 0.2, 3, 'frame', 10);
  });
  pen.on(b.plate(`shinPlate${side}`, shin), mirror, () => {
    pen.hull('armourDark', [{ y: -SHIN * 0.56, w: 0.24, d: 0.28 }, { y: -SHIN * 0.24, w: 0.32, d: 0.42, z: -0.02 }, { y: 0.06, w: 0.2, d: 0.28, z: -0.04 }], 0.04);
    // A spur off the back of the knee, like everything else on it a rod
    pen.sidePrism('armour', [[-0.12, -0.42], [-0.26, 0.06], [-0.5, 0.62], [-0.38, 0.0], [-0.24, -0.5]], -0.05, 0.05, 0.025);
  });
  pen.on(foot, mirror, () => {
    pen.joint([0, 0, 0], 0.15, 0.34);
    pen.lathe('armourDark', [[0.24, -0.27], [0.24, -0.12], [0.15, 0]], 10, false, 'start');
    pen.lathe('glow', [[0.2, -0.27], [0.05, -0.12]], 10, true);
    const y = -ANKLE;
    for (const [turn, l] of [[0.36, 0.86], [-0.36, 0.86], [Math.PI, 0.56]]) pen.at([0, 0, 0], [0, turn, 0], () => {
      pen.sidePrism('armour', [[0.1, 0.02], [l * 0.52, y + 0.26], [l * 0.86, y + 0.16], [l + 0.12, y], [l * 0.76, y + 0.02], [l * 0.46, y + 0.1], [0.1, -0.14]], -0.065, 0.065, 0.03);
    });
  });
  // Lit by the animator while it is in the air
  pen.on(b.effect(`jetFlame${side}`, foot, [0, -0.2, 0]), mirror, () => pen.lathe('glow', [[0, -2.7], [0.09, -1.9], [0.2, -1.25], [0.14, -0.9], [0.24, -0.4], [0.18, 0]], 7));
  b.piston(`calf${side}`, thigh, [0, -THIGH * 0.5, 0.2], shin, [0, -SHIN * 0.3, 0.2], 0.055, 0.7);
  // On the foot, not the shin: that folds up under the body as soon as it flies
  b.seat(`shin${side}0`, { node: foot, pos: [0, 0.14, -0.1], scale: 0.86 });
  b.seat(`shin${side}1`, { node: foot, pos: [0, 0.3, -0.34], rot: [0, Math.PI, 0], scale: 0.7 });
  b.seat(`foot${side}`, { node: foot, pos: [0, -ANKLE, 0], scale: 0.86 });
}

function legs(b: Builder): void {
  const { pen } = b;
  pen.on('hips', false, () => {
    pen.hull('armourDark', [{ y: -0.42, w: 0.26, d: 0.3 }, { y: -0.08, w: 0.68, d: 0.56 }, { y: 0.14, w: 0.56, d: 0.5 }], 0.05);
    pen.acrossX([0, -0.08, 0], () => pen.cyl('frame', 0.17, -0.5, 0.5, 12));
    pen.at([0, 0.1, 0.24], [Math.PI / 2, 0, 0], () => pen.lathe('frame', [[0.3, 0], [0.32, 0.12], [0.26, 0.18], [0.2, 0.18], [0.18, 0.1]], 12));
    // Earth wire: a cable with a weight, trailing behind
    pen.hose('frame', [[0, 0, -0.24], [0, -0.1, -0.56], [0, -0.7, -0.78], [0, -1.35, -0.72]], 0.04, 10, 5);
    pen.at([0, -1.35, -0.72], [Math.PI - 0.1, 0, 0], () => { insulator(pen, 0, 0.2, 0.11, 0.09, 2, 'frame', 8); rod(pen, 'armour', 0.05, 0.18, 0.62, 0.07); });
  });
  leg(b, 'L');
  leg(b, 'R');
}

/** How far down from its own x axis a lower rod hangs. */
const DROOP = -0.52;
/** The lower pair of rods are its arms: they swing, brace and strike. */
const arm: ArmBuild = {
  upperLen: 0.2, aims: false,
  upper(b, node, mirror) {
    b.pen.on(node, mirror, () => b.pen.ball('frame', 0.2, 10));
  },
  draw(b, fore, side, mirror) {
    const { pen } = b;
    pen.on(fore, mirror, () => pen.at([0, 0, 0], [0, 0, DROOP], () => conductor(pen, LOWER)));
    pen.on(b.plate(`blade${side}`, fore), mirror, () => pen.at([0, 0, 0], [0, 0, DROOP], () => blade(pen, LOWER, 0.12)));
    return { muzzle: [Math.cos(DROOP) * LOWER, Math.sin(DROOP) * LOWER, 0] };
  },
};

export default bossLook({
  recipe: {
    id: 'stormcaller', name: 'Stormcaller',
    torso: { kind: 'lean', custom: torso }, legs: { kind: 'strider', reverse: true, custom: legs },
    armR: { kind: 'fist', pauldron: 'none', custom: arm }, armL: { kind: 'fist', pauldron: 'none', custom: arm },
    back: { kind: 'none' }, stance: { hipHeight: 2.95, spread: 0.78, lean: 0.06 },
    // Brass, thundercloud and brown-red glazed porcelain: far warmer than the city it flies over.
    paint: {
      body: [0x1c0d04, 0x8a4a10, 0xe8941a, 0xffd163], dark: [0x07060f, 0x1c1a3c, 0x3d3768, 0x9a96c8],
      frame: [0x14060a, 0x661f1c, 0xb8452c, 0xffa676], glow: 0xfff7b0, value: -0.02,
    },
  },
});
