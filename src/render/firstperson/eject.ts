import * as THREE from 'three';
import { createSeededRandom } from '../../game/random';
import { inkMaterial, setInkRamp, type InkMaterialOptions, type InkRampColors } from '../ink';
import { rect } from '../titan/pen';
import { star } from './flash';
import { Rig, Sketch, type HandPen, type V3 } from './rig';
import { track } from './weapons';

// The pilot's own legs, and what is left of the cockpit around them as the ult throws them
// out. Decimetres in view space: +X right, +Y up, -Z ahead.

const SHIN = 3.9;

/** Thigh and shin lie along +Z of their bones, the boot points its toe along +Z with the laces on +Y. */
function drawLeg(s: Sketch, side: 'R' | 'L'): void {
  const on = (bone: string, draw: (p: HandPen) => void) => s.pen.on(s.bone(`${side}${bone}`, null), side === 'L', () => draw(s.pen));
  on('thigh', (p) => {
    p.at([0, 0, 0], [Math.PI / 2, 0, 0], () => p.lathe('armourDark', [[1.15, 0.2], [1.3, 1.6], [1.62, 7]].reverse() as [number, number][], 12, true));
    p.hullZ('armourDark', 0, [[0.1, 1.9, 1.9], [2.2, 2.35, 2.3], [7, 3, 3]], 0.2);
    p.at([0, 1.18, 3.0], [-Math.PI / 2 - 0.05, 0, 0], () => {
      p.prism('armour', [[-0.85, 1.6], [-0.7, 1.95], [0.7, 1.95], [0.85, 1.6], [0.85, -1.9], [-0.85, -1.9]], -0.2, 0.16, 0.08);
      p.seam([[-0.5, 1.4], [-0.1, 1.4], [0.1, 1.1], [0.55, 1.1]], 0.08, 0.17);
      p.bolt(0.5, 1.6, 0.1);
    });
  });
  on('knee', (p) => {
    // A big square pad with a dark panel let into it
    p.at([0, 0.35, -0.35], [-2.07, 0, 0], () => {
      p.prism('armour', [[-1.02, -1.0], [-1.2, 0.35], [-0.8, 1.15], [0.8, 1.15], [1.2, 0.35], [1.02, -1.0]], -0.5, 0.9, 0.28);
      p.prism('frame', [[-0.62, -0.55], [-0.72, 0.2], [-0.5, 0.62], [0.5, 0.62], [0.72, 0.2], [0.62, -0.55]], 0.8, 0.96, 0.05);
      p.both(() => p.bolt(0.86, 0.36, 0.09));
    });
    p.acrossX([0, 0, 0], () => p.cyl('frame', 0.95, -1.05, 1.05, 14, 0.1));
  });
  on('shin', (p) => {
    p.hullZ('armourDark', 0, [[0.2, 1.7, 1.8], [1.5, 1.95, 2.0], [2.9, 1.5, 1.6], [SHIN + 0.1, 1.24, 1.3]], 0.16);
    p.at([0, 0.92, 1.9], [Math.PI / 2 + 0.1, 0, 0], () => p.at([0, 0, 0], [0, Math.PI, 0], () => {
      p.prism('armour', [[-0.52, 1.5], [0.52, 1.5], [0.76, 0.3], [0.66, -1.2], [-0.66, -1.2], [-0.76, 0.3]], -0.24, 0.16, 0.08);
      p.seam([[-0.3, -0.9], [-0.3, 0.2], [0.1, 0.5], [0.1, 1.2]], 0.07, 0.17);
      p.ticks(0.2, -0.8, 4, 0.3, 0.15, 0.08, 0.05);
    }));
    for (const z of [0.75, 2.75]) {
      p.hullZ('frame', 0, [[z, 2.0 - z * 0.16, 2.08 - z * 0.16], [z + 0.34, 2.0 - z * 0.16, 2.08 - z * 0.16]], 0.06);
      p.at([1.0 - z * 0.08, 0.1, z + 0.17], [0, Math.PI / 2, 0], () => p.prism('armour', rect(0.42, 0.42, 0.08), -0.02, 0.12, 0.04));
    }
  });
  on('boot', (p) => {
    p.at([0, 0.35, -0.1], [-0.35, 0, 0], () => p.lathe('armourDark', [[0.76, -0.7], [0.8, 0.35], [0.9, 0.42], [0.88, 0.75]], 12));
    p.sidePrism('frame', [[-0.95, -0.98], [-0.95, -0.62], [0.4, -0.62], [2.3, -0.62], [2.75, -0.38], [2.7, -0.75], [2.4, -0.98], [0.5, -0.98], [0.35, -0.84], [-0.2, -0.84], [-0.3, -0.98]], -0.74, 0.74, 0.07);
    p.hullZ('armourDark', -0.1, [[-0.9, 1.1, 1.05], [-0.4, 1.35, 1.3], [0.7, 1.35, 1.12], [1.6, 1.5, 0.92], [2.3, 1.35, 0.74], [2.62, 0.95, 0.5]], 0.14);
    // Overlapping bands up the instep to a toe cap, as in the storyboard
    [0.42, 0.9, 1.36].forEach((z, i) => p.at([0, 0.5 - i * 0.1, z], [-Math.PI / 2 + 0.24, 0, 0], () => {
      p.prism('armour', [[-0.6 - i * 0.05, -0.2], [-0.54 - i * 0.05, 0.16], [0, 0.26], [0.54 + i * 0.05, 0.16], [0.6 + i * 0.05, -0.2], [0, -0.12]], -0.16, 0.12, 0.05);
      p.both(() => p.bolt(0.45, 0, 0.06));
    }));
    p.hullZ('armour', -0.12, [[1.78, 1.6, 0.98], [2.3, 1.48, 0.84], [2.74, 0.98, 0.52]], 0.14);
    p.at([0, 0.02, -0.72], [0, 0, 0], () => p.hullZ('armour', -0.1, [[-0.32, 1.0, 0.9], [0.14, 1.46, 1.05]], 0.1));
  });
}

type P = [number, number];
/** Where a side wall starts, at the front, and how it opens towards the seat. */
const WALL: V3 = [4.5, 0, -9.6];
const WALL_TURN = 0.27;

/** One side of the canopy, drawn as [towards the seat, up]. The roof end is torn off. */
function drawWall(p: HandPen): void {
  p.at([0, 0, 0], [0, WALL_TURN, 0], () => {
    // Heavy pillar and roof rail in one piece
    p.sidePrism('frame', [[-1.0, -3.4], [-1.0, 0.9], [8.6, 8.9], [8.6, 6.5], [0.5, 0.1], [0.5, -1.3], [9, -1.5], [9, -3.4]], 0, 1.7, 0.14);
    // Lit lip around the opening, then a plate along the rail
    p.sidePrism('armour', [[0.24, 0.24], [8.6, 6.9], [8.6, 6.46], [0.56, 0.08], [0.56, -1.26], [9, -1.46], [9, -1.8], [0.24, -1.56]], -0.16, 0.5, 0.06);
    p.sidePrism('armourDark', [[-0.5, 0.62], [3.9, 4.28], [4.2, 3.9], [-0.1, 0.4], [-0.1, -1.7], [-0.5, -1.7]], -0.12, 0.2, 0.05);
    p.sidePrism('armourDark', [[4.6, 4.86], [8.6, 8.1], [8.6, 7.4], [4.9, 4.45]], -0.12, 0.2, 0.05);
    // Backs of the pillar that face the pilot
    p.at([0.95, -0.55, 0.52], [0, 0, 0], () => {
      p.prism('armour', rect(0.5, 1.2, 0.1), -0.04, 0.1, 0.05);
      p.bolt(0, 0.36, 0.08); p.bolt(0, -0.36, 0.08);
    });
    // Shelf under the window, then the torn lining below it
    p.sidePrism('armour', [[-0.6, -1.75], [9, -2.0], [9, -2.55], [5.2, -2.7], [4.7, -2.4], [2.2, -2.5], [1.8, -2.9], [-0.6, -2.7]], -0.5, 0.1, 0.1);
    p.sidePrism('armourDark', [[-0.8, -2.8], [1.9, -3.1], [2.4, -2.7], [9, -2.9], [9, -9], [-0.8, -9]], -0.3, 0.6, 0.1);
    for (const [z, y] of [[0.6, -4.1], [3.0, -4.0]] as P[]) p.at([-0.3, y, z], [0, -Math.PI / 2, 0], () => {
      p.prism('armour', rect(1.7, 1.3, 0.25), 0, 0.16, 0.06);
      p.seam([[-0.6, 0.2], [0, 0.2], [0.25, -0.1], [0.6, -0.1]], 0.08, 0.17);
      p.bolt(-0.62, -0.42, 0.08);
    });
    p.hose('frame', [[-0.55, -2.5, 6], [-0.75, -2.9, 4], [-0.6, -3.3, 2.2], [-1.0, -3.0, 0.8], [-1.5, -2.3, 0.4]], 0.13, 14, 7);
    p.hose('frame', [[-0.3, 1.2, 1.4], [-0.7, 0.7, 1.7], [-0.7, 0.1, 1.5], [-0.95, -0.3, 1.7]], 0.08, 10, 6);
  });
}

/** The dash, burst open in the middle. Torn plates curl up around the hole. */
function drawDash(p: HandPen): void {
  p.prism('frame', [[-5.2, -7], [5.2, -7], [5.2, -1.5], [3.9, -1.15], [2.5, -1.0], [1.7, -1.3], [1.35, -1.95], [0.8, -1.6], [0.35, -2.4], [-0.3, -1.75], [-0.75, -2.0], [-1.5, -1.1], [-2.4, -1.25], [-3.6, -1.05], [-5.2, -1.6]], -1.4, 0, 0.08);
  p.at([0, -3.6, 0.0], [-0.12, 0, 0], () => {
    p.prism('armourDark', rect(3.1, 2.1, 0.2), -0.1, 0.24, 0.1);
    for (const [y, w, h] of [[0.5, 1.5, 0.62], [-0.48, 1.9, 0.7]]) p.prism('armour', rect(w, h, 0.08, 0, y), 0.18, 0.3, 0.04);
    p.ticks(-1.35, 0.3, 5, 0.42, 0.11, 0.1, 0.05);
  });
  const shard = (role: 'armour' | 'armourDark', at: V3, rot: V3, o: P[], bevel = 0.05) => p.at(at, rot, () => p.prism(role, o, -0.09, 0.09, bevel));
  // Each tooth is a dark sheet with a lit one curling off it
  shard('armourDark', [2.6, -1.3, 0.1], [0.25, 0, 0.1], [[-1.0, 0.0], [2.4, -0.4], [2.2, 0.35], [0.7, 0.75], [-0.6, 0.95], [-1.9, 1.75], [-1.3, 0.8]]);
  shard('armour', [2.9, -1.55, 0.35], [0.05, 0, -0.05], [[-1.5, 0.1], [2.2, -0.5], [2.1, 0.1], [0.8, 0.45], [-0.3, 0.5], [-1.4, 1.02], [-0.9, 0.42]]);
  shard('armourDark', [-2.6, -1.3, 0.1], [0.25, 0, -0.06], [[-2.4, -0.4], [0.9, 0.0], [0.7, 0.5], [1.9, 1.0], [0.6, 0.95], [0.85, 2.05], [-0.1, 0.95], [-1.2, 0.8], [-2.2, 0.35]]);
  shard('armour', [-2.8, -1.6, 0.35], [0.05, 0, 0.06], [[-2.2, -0.5], [1.2, 0.0], [1.0, 0.4], [2.2, 0.72], [0.4, 0.86], [-0.8, 0.5], [-2.1, 0.12]]);
  shard('armour', [1.2, -2.5, 0.3], [0.4, 0, 0.5], [[-0.4, -0.3], [0.5, -0.3], [0.2, 0.5], [0.1, 1.2], [-0.25, 0.4]], 0.04);
  shard('armour', [-1.0, -2.4, 0.3], [0.4, 0, -0.4], [[-0.4, -0.3], [0.4, -0.3], [0.2, 0.5], [-0.1, 0.95], [-0.3, 0.3]], 0.04);
  p.hose('frame', [[0.5, -3.0, 0.2], [0.7, -2.1, 0.7], [1.1, -1.6, 0.9], [1.0, -1.0, 0.7]], 0.08, 10, 6);
  p.hose('frame', [[-0.4, -3.0, 0.2], [-0.5, -2.2, 0.6], [-0.2, -1.7, 0.8]], 0.07, 10, 6);
}

const _z = new THREE.Vector3(), _y = new THREE.Vector3(), _x = new THREE.Vector3(), _m = new THREE.Matrix4();
function aim(bone: THREE.Object3D, forward: THREE.Vector3, up: THREE.Vector3): void {
  _z.copy(forward).normalize();
  _x.crossVectors(up, _z).normalize();
  _y.crossVectors(_z, _x);
  bone.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

/** Where a right leg is: hip, knee, ankle, toe direction and which way the laces face. */
interface LegPose { hip: V3; knee: V3; ankle: V3; toe: V3; laces: V3 }
/** Braced against the dash as the seat fires. */
const BRACED: LegPose = { hip: [2.3, -8.6, -1.2], knee: [3.5, -4.1, -6.3], ankle: [1.55, -4.0, -9.9], toe: [0.26, 1, -0.3], laces: [0.05, 0.25, 1] };
/** Hanging in the air, seen only by looking down. */
const HANGING: LegPose = { hip: [1.3, -8.4, 1.6], knee: [2.1, -13.2, -1.2], ankle: [2.0, -16.4, -3.6], toe: [0.3, -0.45, -1], laces: [0, 0.7, -0.7] };

const TEAR = 0.3; // seconds until the wreck lets go

/**
 * Boots and the torn cockpit for the launch, then legs that hang below for the rest of the
 * flight. Runs on its own clock from `start`.
 */
export class EjectView {
  readonly root = new THREE.Group();
  /** 1 at the blast, 0 when it has burnt out. Lights the scene from below. */
  blast = 0;
  private readonly fire = new THREE.Group();
  private readonly legs: Rig;
  private readonly wreck: Rig;
  private age = 99;
  private readonly hip = new THREE.Vector3();
  private readonly knee = new THREE.Vector3();
  private readonly ankle = new THREE.Vector3();
  private readonly toe = new THREE.Vector3();
  private readonly laces = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();

  constructor(leg: Partial<Record<string, InkMaterialOptions>> & { all: InkMaterialOptions }, colors: InkRampColors) {
    const legs = new Sketch();
    drawLeg(legs, 'R');
    drawLeg(legs, 'L');
    this.legs = new Rig(legs, leg);
    const wreck = new Sketch();
    for (const k of [1, -1]) s(wreck, k === 1 ? 'wallR' : 'wallL', [k * WALL[0], WALL[1], WALL[2]], k === -1, drawWall);
    s(wreck, 'dash', [0, 0.4, -10.4], false, drawDash);
    this.wreck = new Rig(wreck, {
      all: { ramp: 'hero', colors, patch: 0.3 }, armour: { value: -0.05, patch: 0.6 }, armourDark: { value: -0.14, patch: 0.3 }, frame: { value: -0.3 },
    });
    // The blast itself, coming through the hole in the dash
    const rnd = createSeededRandom(17), hot = new THREE.Mesh(star(15, 0.3, rnd), inkMaterial('glow', { color: 0xfff4d0, core: 1 }));
    const burst = new THREE.Mesh(star(19, 0.42, rnd), inkMaterial('glow', { color: 0xffb02e, core: 1 }));
    hot.scale.setScalar(0.62);
    hot.position.z = 0.3;
    for (const m of [burst, hot]) m.frustumCulled = false;
    this.fire.add(burst, hot);
    this.wreck.root.add(this.fire);
    this.root.add(this.legs.root, this.wreck.root);
    this.root.visible = false;
  }

  /** Prints the wreck in the inks of the titan being left. */
  paint(colors: InkRampColors): void {
    this.wreck.materials.forEach((m) => setInkRamp(m, colors));
  }

  start(): void {
    this.age = 0;
  }

  /** For loading: both halves showing at once. */
  reveal(): void {
    this.root.visible = this.legs.root.visible = this.wreck.root.visible = this.fire.visible = true;
  }

  /** `aloft` keeps the legs until the pilot lands. `pitch` is the view's, so they hang from the body. */
  update(dt: number, aloft: boolean, pitch: number, time: number): void {
    if (!aloft) this.age = 99;
    const t = this.age;
    this.age += dt;
    this.blast = Math.max(0, 1 - t / 0.95);
    const shake = 0.16 * Math.exp(-t * 3.2), fall = Math.max(0, t - TEAR);

    const { wreck } = this;
    wreck.root.visible = t < 0.95;
    if (wreck.root.visible) {
      const drop = 2.2 * fall + 24 * fall * fall, tumble = fall * fall;
      wreck.root.position.set(Math.sin(time * 71) * shake, Math.sin(time * 83) * shake - 0.6 * track(t, [[0, 0], [TEAR, 1]]), 0);
      for (const [name, k] of [['wallR', 1], ['wallL', -1]] as const) {
        const b = wreck.bone(name);
        b.position.set(k * (WALL[0] + 9 * tumble), WALL[1] - drop * (k > 0 ? 1 : 0.86), WALL[2] - 3 * fall);
        b.rotation.set(0.5 * tumble, 0, k * -1.5 * tumble * (k > 0 ? 1 : 1.3));
      }
      const dash = wreck.bone('dash');
      dash.position.set(0, 0.4 - drop * 1.15, -10.4 - 8 * fall);
      dash.rotation.set(-1.6 * tumble, 0, 0.5 * tumble);
      // Jumps to a new drawing twelve times a second, like the rest of the ink
      const size = track(t, [[0, 0.35], [0.07, 1.15], [0.2, 1], [0.38, 0]]), beat = Math.floor(time * 12);
      this.fire.visible = size > 0.1;
      this.fire.position.set(0, -0.7 - drop * 0.6, -15);
      this.fire.scale.setScalar(6.6 * size * (1 + 0.07 * Math.sin(beat * 2.4)));
      this.fire.rotation.z = beat * 1.9;
    }

    // Braced, then a kick free of the dash, then they swing down under the body
    const swing = track(t, [[0.36, 0], [0.92, 1]]), kick = track(t, [[0.26, 0], [0.4, 1], [0.7, 0]]);
    const { legs } = this;
    legs.root.visible = aloft && (swing < 1 || pitch < -0.3);
    this.root.visible = legs.root.visible || wreck.root.visible;
    if (!legs.root.visible) return;
    // Bodies hang from the world, not from the view
    legs.root.rotation.x = -pitch * swing;
    legs.root.position.set(Math.sin(time * 64) * shake * 0.6, Math.sin(time * 77) * shake * 0.6, 0);
    for (const k of [1, -1]) {
      const S = k > 0 ? 'R' : 'L', sway = Math.sin(time * 2.1 + k) * swing, pedal = kick * (k > 0 ? 1 : -0.55);
      const mix = (out: THREE.Vector3, a: V3, b: V3) => out.set(k * (a[0] + (b[0] - a[0]) * swing), a[1] + (b[1] - a[1]) * swing, a[2] + (b[2] - a[2]) * swing);
      mix(this.hip, BRACED.hip, HANGING.hip);
      mix(this.knee, BRACED.knee, HANGING.knee);
      mix(this.ankle, BRACED.ankle, HANGING.ankle);
      mix(this.toe, BRACED.toe, HANGING.toe);
      mix(this.laces, BRACED.laces, HANGING.laces);
      this.knee.y += pedal * 0.7;
      this.knee.z += sway * 0.7;
      this.ankle.y += pedal * 1.5 - kick * 0.6;
      this.ankle.z += pedal * -0.9 + sway * 1.5;
      this.ankle.x += k * kick * 0.5;
      const thigh = legs.bone(`${S}thigh`), knee = legs.bone(`${S}knee`), shin = legs.bone(`${S}shin`), boot = legs.bone(`${S}boot`);
      thigh.position.copy(this.knee);
      aim(thigh, this.dir.subVectors(this.hip, this.knee), this.laces);
      shin.position.copy(this.knee);
      this.dir.subVectors(this.ankle, this.knee).normalize();
      aim(shin, this.dir, this.laces);
      knee.position.copy(this.knee);
      knee.quaternion.copy(shin.quaternion);
      boot.position.copy(this.knee).addScaledVector(this.dir, SHIN + 0.3);
      aim(boot, this.toe, this.laces);
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.legs.dispose();
    this.wreck.dispose();
    for (const m of this.fire.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}

function s(sketch: Sketch, bone: string, at: V3, mirror: boolean, draw: (p: HandPen) => void): void {
  sketch.pen.on(sketch.bone(bone, null, at), mirror, () => draw(sketch.pen));
}
