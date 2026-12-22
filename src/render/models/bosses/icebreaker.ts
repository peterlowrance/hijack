// The Icebreaker: a ship that got up and walked. Its bow is its head and chest, the first
// core sits in the gap under it, and its feet are two smaller bows. Volumes in metres are
// divided by 11 / 6 here, and the chest is 3.02 up: see `content/bosses/icebreaker.ts`.
import * as THREE from 'three';
import { digit, mirrorPos, type ArmBuild, type Builder, type Mounts, type Pen, type Side, type SurfaceRole, type V2, type V3 } from '../../titan';
import { mirrorPoly, rect } from '../../titan/pen';
import { chain, icicles } from '../common';
import { bossLook } from '../define';

/** One frame of the hull: z, half width and height of the upper edge, half width and height of the lower edge. */
type Station = readonly [z: number, wide: number, top: number, narrow: number, low: number];

const DECK: readonly Station[] = [
  [-1.6, 1.0, 1.78, 0.82, 0.62], [-1.0, 1.36, 1.72, 1.16, 0.5], [0.1, 1.42, 1.72, 1.2, 0.44], [0.82, 1.3, 1.78, 1.0, 0.5],
  [1.0, 1.22, 1.79, 0.86, 1.2], [1.55, 0.86, 1.84, 0.44, 1.32], [2.1, 0.42, 1.93, 0.12, 1.5], [2.52, 0.05, 2.04, 0.03, 1.8],
];
const KEEL: readonly Station[] = [[-1.5, 0.8, 0.62, 0.3, 0.1], [-0.9, 1.12, 0.5, 0.52, -0.22], [0.1, 1.17, 0.44, 0.6, -0.3], [0.84, 0.98, 0.5, 0.5, -0.24]];
/** The forefoot juts out under the gap like a lower jaw. */
const JAW: readonly Station[] = [[0.7, 0.96, 0.2, 0.46, -0.34], [1.2, 0.66, 0.16, 0.26, -0.36], [1.72, 0.26, 0.12, 0.08, -0.26], [2.02, 0.03, 0.1, 0.02, -0.04]];

function plating(pen: Pen, role: SurfaceRole, stations: readonly Station[]): void {
  pen.loft(role, stations.map(([z, w, top, n, low]) => [[n, low], [w, top], [-w, top], [-n, low]].map(([x, y]) => new THREE.Vector3(x, y, z))));
}

/** A strip along one edge of a hull, standing `out` from it. */
function strake(pen: Pen, role: SurfaceRole, line: readonly V3[], up: number, down: number, out: number): void {
  pen.both(() => pen.loft(role, line.map(([x, y, z]) => [[x + out, y - down], [x + out * 1.3, y + up], [x - 0.04, y + up], [x - 0.06, y - down]].map(([px, py]) => new THREE.Vector3(Math.max(0, px), py, z)))));
}

function hull(pen: Pen): void {
  plating(pen, 'armourDark', DECK);
  plating(pen, 'frame', KEEL);
  plating(pen, 'frame', JAW);
  // Foredeck, seen when it kneels or brings its fists down: hatch cover, breakwater, two winches
  pen.at([0, 1.79, 0.72], [-Math.PI / 2 - 0.03, 0, 0], () => {
    pen.prism('armourDark', rect(1.2, 0.86, 0.1), -0.04, 0.1, 0.03);
    for (const x of [-0.3, 0, 0.3]) pen.seam([[x, -0.36], [x, 0.36]], 0.03, 0.11);
  });
  pen.both(() => {
    pen.at([0.36, 1.86, 1.42], [0, 0, 0], () => { pen.cyl('frame', 0.13, -0.05, 0.16, 10); pen.cyl('armour', 0.16, 0.14, 0.22, 10, 0.02); });
    pen.box('armour', 0.8, 0.16, 0.05, [0.34, 1.9, 1.22], [0, 0.5, 0], 0.015);
  });
  strake(pen, 'armour', DECK.map(([z, w, top]) => [w, top, z]), 0.17, 0.03, 0.035);
  // Bright steel where the ice gets cut: the stem of the bow, and the jaw's
  pen.sidePrism('armour', [[2.6, 2.22], [2.52, 1.76], [2.12, 1.43], [1.58, 1.24], [1.5, 1.38], [2.0, 1.6], [2.4, 1.88], [2.46, 2.2]], -0.06, 0.06, 0.02);
  pen.sidePrism('armour', [[2.14, 0.2], [2.02, -0.08], [1.72, -0.34], [1.2, -0.46], [1.2, -0.34], [1.68, -0.2], [1.94, 0.02], [1.98, 0.18]], -0.055, 0.055, 0.02);
  // Pack ice frozen on at the waterline
  const water: V3[] = [[0.98, 0.52, -1.35], [1.2, 0.52, -0.95], [1.24, 0.47, 0.1], [1.05, 0.52, 0.78]];
  strake(pen, 'armour', water, 0.13, 0.1, 0.06);
  pen.both(() => {
    icicles(pen, [1.2, 0.42, -0.9], [1.24, 0.38, 0.1], 5, 0.6);
    icicles(pen, [1.24, 0.38, 0.2], [1.02, 0.42, 0.78], 4, 0.5);
    icicles(pen, [0.42, 1.32, 1.55], [0.1, 1.52, 2.1], 4, 0.3);
    // Hawse pipe with a lamp in it: the eye under the brow
    pen.at([0.665, 1.63, 1.62], [0, 0.98, 0], () => pen.at([0, 0, 0], [Math.PI / 2 - 0.3, 0, 0], () => {
      pen.lathe('frame', [[0.17, -0.12], [0.17, 0.05], [0.125, 0.07]], 12);
      pen.lathe('glow', [[0.12, 0.05], [0, 0.09]], 10);
    }));
    // Portholes and plate seams along the side
    pen.at([1.33, 1.2, -0.42], [0, Math.PI / 2, 0], () => pen.at([0, 0, 0], [0.16, 0, 0], () => {
      for (let i = 0; i < 3; i++) pen.at([-0.5 + i * 0.3, 0.14, 0], [Math.PI / 2, 0, 0], () => pen.lathe('frame', [[0.075, -0.05], [0.075, 0.02], [0.05, 0.03]], 8));
      pen.seam([[-1.0, -0.12], [0.6, -0.12]], 0.03, 0.02);
      pen.ticks(0.1, -0.46, 6, 0.26, 0.1, 0.05, 0.03);
    }));
  });
}

/**
 * The bridge, two funnels and the mast. Windows are the only light on it. Its face stands well back
 * from the bow: on the wreck it is the one step low enough to jump onto, 1.8 m up.
 */
function castle(pen: Pen): void {
  pen.hull('armour', [{ y: 1.68, w: 1.9, d: 0.9, z: -0.7, c: 0.12 }, { y: 2.06, w: 1.8, d: 0.8, z: -0.7, c: 0.12 }], 0.03);
  pen.hull('armour', [{ y: 2.02, w: 1.6, d: 0.66, z: -0.78, c: 0.12 }, { y: 2.34, w: 1.56, d: 0.62, z: -0.78, c: 0.12 }], 0.02);
  // Leaning windows under a roof with a brow, wings reaching out over the side
  pen.hull('armour', [{ y: 2.3, w: 2.34, d: 0.7, z: -0.72, c: 0.12 }, { y: 2.4, w: 2.44, d: 0.76, z: -0.7, c: 0.12 }], 0.02);
  pen.hull('frame', [{ y: 2.38, w: 2.24, d: 0.62, z: -0.72, c: 0.12 }, { y: 2.64, w: 2.3, d: 0.72, z: -0.68, c: 0.12 }], 0.01);
  pen.hull('armour', [{ y: 2.62, w: 2.52, d: 0.9, z: -0.68, c: 0.14 }, { y: 2.73, w: 2.34, d: 0.74, z: -0.72, c: 0.12 }], 0.03);
  for (let i = 0; i < 6; i++) pen.box('glow', 0.25, 0.16, 0.03, [-0.8 + i * 0.32, 2.51, -0.385], [-0.2, 0, 0], 0.005);
  pen.both(() => {
    pen.box('glow', 0.03, 0.16, 0.3, [1.14, 2.51, -0.69], [0, 0, 0], 0.005);
    pen.at([0, 1.87, -0.27], [-0.13, 0, 0], () => { for (const x of [0.2, 0.52]) pen.decal('frame', rect(0.14, 0.17, 0.03, x, 0), 0.012); });
    pen.at([0, 2.18, -0.45], [0, 0, 0], () => { for (const x of [0.15, 0.4]) pen.decal('frame', rect(0.11, 0.13, 0.03, x, 0), 0.012); });
    pen.at([0.66, 1.75, -1.28], [-0.14, 0, -0.2], () => {
      pen.lathe('frame', [[0.27, 0], [0.24, 0.8]], 12);
      pen.lathe('armour', [[0.265, 0.8], [0.255, 1.02]], 12);
      pen.lathe('frame', [[0.29, 1.0], [0.29, 1.2], [0.2, 1.22], [0.18, 1.1]], 12);
    });
    pen.hose('frame', [[0.0, 3.3, -1.26], [0.5, 2.55, -1.1], [0.95, 1.8, -0.95]], 0.016, 3, 3);
  });
  pen.at([0, 1.95, -1.26], [-0.05, 0, 0], () => {
    pen.lathe('frame', [[0.09, 0], [0.06, 1.0], [0.045, 1.75], [0.015, 2.2]], 6);
    pen.box('frame', 0.95, 0.05, 0.05, [0, 1.36, 0], [0, 0, 0], 0.01);
    pen.box('armour', 0.62, 0.1, 0.1, [0, 1.66, 0.06], [0, 0.35, 0], 0.02);
  });
}

function torso(b: Builder): Mounts {
  const { pen } = b;
  pen.on('chest', false, () => {
    pen.lathe('frame', [[0.5, -0.5], [0.66, -0.42], [0.66, -0.3], [0.54, -0.26], [0.54, -0.1]], 14);
    hull(pen);
    castle(pen);
    // The gap under the bow: a bulkhead with the mounting for the first core
    pen.at([0, 0.7, 0.8], [Math.PI / 2, 0, 0], () => {
      pen.lathe('frame', [[0.66, 0], [0.66, 0.16], [0.56, 0.22], [0.4, 0.22], [0.36, 0.14]], 16);
      for (let i = 0; i < 8; i++) pen.at([Math.sin(i * 0.785) * 0.6, 0.18, Math.cos(i * 0.785) * 0.6], [-Math.PI / 2, 0, 0], () => pen.bolt(0, 0, 0.05, 'armour'));
    });
    // Same again in the stern
    pen.at([0, 1.0, -1.55], [-Math.PI / 2, 0, 0], () => pen.lathe('frame', [[0.6, -0.1], [0.6, 0.12], [0.5, 0.17], [0.38, 0.17], [0.34, 0.1]], 16));
    pen.both(() => {
      // Shoulder: an axle out of the hull, and a gun platform standing on it
      pen.acrossX([1.42, 0.92, 0], () => { pen.cyl('frame', 0.4, -0.35, 0.3, 14); pen.lathe('armourDark', [[0.52, -0.2], [0.52, 0.02], [0.44, 0.08]], 14); });
      pen.along([1.3, 0.9, 0.3], [1.85, 1.24, 0.33], (l) => pen.hull('frame', [{ y: -l, w: 0.6, d: 0.5 }, { y: 0.1, w: 0.4, d: 0.5 }], 0.04));
      pen.at([1.855, 1.2, 0.33], [0, 0, 0], () => {
        pen.lathe('armourDark', [[0.4, -0.12], [0.62, 0], [0.62, 0.09], [0.52, 0.11]], 16);
        pen.lathe('frame', [[0.4, 0.1], [0.4, 0.13], [0.2, 0.13]], 14);
      });
      pen.hose('frame', [[0.5, 0.0, 0.5], [0.72, -0.3, 0.55], [0.6, -0.6, 0.3]], 0.075, 8, 6);
    });
    icicles(pen, [-0.4, -0.3, -0.2], [0.4, -0.3, 0.3], 3, 0.5);
  });
  const arm = { node: 'chest', scale: 1.12 };
  b.seat('arm0', { ...arm, pos: [-1.855, 1.3, 0.33] });
  b.seat('arm1', { ...arm, pos: [1.855, 1.3, 0.33] });
  b.seat('arm2', { ...arm, pos: [0, 2.72, -0.6], scale: 0.95 });
  b.seat('core0', { pos: [0, 0.7, 0.98] });
  b.seat('core1', { pos: [0, 0.98, -1.56], rot: [0, Math.PI, 0] });
  b.seat('core2', { node: 'hips', pos: [0, -0.3, 0.62], scale: 0.78 });
  return { shoulder: [1.74, 0.92, 0], pauldron: [1.85, 1.2, 0], deck: [0, 2.4, -0.5], back: [0, 1, -1.6], deckSpread: 0.9 };
}

const THIGH = 0.86, SHIN = 1.3, ANKLE = 0.52;

/** Short thighs, deep knees and a bow for a foot. */
function leg(b: Builder, side: Side): void {
  const { pen, recipe } = b, mirror = side === 'R', { hipHeight, spread } = recipe.stance;
  const hip = mirrorPos([0.84, -0.08, 0], side);
  const thigh = b.node(`thigh${side}`, 'hips', hip), shin = b.node(`shin${side}`, thigh, [0, -THIGH, 0]), foot = b.node(`foot${side}`, shin, [0, -SHIN, 0]);
  b.legs.push({
    id: side, thigh, shin, foot, hip, rest: mirrorPos([spread, 0, 0.12], side), yaw: mirror ? -0.14 : 0.14,
    thighLen: THIGH, shinLen: SHIN, ankle: ANKLE, pole: mirrorPos([0.12, 0, 1], side), front: 1, group: mirror ? 1 : 0,
  });
  pen.on(thigh, mirror, () => {
    pen.joint([0, 0, 0], 0.44, 0.76);
    pen.hull('frame', [{ y: -THIGH, w: 0.5, d: 0.56 }, { y: 0, w: 0.62, d: 0.7 }], 0.05);
    pen.joint([0, -THIGH, 0], 0.42, 1.06);
    pen.hose('frame', [[0.2, -0.1, -0.4], [0.26, -THIGH * 0.6, -0.62], [0.18, -THIGH, -0.42]], 0.07, 8, 6);
  });
  pen.on(b.plate(`thighPlate${side}`, thigh), mirror, () => {
    const lo = { y: -THIGH * 0.68, w: 0.84, d: 0.8, z: 0.1, c: 0.16 }, hi = { y: 0.24, w: 0.92, d: 0.96, z: 0.06, x: 0.06, c: 0.2 };
    pen.hull('armourDark', [lo, { y: -0.2, w: 1.06, d: 1.06, z: 0.08, x: 0.04, c: 0.22 }, hi], 0.07);
    pen.face(lo, hi, 'front', (w, h) => { pen.seam([[-w * 0.4, h * 0.1], [w * 0.1, h * 0.1], [w * 0.4, -h * 0.1]], 0.035); pen.ticks(-w * 0.3, -h * 0.4, 4, 0.18, 0.09); });
  });
  pen.on(shin, mirror, () => {
    pen.hull('frame', [{ y: -SHIN + 0.02, w: 0.46, d: 0.5 }, { y: 0, w: 0.56, d: 0.56 }], 0.05);
    // Where a legs part goes: over the knee, looking forward
    pen.at([0, 0.06, 0.18], [Math.PI / 2 - 0.35, 0, 0], () => {
      pen.lathe('armourDark', [[0.46, -0.1], [0.46, 0.1], [0.4, 0.15], [0.3, 0.15], [0.27, 0.06], [0, 0.05]], 14);
      for (let i = 0; i < 6; i++) pen.at([Math.sin(i * 1.047) * 0.35, 0.15, Math.cos(i * 1.047) * 0.35], [-Math.PI / 2, 0, 0], () => pen.bolt(0, 0, 0.045));
    });
  });
  pen.on(b.plate(`shinPlate${side}`, shin), mirror, () => {
    const lo = { y: -SHIN * 0.9, w: 1.04, d: 1.08, c: 0.26 }, mid = { y: -SHIN * 0.56, w: 0.98, d: 1.0, z: -0.02, c: 0.22 };
    pen.hull('armourDark', [lo, mid, { y: -SHIN * 0.28, w: 0.74, d: 0.72, z: -0.04, c: 0.16 }], 0.06);
    pen.hull('armour', [{ y: -SHIN * 0.96, w: 1.14, d: 1.18, c: 0.28 }, { y: -SHIN * 0.82, w: 1.16, d: 1.2, c: 0.28 }], 0.04);
    pen.face(lo, mid, 'left', (w, h) => pen.vent(w * 0.6, h * 0.9, 3));
    icicles(pen, [0.55, -SHIN * 0.94, -0.3], [0.55, -SHIN * 0.94, 0.35], 3, 0.3);
  });
  pen.on(foot, mirror, () => {
    pen.joint([0, 0, 0], 0.27, 0.6);
    pen.hull('frame', [{ y: -ANKLE + 0.02, w: 0.7, d: 0.8 }, { y: 0.02, w: 0.42, d: 0.46 }], 0.04);
    const y = -ANKLE;
    plating(pen, 'armourDark', [[-0.5, 0.36, y + 0.3, 0.3, y + 0.02], [0.2, 0.46, y + 0.38, 0.36, y + 0.02], [0.8, 0.3, y + 0.42, 0.16, y + 0.05], [1.3, 0.04, y + 0.62, 0.03, y + 0.24]]);
    // The blade it cuts the ice with, curling up past the toe, and a spur behind
    pen.sidePrism('armour', [[0.1, y], [0.85, y], [1.32, y + 0.2], [1.62, y + 0.62], [1.7, y + 1.12], [1.46, y + 0.78], [1.18, y + 0.5], [0.8, y + 0.32], [0.1, y + 0.2]], -0.055, 0.055, 0.03);
    pen.sidePrism('armour', [[-0.3, y], [-0.7, y], [-1.02, y + 0.42], [-0.72, y + 0.28], [-0.3, y + 0.26]], -0.05, 0.05, 0.025);
  });
  b.piston(`calf${side}`, thigh, [0, -THIGH * 0.4, -0.46], shin, [0, -SHIN * 0.5, -0.56], 0.1, 0.8);
  b.piston(`ankle${side}`, shin, mirrorPos([0.24, -SHIN * 0.7, -0.34], side), foot, mirrorPos([0.22, -0.28, -0.46], side), 0.07, 0.6);
  b.seat(`shin${side}0`, { node: shin, pos: [0, 0.12, 0.31], rot: [-0.35, 0, 0] });
  b.seat(`shin${side}1`, { node: shin, pos: mirrorPos([0.52, -SHIN * 0.5, 0], side), rot: [0, mirror ? -Math.PI / 2 : Math.PI / 2, 0], scale: 0.8 });
  b.seat(`shin${side}2`, { node: shin, pos: [0, -SHIN * 0.5, -0.52], rot: [0, Math.PI, 0], scale: 0.8 });
  b.seat(`foot${side}`, { node: foot, pos: [0, -ANKLE, 0], scale: 1.1 });
}

function legs(b: Builder): void {
  const { pen } = b;
  pen.on('hips', false, () => {
    pen.hull('frame', [{ y: -0.62, w: 0.7, d: 0.7 }, { y: -0.1, w: 1.2, d: 1.02 }, { y: 0.16, w: 1.0, d: 0.9 }], 0.06);
    pen.acrossX([0, -0.08, 0], () => pen.cyl('frame', 0.3, -0.9, 0.9, 12));
    // Belly mounting, behind a grating
    pen.at([0, -0.3, 0.5], [0, 0, 0], () => {
      pen.at([0, 0, 0], [Math.PI / 2, 0, 0], () => pen.lathe('armourDark', [[0.42, -0.1], [0.42, 0.06], [0.36, 0.1], [0.29, 0.1], [0.27, 0.02]], 14));
      for (const x of [-0.14, 0, 0.14]) pen.box('armourDark', 0.05, 0.5, 0.05, [x, 0, 0.05], [0, 0, 0], 0.01);
    });
    pen.hull('armourDark', [{ y: -0.5, w: 0.5, d: 0.3, z: -0.5 }, { y: 0.14, w: 0.9, d: 0.4, z: -0.44 }], 0.05);
  });
  leg(b, 'L');
  leg(b, 'R');
}

/** Long ape arms ending in fists made to go through ice. */
const arm: ArmBuild = {
  upperLen: 1.18, aims: false,
  upper(b, node, mirror) {
    const { pen } = b;
    pen.on(node, mirror, () => {
      pen.joint([0.05, 0, 0], 0.42, 0.62);
      pen.hull('frame', [{ y: -1.18, w: 0.44, d: 0.48 }, { y: 0, w: 0.52, d: 0.56 }], 0.05);
      pen.hull('armourDark', [{ y: -0.94, w: 0.58, d: 0.62, x: 0.04 }, { y: -0.42, w: 0.76, d: 0.8, x: 0.05 }], 0.07);
      pen.hose('frame', [[0, -0.1, -0.36], [0.05, -0.7, -0.56], [0, -1.18, -0.34]], 0.07, 8, 6);
    });
  },
  draw(b, fore, side, mirror) {
    const { pen } = b;
    pen.on(fore, mirror, () => {
      pen.joint([0, 0, 0], 0.36, 0.78);
      pen.hull('frame', [{ y: -1.5, w: 0.5, d: 0.5 }, { y: 0, w: 0.44, d: 0.48 }], 0.04);
      // The fist
      pen.at([0, -1.52, 0], [0, 0, 0], () => {
        pen.hull('armourDark', [{ y: -0.42, w: 0.98, d: 0.62 }, { y: 0.08, w: 0.72, d: 0.6 }], 0.08);
        for (let i = 0; i < 3; i++) digit(pen, 'armourDark', [-0.32 + i * 0.32, -0.4, 0.1], [0, 0, (i - 1) * 0.12], [0.44, 0.38, 0.26], [0.2, 0.75, 0.7], 0.31);
        digit(pen, 'armourDark', [-0.46, -0.1, -0.06], [0.3, 0.5, -0.75], [0.4, 0.34], [0.2, 0.6], 0.29);
        pen.at([0, -0.24, 0.3], [0.08, 0, 0], () => pen.prism('armour', mirrorPoly([[0.34, 0.2], [0.5, 0], [0.46, -0.2]]), -0.04, 0.12, 0.05));
      });
      // Its own anchor chain, wound round and left hanging
      chain(pen, [[0.5, -0.45, 0.2], [0.62, -0.95, 0.0], [0.5, -1.34, -0.26], [0.1, -1.2, -0.62], [-0.2, -0.75, -0.6]], 0.19);
    });
    pen.on(b.plate(`forePlate${side}`, fore), mirror, () => {
      // A drum of a forearm with steel hoops
      pen.lathe('armourDark', [[0.36, -0.14], [0.5, -0.3], [0.56, -0.62], [0.56, -1.14], [0.48, -1.3]].reverse() as V2[], 16);
      for (const y of [-0.5, -1.12]) pen.lathe('armour', [[0.56, y - 0.09], [0.61, y - 0.06], [0.61, y + 0.06], [0.56, y + 0.09]], 16);
    });
    return { muzzle: [0, -2.4, 0] };
  },
};

export default bossLook({
  recipe: {
    id: 'icebreaker', name: 'Icebreaker',
    torso: { kind: 'bulk', custom: torso }, legs: { kind: 'pillar', custom: legs },
    armR: { kind: 'claw', pauldron: 'none', custom: arm }, armL: { kind: 'claw', pauldron: 'none', custom: arm },
    back: { kind: 'none' }, stance: { hipHeight: 2.58, spread: 1.0, lean: 0.03 },
    // Snow-white upperworks, a hull nearly black, and red lead below the waterline: a real icebreaker's
    // paint, and nothing in the yard is red.
    paint: {
      body: [0x0a1622, 0x4f8296, 0xb9d9d4, 0xfbf6ea], dark: [0x060b16, 0x14253f, 0x2a466e, 0x7fa6bd],
      frame: [0x0b0509, 0x5c1519, 0xb52f25, 0xff8a5c], glow: 0xffdf8a, value: 0,
    },
  },
});
