// The Distiller: a copper still that got up and walked, with a jungle growing on it. Its belly is a
// glass jar on the boil, and the first core hangs inside it. Volumes in metres are divided by 11 / 6
// here, and the chest is 3.02 up: see `content/bosses/distiller.ts`.
import * as THREE from 'three';
import { digit, mirrorPos, type ArmBuild, type Builder, type Mounts, type Pen, type Side, type V2, type V3 } from '../../titan';
import { bossLook } from '../define';
import { hoop, rivets, root, sprig } from '../parts/distiller.kit/growth';

/** Middle of the jar, and its outline going up. */
const JAR = 0.62;
const GLASS: V2[] = [[0.76, -0.5], [1.05, -0.34], [1.24, 0], [1.32, 0.5], [1.29, 1.14], [1.15, 1.66], [0.96, 1.98]];
/** How high the brew stands. */
const LEVEL = 0.34;
const BUBBLES = 3;

/** A point on the jar, `out` away from the glass. `t` is the angle from straight ahead, to its left. */
function onJar(y: number, t: number, out = 0): V3 {
  const i = Math.max(1, GLASS.findIndex((p) => p[1] >= y)), [r0, y0] = GLASS[i - 1], [r1, y1] = GLASS[i], r = r0 + ((r1 - r0) * (y - y0)) / (y1 - y0) + out;
  return [Math.sin(t) * r, y, JAR + Math.cos(t) * r];
}

function jar(b: Builder): void {
  const { pen } = b;
  pen.at([0, 0, JAR], [0, 0, 0], () => {
    // Faces inwards only, so from in front you look through to the back of it.
    pen.lathe('frame', GLASS, 20, true);
    pen.lathe('glow', [[0.72, -0.48], [1.0, -0.34], [1.25, -0.02], [0.94, LEVEL]], 20);
    // Cup and lid
    pen.lathe('armour', [[0.5, -0.86], [0.92, -0.68], [1.2, -0.4], [1.36, -0.12], [1.36, 0], [1.26, 0.02]], 20, false, 'end');
    hoop(pen, 'armourDark', 1.36, -0.06, 0.15, 0.05, 20);
    pen.lathe('armourDark', [[0.98, 1.86], [1.2, 1.86], [1.27, 1.92], [1.27, 2.05], [1.18, 2.09]], 20, false, 'end');
    pen.lathe('armour', [[1.16, 2.04], [1.1, 2.2], [0.86, 2.4], [0.46, 2.52], [0.32, 2.54], [0.32, 2.66]], 20);
    pen.lathe('frame', [[0.32, 2.58], [0.41, 2.6], [0.41, 2.72], [0.3, 2.74]], 14);
    rivets(pen, 1.22, 2.07, 14, 0.05, 'armour');
  });
  // Staves that hold the glass
  for (const t of [-1.02, 1.02]) pen.hose('armour', [0, 0.5, 1, 1.5, 1.9].map((y) => onJar(y, t, 0.02)), 0.065, 8, 6);
  // Light on the glass: flat strips, so they print as bare paper from in front
  const glint = (t: number, wide: number, ...ys: number[]) => pen.loft('glow', ys.map((y, i) => {
    const w = i && i < ys.length - 1 ? wide : wide * 0.4, [x0, , z0] = onJar(y, t - w, 0.03), [x1, , z1] = onJar(y, t + w, 0.03), [x2, , z2] = onJar(y, t, 0.01);
    return [[x0, z0], [x1, z1], [x2, z2]].map(([x, z]) => new THREE.Vector3(x, y, z));
  }));
  glint(0.3, 0.05, 0.98, 1.1, 1.5, 1.66);
  glint(0.3, 0.045, 0.72, 0.78, 0.84, 0.9);
  glint(0.45, 0.025, 1.2, 1.28, 1.5, 1.58);
  // Small still inside: a column, a retort, and the pipe between them
  pen.at([-0.74, 0.1, 0.26], [0, 0, 0], () => { pen.lathe('armour', [[0.17, 0], [0.17, 0.8], [0.24, 0.86], [0.24, 1.0], [0.12, 1.1], [0.09, 1.3]], 10); hoop(pen, 'frame', 0.17, 0.5, 0.08, 0.03, 10); });
  pen.at([0.78, 0.42, 0.26], [0, 0, 0], () => pen.lathe('armour', [[0.1, -0.2], [0.27, -0.02], [0.27, 0.16], [0.1, 0.36], [0.08, 0.7]], 10));
  pen.hose('armour', [[-0.74, 1.38, 0.26], [-0.6, 1.68, 0.2], [0.0, 1.78, 0.14], [0.62, 1.6, 0.2], [0.78, 1.1, 0.26]], 0.075, 12, 6);
  // Where the first core goes
  pen.at([0, 0.88, -0.3], [Math.PI / 2, 0, 0], () => {
    pen.lathe('armourDark', [[0.5, 0], [0.5, 0.42], [0.44, 0.5], [0.34, 0.5], [0.3, 0.42], [0, 0.4]], 16);
    rivets(pen, 0.42, 0.5, 8, 0.04, 'armour');
  });
  // The boil: foam on the surface, and three handfuls of bubbles that `boil` sends up
  for (let i = 0; i < 11; i++) { const t = -1.5 + i * 0.3, r = 1.14 - (i % 3) * 0.16; pen.at([Math.sin(t) * r, LEVEL - 0.05 - (r - 0.94) * 0.9, JAR + Math.cos(t) * r], [0, i, 0], () => pen.ball('glow', 0.09 + ((i * 5) % 4) * 0.022, 7)); }
  for (let k = 0; k < BUBBLES; k++) pen.on(b.node(`bubbles${k}`, 'chest', [0, LEVEL + 0.25 + k * 0.36, JAR]), false, () => {
    for (let i = 0; i < 4; i++) { const t = -1.15 + i * 0.78 + k * 0.23, r = 1.0 - ((i + k) % 2) * 0.13; pen.at([Math.sin(t) * r, ((i * 7 + k * 3) % 5) * 0.07, Math.cos(t) * r], [0, 0, 0], () => pen.ball('glow', 0.05 + ((i * 3 + k) % 3) * 0.022, 7)); }
  });
}

/** Chimney, condenser, and the swan neck that joins it to the lid. All behind the third arm's place. */
function stacks(pen: Pen): void {
  pen.at([-0.92, 1.7, -0.62], [-0.04, 0, 0.07], () => {
    pen.lathe('armour', [[0.36, 0], [0.33, 1.5]], 14);
    pen.lathe('armourDark', [[0.33, 1.46], [0.42, 1.52], [0.42, 1.68], [0.33, 1.72]], 14);
    pen.lathe('frame', [[0.24, 1.7], [0.24, 1.86]], 10);
    pen.lathe('armour', [[0.46, 1.84], [0.42, 1.94], [0.18, 2.08], [0, 2.1]], 14);
    for (const y of [0.42, 0.98]) hoop(pen, 'armourDark', 0.35, y, 0.12, 0.04, 14);
  });
  pen.at([-1.5, 1.5, -0.55], [0, 0, 0.14], () => { pen.lathe('armourDark', [[0.27, 0], [0.27, 0.72], [0.2, 0.9], [0.08, 0.96], [0.08, 1.12], [0.13, 1.14], [0.13, 1.2]], 12); hoop(pen, 'armour', 0.27, 0.5, 0.1, 0.035, 12); });
  pen.at([1.22, 1.6, -0.58], [-0.02, 0, -0.06], () => {
    pen.lathe('armourDark', [[0.42, 0], [0.42, 0.92], [0.36, 1.06]], 14);
    pen.lathe('armour', [[0.36, 1.02], [0.33, 1.14], [0.2, 1.24], [0.2, 1.36]], 14);
    for (const y of [0.3, 0.76]) hoop(pen, 'armour', 0.42, y, 0.11, 0.04, 14);
  });
  pen.hose('armour', [[0, 2.66, JAR], [0.06, 2.98, 0.56], [0.42, 3.24, 0.36], [0.96, 3.2, -0.12], [1.26, 2.94, -0.52], [1.27, 2.7, -0.58]], 0.17, 14, 9);
  // Loops of pipe against the sky
  pen.hose('frame', [[-0.52, 1.8, -0.95], [-0.52, 2.72, -1.0], [-0.34, 2.96, -1.0], [-0.2, 2.72, -1.0], [-0.2, 1.8, -0.95]], 0.075, 14, 6);
  pen.hose('frame', [[1.58, 1.5, -0.7], [1.92, 1.9, -0.76], [1.9, 2.34, -0.72], [1.56, 2.4, -0.62]], 0.08, 10, 6);
}

function body(pen: Pen): void {
  pen.lathe('frame', [[0.5, -0.5], [0.66, -0.42], [0.66, -0.3], [0.54, -0.26], [0.54, -0.1]], 14);
  // Behind the jar, and a boiler house either side of it
  pen.hull('armourDark', [{ y: -0.3, w: 1.5, d: 0.44, z: -0.76 }, { y: 0.3, w: 2.3, d: 0.5, z: -0.82 }, { y: 1.6, w: 2.5, d: 0.5, z: -0.82 }, { y: 1.96, w: 1.9, d: 0.4, z: -0.78 }], 0.06);
  pen.both(() => {
    pen.sidePrism('armourDark', [[-1.02, 0.1], [-0.6, -0.26], [0.16, -0.26], [0.4, 0.1], [0.36, 1.5], [0.1, 1.84], [-0.8, 1.84], [-1.02, 1.5]], 1.02, 1.5, 0.07);
    pen.at([1.26, 0.86, 0.4], [0, 0.3, 0], () => { pen.box('frame', 0.42, 1.0, 0.1, [0.02, 0, -0.06], [0, 0, 0], 0.03); for (let i = 0; i < 4; i++) pen.box('armour', 0.34, 0.09, 0.08, [0.02, -0.34 + i * 0.22, 0.01], [-0.4, 0, 0], 0.02); });
    pen.at([0.86, 0.9, -1.07], [0, Math.PI, 0], () => pen.vent(0.5, 0.86, 4, 'armour'));
    // Shoulder: an axle, and a dome that arms are bolted on top of
    pen.acrossX([1.5, 0.62, 0], () => { pen.cyl('frame', 0.4, -0.2, 0.44, 14); pen.lathe('armourDark', [[0.52, -0.06], [0.52, 0.1], [0.44, 0.16]], 14); });
    pen.at([1.94, 0, 0.16], [0, 0, 0], () => {
      pen.lathe('armour', [[0.88, 0.24], [0.93, 0.36], [0.9, 0.6], [0.75, 0.82], [0.54, 0.93]], 18);
      hoop(pen, 'armourDark', 0.91, 0.31, 0.15, 0.05, 18);
      pen.lathe('frame', [[0.54, 0.87], [0.54, 0.97], [0.46, 1.01], [0.2, 1.01]], 16);
      rivets(pen, 0.48, 0.98, 8, 0.045, 'armour');
      for (const t of [0.15, 0.85, 1.55]) pen.at([Math.sin(t) * 0.88, 0.6, Math.cos(t) * 0.88], [0, t, 0], () => pen.at([0, 0, 0], [Math.PI / 2 - 0.42, 0, 0], () => { pen.lathe('armourDark', [[0.13, -0.04], [0.13, 0.03], [0.09, 0.05]], 10); pen.lathe('frame', [[0.09, 0.03], [0, 0.055]], 10); }));
    });
    // Feed pipes from the boiler house into the cup
    pen.hose('frame', [[1.34, 0.1, 0.36], [1.42, -0.2, 0.7], [1.2, -0.42, 0.95], [0.86, -0.4, 1.05]], 0.09, 10, 7);
  });
  // Third arm's stand, and the second core's mounting
  pen.at([0, 0, -0.68], [0, 0, 0], () => { pen.cyl('frame', 0.3, 1.8, 2.6, 12); pen.lathe('armourDark', [[0.3, 2.42], [0.48, 2.54], [0.48, 2.64], [0.4, 2.66]], 14); });
  pen.at([0, 0.96, -1.04], [-Math.PI / 2, 0, 0], () => { pen.lathe('armour', [[0.62, -0.1], [0.62, 0.08], [0.52, 0.14], [0.4, 0.14], [0.36, 0.06], [0, 0.05]], 16); rivets(pen, 0.52, 0.13, 8); });
}

function growth(pen: Pen): void {
  // Roots that came up through the waist and hold the jar like fingers
  root(pen, [[-0.5, -0.95, 0.3], [-1.05, -0.66, 0.95], [-1.3, 0.06, 1.1], [-1.24, 0.7, 1.24], [-1.32, 1.3, 0.9]], 0.2, 0.04, 9);
  root(pen, [[0.55, -0.95, 0.35], [0.86, -0.8, 1.15], [0.88, -0.16, 1.74], [1.12, 0.36, 1.44], [1.04, 0.8, 1.48]], 0.18, 0.035, 8);
  root(pen, [[-0.2, -0.9, 0.6], [-0.4, -0.78, 1.4], [-0.56, -0.16, 1.92], [-0.84, 0.22, 1.68], [-0.76, 0.52, 1.74]], 0.15, 0.03, 8);
  root(pen, [[0.98, -0.5, 0.6], [1.46, 0.1, 0.9], [1.4, 0.9, 0.94], [1.28, 1.6, 0.96], [1.06, 2.14, 1.2], [0.5, 2.42, 1.2]], 0.15, 0.035, 10);
  // Hanging from the cup
  for (const [x, z, l, bend] of [[-0.78, 0.9, 0.85, -0.14], [-0.46, 1.16, 0.62, 0.12], [0.62, 1.1, 0.74, 0.12], [0.9, 0.7, 0.95, -0.12], [-0.95, 0.4, 0.7, 0.1]]) root(pen, [[x, -0.55, z], [x + bend, -0.55 - l * 0.4, z + 0.05], [x - bend * 0.6, -0.55 - l * 0.75, z], [x + bend, -0.55 - l, z + 0.04]], 0.085, 0.015, 6);
  // Over the shoulders and up the chimney
  root(pen, [[-1.3, 1.9, -0.3], [-1.66, 1.5, 0.3], [-2.0, 1.02, 0.78], [-2.36, 0.7, 0.72], [-2.48, 0.2, 0.62]], 0.13, 0.03, 8);
  root(pen, [[1.2, 1.9, -0.1], [1.5, 1.34, 0.55], [1.72, 0.92, 0.92], [1.66, 0.42, 1.06], [1.86, 0.0, 1.02]], 0.12, 0.025, 8);
  root(pen, [[-0.6, 1.8, -0.5], [-0.62, 2.3, -0.32], [-1.06, 2.66, -0.24], [-1.32, 3.0, -0.6], [-0.98, 3.24, -0.96]], 0.11, 0.03, 9);
  root(pen, [[0.5, -0.3, -1.0], [0.9, 0.5, -1.2], [0.6, 1.3, -1.2], [1.0, 1.9, -1.02]], 0.13, 0.04, 7);
  sprig(pen, [-1.36, 1.86, 0.02], [0.2, 0.4, 0.5], 0.62);
  sprig(pen, [-2.42, 0.62, 0.72], [0.5, 0.2, 1.3], 0.5);
  sprig(pen, [1.68, 0.5, 1.04], [0.9, 0.3, -0.8], 0.5);
  sprig(pen, [-1.3, 2.98, -0.5], [0.1, 0.3, 1.0], 0.55);
  sprig(pen, [0.6, 2.38, 1.2], [0.7, 0, 0.4], 0.42);
  sprig(pen, [1.06, -0.3, 1.0], [1.0, 0, -1.3], 0.5, 1);
  sprig(pen, [-1.06, -0.4, 0.9], [0.9, 0, 1.5], 0.55);
  sprig(pen, [1.6, 2.3, -0.62], [-0.2, 0, -0.5], 0.6);
}

function torso(b: Builder): Mounts {
  const { pen } = b;
  pen.on('chest', false, () => {
    jar(b);
    stacks(pen);
    body(pen);
    growth(pen);
  });
  const arm = { node: 'chest', scale: 1.12 };
  b.seat('arm0', { ...arm, pos: [-1.94, 1.02, 0.16] });
  b.seat('arm1', { ...arm, pos: [1.94, 1.02, 0.16] });
  b.seat('arm2', { ...arm, pos: [0, 2.66, -0.68], scale: 0.95 });
  // Deep in the jar, with room to be seen
  b.seat('core0', { pos: [0, 0.88, 0.2], scale: 1.2 });
  b.seat('core1', { pos: [0, 0.96, -1.16], rot: [0, Math.PI, 0] });
  b.seat('core2', { node: 'hips', pos: [0, -0.4, 0.62], scale: 0.78 });
  return { shoulder: [1.82, 0.6, 0], pauldron: [1.9, 0.8, 0.16], deck: [0, 2.4, -0.6], back: [0, 1, -1.1], deckSpread: 0.9 };
}

const THIGH = 0.9, SHIN = 1.26, ANKLE = 0.48;

/** Pillars: a tank for a shin, and a foot that has taken root. */
function leg(b: Builder, side: Side): void {
  const { pen, recipe } = b, mirror = side === 'R', { spread } = recipe.stance, hip = mirrorPos([0.86, -0.08, 0], side);
  const thigh = b.node(`thigh${side}`, 'hips', hip), shin = b.node(`shin${side}`, thigh, [0, -THIGH, 0]), foot = b.node(`foot${side}`, shin, [0, -SHIN, 0]);
  b.legs.push({
    id: side, thigh, shin, foot, hip, rest: mirrorPos([spread, 0, 0], side), yaw: mirror ? -0.2 : 0.2,
    thighLen: THIGH, shinLen: SHIN, ankle: ANKLE, pole: mirrorPos([0.2, 0, 1], side), front: 1, group: mirror ? 1 : 0,
  });
  pen.on(thigh, mirror, () => {
    pen.joint([0, 0, 0], 0.46, 0.8);
    // The knee is a fork, open in front, so that a legs part sits in it and not on a shelf before it
    pen.hull('frame', [{ y: -THIGH, w: 0.5, d: 0.34, z: -0.24 }, { y: -THIGH * 0.5, w: 0.56, d: 0.5, z: -0.1 }, { y: 0, w: 0.62, d: 0.7 }], 0.05);
    pen.both(() => pen.joint([0.47, -THIGH, 0], 0.42, 0.14));
    root(pen, [[0.3, 0.1, 0.5], [0.5, -0.4, 0.62], [0.42, -0.8, 0.5], [0.56, -1.2, 0.46]], 0.1, 0.03, 6);
  });
  pen.on(b.plate(`thighPlate${side}`, thigh), mirror, () => {
    pen.hull('armourDark', [{ y: -THIGH * 0.62, w: 0.88, d: 0.84, z: 0.06, c: 0.14 }, { y: 0.1, w: 1.0, d: 1.0, z: 0.04, x: 0.05, c: 0.18 }], 0.07);
    pen.hull('armour', [{ y: 0.04, w: 1.08, d: 1.08, z: 0.04, x: 0.05, c: 0.2 }, { y: 0.26, w: 0.96, d: 0.96, z: 0.04, x: 0.05, c: 0.2 }], 0.05);
    pen.at([0.05, -0.24, 0.53], [0.06, 0, 0], () => { pen.ticks(-0.3, -0.18, 5, 0.24, 0.09); });
  });
  pen.on(shin, mirror, () => {
    pen.hull('frame', [{ y: -SHIN + 0.02, w: 0.46, d: 0.5 }, { y: -SHIN * 0.4, w: 0.54, d: 0.5 }, { y: 0.1, w: 0.56, d: 0.34, z: -0.24 }], 0.05);
    // Where a legs part goes: inside the fork, looking forward
    pen.at([0, 0.06, -0.07], [Math.PI / 2 - 0.3, 0, 0], () => {
      pen.lathe('armour', [[0.46, -0.1], [0.46, 0.1], [0.4, 0.15], [0.3, 0.15], [0.27, 0.06], [0, 0.05]], 14);
      rivets(pen, 0.35, 0.15, 6);
    });
  });
  pen.on(b.plate(`shinPlate${side}`, shin), mirror, () => {
    pen.at([0, 0, -0.02], [0, 0, 0], () => {
      pen.lathe('armourDark', [[0.58, -SHIN * 0.96], [0.6, -SHIN * 0.6], [0.52, -SHIN * 0.36], [0.36, -SHIN * 0.24]], 16);
      hoop(pen, 'armour', 0.58, -SHIN * 0.88, 0.2, 0.05, 16);
      hoop(pen, 'armour', 0.57, -SHIN * 0.5, 0.1, 0.05, 16);
    });
    // Sight glass on the outside: how much acid is left in this leg
    pen.at([0.6, -SHIN * 0.68, 0], [0, Math.PI / 2, 0], () => { pen.box('frame', 0.18, 0.36, 0.08, [0, 0, 0], [0, 0, 0], 0.03); pen.box('glow', 0.08, 0.24, 0.06, [0, 0, 0.03], [0, 0, 0], 0.01); });
    root(pen, [[0.1, -1.3, 0.62], [-0.3, -1.0, 0.6], [-0.56, -0.7, 0.3], [-0.5, -0.42, -0.2]], 0.1, 0.03, 6);
    sprig(pen, [0.5, -0.5, 0.36], [0.5, 0, -1.0], 0.42);
  });
  pen.on(foot, mirror, () => {
    const y = -ANKLE;
    pen.joint([0, 0, 0], 0.27, 0.6);
    pen.lathe('armourDark', [[0.66, y + 0.02], [0.7, y + 0.1], [0.6, y + 0.26], [0.34, y + 0.46]], 16);
    hoop(pen, 'armour', 0.68, y + 0.09, 0.13, 0.05, 16);
    for (const [t, l, w] of [[0.05, 0.86, 0.19], [0.75, 0.72, 0.16], [-0.68, 0.74, 0.17], [2.3, 0.6, 0.14], [-2.2, 0.62, 0.15]]) pen.at([0, 0, 0], [0, t, 0], () => root(pen, [[0, y + 0.42, 0.3], [0.02, y + 0.38, 0.62], [-0.05, y + 0.16, 0.5 + l * 0.6], [0.04, y + 0.05, 0.4 + l]], w, 0.04, 6));
  });
  b.piston(`calf${side}`, thigh, [0, -THIGH * 0.35, -0.46], shin, [0, -SHIN * 0.5, -0.62], 0.1, 0.8);
  b.seat(`shin${side}0`, { node: shin, pos: [0, 0.1, 0.06], rot: [-0.3, 0, 0] });
  b.seat(`shin${side}1`, { node: shin, pos: mirrorPos([0.6, -SHIN * 0.5, 0], side), rot: [0, mirror ? -Math.PI / 2 : Math.PI / 2, 0], scale: 0.8 });
  b.seat(`shin${side}2`, { node: shin, pos: [0, -SHIN * 0.5, -0.6], rot: [0, Math.PI, 0], scale: 0.8 });
  b.seat(`foot${side}`, { node: foot, pos: [0, -ANKLE, 0], scale: 1.1 });
}

function legs(b: Builder): void {
  const { pen } = b;
  pen.on('hips', false, () => {
    pen.hull('frame', [{ y: -0.62, w: 0.7, d: 0.7 }, { y: -0.1, w: 1.2, d: 1.02 }, { y: 0.16, w: 1.0, d: 0.9 }], 0.06);
    pen.acrossX([0, -0.08, 0], () => pen.cyl('frame', 0.3, -0.9, 0.9, 12));
    pen.at([0, -0.4, 0.5], [Math.PI / 2, 0, 0], () => pen.lathe('armourDark', [[0.42, -0.1], [0.42, 0.06], [0.36, 0.1], [0.29, 0.1], [0.27, 0.02], [0, 0]], 14));
    pen.hull('armourDark', [{ y: -0.5, w: 0.5, d: 0.3, z: -0.5 }, { y: 0.14, w: 0.9, d: 0.4, z: -0.44 }], 0.05);
    for (const [x, l] of [[-0.42, 0.8], [0.36, 1.0], [0.05, 0.6]]) root(pen, [[x, -0.5, 0.2], [x * 1.3, -0.5 - l * 0.5, 0.3], [x, -0.5 - l, 0.22]], 0.09, 0.015, 5);
  });
  leg(b, 'L');
  leg(b, 'R');
}

function upperArm(b: Builder, node: string, mirror: boolean): void {
  const { pen } = b;
  pen.on(node, mirror, () => {
    pen.joint([0.05, 0, 0], 0.42, 0.62);
    pen.hull('frame', [{ y: -1.12, w: 0.42, d: 0.46 }, { y: 0, w: 0.52, d: 0.56 }], 0.05);
    pen.lathe('armourDark', [[0.34, -0.92], [0.42, -0.82], [0.42, -0.46], [0.34, -0.36]], 14);
    pen.hose('frame', [[0, -0.1, -0.36], [0.05, -0.65, -0.6], [0, -1.12, -0.36]], 0.09, 8, 6);
    root(pen, [[0.2, -0.1, 0.4], [0.5, -0.5, 0.2], [0.1, -0.8, 0.46], [-0.3, -1.1, 0.3]], 0.09, 0.03, 6);
  });
}

/** Its own weapon: a tank with the bottom cut out, lobbing whatever is in the jar. */
const mortar: ArmBuild = {
  upperLen: 1.12, aims: true, upper: upperArm,
  draw(b, fore, _side, mirror) {
    const { pen } = b;
    pen.on(fore, mirror, () => {
      pen.joint([0, 0, 0], 0.38, 0.8);
      pen.lathe('frame', [[0.4, -0.5], [0.34, 0]], 12);
      pen.lathe('frame', [[0.72, -2.16], [0.6, -1.76], [0.3, -1.2]], 18, true);
      // A funnel, because a flat pool prints as one white disc when it aims at you
      pen.lathe('glow', [[0.6, -1.86], [0.01, -1.24]], 16, true);
      for (const [x, z, r] of [[0.3, 0.12, 0.13], [-0.22, 0.26, 0.1], [-0.1, -0.3, 0.15], [0.26, -0.28, 0.08], [-0.38, -0.08, 0.09]]) pen.at([x, -1.74, z], [0, 0, 0], () => pen.ball('glow', r, 7));
      for (const [t, l] of [[0.4, 0.55], [1.9, 0.75], [3.4, 0.5], [5.0, 0.7]]) pen.at([0, 0, 0], [0, t, 0], () => root(pen, [[0, -1.9, 0.84], [0.06, -2.1 - l * 0.4, 0.9], [-0.05, -2.1 - l, 0.8]], 0.07, 0.015, 5));
      root(pen, [[0.1, -0.2, 0.42], [0.5, -0.7, 0.5], [0.74, -1.2, 0.05], [0.52, -1.6, -0.82], [-0.34, -1.95, -0.98]], 0.13, 0.04, 9);
      root(pen, [[-0.2, -0.2, 0.42], [-0.3, -0.8, 0.62], [0.12, -1.3, 0.8], [0.1, -1.8, 0.86], [0.4, -2.1, 0.8]], 0.12, 0.035, 9);
      sprig(pen, [0.72, -1.1, 0.2], [0.2, 0, -1.2], 0.55);
      sprig(pen, [-0.56, -0.9, 0.4], [0.6, 0, 1.2], 0.5);
    });
    pen.on(b.plate(`forePlate${mirror ? 'R' : 'L'}`, fore), mirror, () => {
      pen.lathe('armour', [[0.72, -1.5], [0.7, -1.0], [0.58, -0.62], [0.42, -0.42]], 18, false, 'start');
      pen.lathe('armourDark', [[0.74, -2.18], [0.84, -2.12], [0.84, -1.9], [0.76, -1.84], [0.75, -1.48]], 18, false, 'start');
      hoop(pen, 'armourDark', 0.7, -1.02, 0.13, 0.05, 18);
      pen.lathe('armour', [[0.76, -1.56], [0.81, -1.54], [0.81, -1.46], [0.76, -1.44]], 18, false, 'start');
      pen.at([0, -0.78, 0.63], [0.32, 0, 0], () => pen.ticks(-0.22, -0.14, 5, 0.26, 0.09));
    });
    return { muzzle: [0, -2.3, 0] };
  },
};

/** Pruning shears for a hand. */
const claw: ArmBuild = {
  upperLen: 1.12, aims: false, upper: upperArm,
  draw(b, fore, side, mirror) {
    const { pen } = b;
    pen.on(fore, mirror, () => {
      pen.joint([0, 0, 0], 0.36, 0.76);
      pen.hull('frame', [{ y: -1.4, w: 0.46, d: 0.46 }, { y: 0, w: 0.42, d: 0.46 }], 0.04);
      pen.at([0, -1.42, 0], [0, 0, 0], () => {
        pen.hull('armourDark', [{ y: -0.3, w: 0.86, d: 0.6 }, { y: 0.1, w: 0.6, d: 0.54 }], 0.07);
        for (const s of [-1, 1]) digit(pen, 'armour', [s * 0.26, -0.28, 0.12], [0, 0, s * 0.16], [0.56, 0.5, 0.34], [-0.25, 0.7, 0.8], 0.36);
        digit(pen, 'armourDark', [0, -0.24, -0.18], [0, Math.PI, 0], [0.44, 0.4], [-0.35, 0.95], 0.32);
      });
      root(pen, [[0.3, -0.1, 0.3], [0.56, -0.6, 0.3], [0.2, -1.05, 0.6], [-0.36, -1.35, 0.42], [-0.4, -1.75, 0.3]], 0.11, 0.03, 8);
      for (const [x, z] of [[0.3, 0.1], [-0.3, 0.2]]) root(pen, [[x, -1.5, z], [x * 1.5, -1.9, z - 0.2], [x * 1.2, -2.3, z - 0.15]], 0.06, 0.012, 5);
      sprig(pen, [0.5, -0.66, 0.34], [0.4, 0, -1.2], 0.5);
    });
    pen.on(b.plate(`forePlate${side}`, fore), mirror, () => {
      pen.lathe('armour', [[0.42, -1.28], [0.52, -1.2], [0.56, -0.74], [0.5, -0.34], [0.36, -0.22]], 16);
      for (const y of [-0.5, -1.04]) hoop(pen, 'armourDark', 0.54, y, 0.12, 0.05, 16);
    });
    return { muzzle: [0, -2.3, 0] };
  },
};

/** Keeps the jar on the boil. */
function boil(node: (name: string) => THREE.Object3D, time: number): void {
  for (let k = 0; k < BUBBLES; k++) {
    const up = (time * 0.55 + k / BUBBLES) % 1, n = node(`bubbles${k}`);
    n.position.y = LEVEL + up * 1.3;
    n.scale.setScalar(1);
    n.rotation.y = Math.sin(time * 0.7 + k * 2) * 0.12;
  }
}

export default bossLook({
  move: boil,
  recipe: {
    id: 'distiller', name: 'Distiller',
    torso: { kind: 'boiler', custom: torso }, legs: { kind: 'pillar', custom: legs },
    armR: { kind: 'claw', pauldron: 'none', custom: mortar }, armL: { kind: 'claw', pauldron: 'none', custom: claw },
    back: { kind: 'none' }, stance: { hipHeight: 2.6, spread: 1.05, lean: 0.03 },
    // Copper, the green copper turns, and bark. Nothing in the refinery is copper, and the acid is the refinery's own.
    paint: {
      body: [0x1c0a08, 0x7d311b, 0xcb6c35, 0xffc27e], dark: [0x04100e, 0x0c3a36, 0x1f7a68, 0x9be3bd],
      frame: [0x0a0508, 0x2c1722, 0x5c333a, 0xbd8f70], glow: 0xc8ff2e, value: -0.035,
    },
  },
});
