import * as THREE from 'three';
import { inkCrackMaterial, inkMaterial, inkScreenMaterial, type InkMaterialOptions } from '../ink';
import { insetPoly, rect } from '../titan/pen';
import { arc, COCKPITS, windowShape, type CockpitId, type CockpitStyle } from './cockpit-styles';
import { crackGeometry, crackPane } from './cracks';
import type { Edge } from './dress';
import { MuzzleFlash } from './flash';
import { Rig, roundedPoly, Sketch, Spring, type HandPen, type V3 } from './rig';
import { TitanArm } from './titan-arm';
import type { Worn } from './worn';

/** What the cockpit shows. Plain data, read every frame. */
export interface CockpitInput {
  titan: CockpitId;
  /** View angles in radians, as in three.js. The frame drags behind them. */
  yaw: number;
  pitch: number;
  /** Hull left, 0..1. Cracks and alarms follow it. */
  hull: number;
  /** Weapon heat, dash and power readiness, 0..1. */
  heat: number;
  dash: number;
  power: number;
  /** Steering, -1..1, moves the sticks. */
  moveX: number;
  moveY: number;
  /** The hull is gone and it is about to blow. */
  doomed: boolean;
  /** Directions of the ult code as W, A, S and D. */
  code: string;
  /** How many keys are in, or -1 while the player is not typing. */
  typed: number;
  /** True for a moment after a wrong key. */
  wrong: boolean;
}

type P = [number, number];
/** The console between the sticks, tilted up at the player: all of its screen shows, whatever the pilot looks at. */
const PAD = { at: [0, -2.97, -7.3] as V3, tilt: -0.62, w: 4.1, h: 1.0 };
/** The crew's television, in the corner by the left stick. */
const TV = { at: [-5.45, -2.95, -7.35] as V3, turn: [-0.14, 0.42, 0.03] as V3, scale: 0.8 };
/** Decimetres. */
const SINKS = 0.1;
const Z = -9; // the windscreen, whose glass ends LIP behind it
const LIP = 0.8;
const SIDE_TURN = 0.92; // how far the side panels fold back, radians
const LAMPS: { at: V3; size: number }[] = [
  { at: [5.75, -3.55, -7.2], size: 1.25 }, // the big beacon
  { at: [5.25, -2.9, -7.9], size: 0.72 }, { at: [-3.9, -3.0, -8.0], size: 0.66 }, { at: [3.9, -3.0, -8.0], size: 0.66 },
  { at: [-4.08, -3.5, -7.3], size: 0.8 },
];
/** Hull and heat. */
const DIALS: V3[] = [[4.65, -3.4, -7.0], [6.6, -2.6, -7.1]];

/** In the folded-back panel's own plane, whose x starts at the pillar. */
function sideShape(w: CockpitStyle['window']): P[] {
  const lean = (w.top - w.bottom) * 0.62;
  return roundedPoly([[7.4, w.y0 + 0.1], [8.2, w.y1 - 0.5], [1.5 + lean, w.y1 - 0.2], [1.5, w.y0 + 0.2]], Math.min(w.round, 1.3));
}
const sideAt = (w: CockpitStyle['window']): V3 => [Math.max(w.bottom, 4.2) + 0.6, 0, Z + 0.3];

/** Rivets along an outline. */
function rivets(p: HandPen, line: readonly P[], z: number, gap: number, r: number): void {
  for (let i = 0; i < line.length; i++) {
    const [ax, ay] = line[i], [bx, by] = line[(i + 1) % line.length], l = Math.hypot(bx - ax, by - ay);
    const n = Math.floor(l / gap);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      p.at([ax + (bx - ax) * t, ay + (by - ay) * t, z], [Math.PI / 2, 0, 0], () => p.lathe('armourDark', [[r, 0], [r, r * 0.5], [r * 0.6, r * 0.9]], 7));
    }
  }
}

function drawCockpit(s: Sketch, style: CockpitStyle): void {
  const w = style.window, glass = windowShape(w), side = sideShape(w);
  s.bone('shell', null);
  s.bone('stickL', 'shell', [-3.2, -4.35, -7.3]);
  s.bone('stickR', 'shell', [3.2, -4.35, -7.3]);
  DIALS.forEach((at, i) => s.bone(`needle${i}`, 'shell', at, [-0.55, 0, 0]));

  s.on('shell', (p) => {
    // Windscreen: a lit lip, a black bulkhead that closes everything around it, a collar with rivets
    p.frame('armour', insetPoly(glass, -0.2), glass, Z - LIP, Z - 0.25, 0.07);
    p.frame('frame', roundedPoly([[w.bottom + 1.9, w.y0 - 1.4], [w.top + 1.9, w.y1 + 2.4], [-w.top - 1.9, w.y1 + 2.4], [-w.bottom - 1.9, w.y0 - 1.4]], 0.3, arc(w)), insetPoly(glass, -0.18), Z - 0.75, Z + 0.1, 0.1);
    p.frame('armourDark', insetPoly(glass, -0.9), insetPoly(glass, -0.42), Z - 0.3, Z + 0.24, 0.09);
    rivets(p, insetPoly(glass, -0.66), Z + 0.23, 1.2, 0.085);
    // Pillars: a raised rail with clamps
    p.both(() => {
      const dx = w.top - w.bottom, dy = w.y1 - w.y0, lean = -Math.atan2(dx, dy), len = Math.hypot(dx, dy);
      p.at([(w.top + w.bottom) / 2 + 1.35, (w.y0 + w.y1) / 2, Z + 0.5], [0, -0.3, lean], () => {
        p.box('frame', 1.0, len + 3.4, 1.1, [0, 0, 0], [0, 0, 0], 0.16);
        p.box('armourDark', 0.42, len + 2, 0.3, [-0.08, 0, 0.62], [0, 0, 0], 0.08);
        for (const y of [-0.34, 0.3]) {
          p.box('armour', 0.86, 0.5, 0.42, [-0.04, y * len, 0.66], [0, 0, 0], 0.09);
          p.at([-0.04, y * len, 0.87], [0, 0, 0], () => p.bolt(0, 0, 0.12));
        }
        p.hose('frame', [[0.62, -len * 0.6, 0.3], [0.7, -len * 0.2, 0.6], [0.6, len * 0.2, 0.5], [0.7, len * 0.65, 0.4]], 0.13, 10, 7);
      });
    });
    // Side panels fold back towards the seat
    p.both(() => p.at(sideAt(w), [0, -SIDE_TURN, 0], () => {
      if (style.sideWindows) {
        p.frame('armour', insetPoly(side, -0.18), side, -0.9, 0.0, 0.06);
        p.frame('frame', insetPoly(side, -1.6), insetPoly(side, -0.16), -0.8, 0.3, 0.14);
        rivets(p, insetPoly(side, -0.6), 0.29, 1.1, 0.085);
        p.box('frame', 4, 14, 0.8, [11.2, 1, -0.2], [0, 0, 0], 0.1);
      } else {
        p.box('frame', 14, 14, 0.6, [7, 1, -0.2], [0, 0, 0], 0.1);
        for (const y of [-1.4, 0.7, 2.8]) p.at([3.6, y, 0.12], [0, 0, 0], () => {
          p.prism('armourDark', rect(3.4, 1.7, 0.25), 0, 0.22, 0.08);
          p.at([0, 0, 0.23], [0, 0, 0], () => { p.seam([[-1.3, 0.3], [0.2, 0.3], [0.6, -0.1], [1.3, -0.1]], 0.07, 0.01); p.bolt(-1.4, -0.6, 0.1); p.bolt(1.4, 0.6, 0.1); });
        });
        p.hose('armourDark', [[1.5, 0.2, 0.0], [1.3, 0.9, 0.6], [1.5, 2.6, 0.6], [1.3, 6, 0.3]], 0.2, 12, 8);
        p.hose('frame', [[6.4, -4, 0.5], [5.9, -0.4, 0.8], [6.2, 2, 0.7], [5.5, 6, 0.4]], 0.16, 12, 8);
      }
    }));
    // Roof and everything above the frame
    p.box('frame', 26, 5, 9, [0, w.y1 + 4.0, -6.2], [0.12, 0, 0], 0.2);
    p.box('armourDark', w.top * 1.5, 0.7, 0.8, [0, w.y1 + 1.35, Z + 0.7], [0.3, 0, 0], 0.12);
    p.both(() => p.box('frame', 6, 3.4, 1.2, [w.top + 2.2, w.y1 + 1.9, Z - 0.3], [0, 0, 0], 0.1));
    // Struts
    const post = (x0: number, y0: number, x1: number, y1: number, t: number) => {
      const l = Math.hypot(x1 - x0, y1 - y0);
      p.at([(x0 + x1) / 2, (y0 + y1) / 2, Z - 0.5], [0, 0, -Math.atan2(x1 - x0, y1 - y0)], () => {
        p.box('frame', t, l, 0.7, [0, 0, 0], [0, 0, 0], 0.08);
        p.box('armour', t * 0.4, l, 0.16, [0, 0, 0.4], [0, 0, 0], 0.04);
      });
    };
    if (style.bars === 'post') post(0, w.y1 - 0.7, 0, w.y1 + 0.4, 0.5);
    if (style.bars === 'brow') { post(-w.top, w.y1 - 0.8, w.top, w.y1 - 0.8, 0.28); p.both(() => post(w.top * 0.45, w.y1 - 0.8, w.top * 0.45, w.y1 + 0.4, 0.26)); }
    if (style.bars === 'cross') p.both(() => post(w.bottom * 0.78, w.y0 - 0.3, w.top * 0.84, w.y1 + 0.3, 0.36));
    if (style.bars === 'ribs') p.both(() => { post(w.bottom + 0.3, w.y0 + 1.3, w.bottom * 0.78, w.y0 - 0.3, 0.36); post(w.top + 0.3, w.y1 - 1.5, w.top * 0.72, w.y1 + 0.3, 0.36); });
    if (style.bars === 'clamps') for (let i = 1; i < glass.length; i += 3) {
      // A furnace door is dogged shut all round
      const [x, y] = glass[i], mid = (w.y0 + w.y1) / 2, turn = Math.atan2((y - mid) * 2.6, x);
      if (y < w.y0 + 1.4) continue; // the dash is in the way
      p.at([x, y, Z - 0.2], [0, 0, turn], () => { p.box('armour', 1.0, 0.5, 0.36, [0.22, 0, 0.1], [0, 0, 0], 0.08); p.at([0.4, 0, 0.28], [0, 0, 0], () => p.bolt(0, 0, 0.13)); });
    }

    // Dash: a sloping deck with a raised console in the middle
    p.sidePrism('frame', [[Z + 0.05, w.y0 - 0.25], [-8.3, w.y0 - 0.35], [-6.5, w.y0 - 1.75], [-5.5, -7], [Z, -7]], -9, 9, 0.12);
    p.box('armourDark', w.bottom * 2.3, 0.3, 0.5, [0, w.y0 - 0.32, -8.55], [0.2, 0, 0], 0.08);
    p.at(PAD.at, [PAD.tilt, 0, 0], () => {
      p.prism('armourDark', roundedPoly([[2.7, -1.3], [2.5, 0.8], [-2.5, 0.8], [-2.7, -1.3]], 0.2, 1), -1.2, 0.2, 0.12);
      p.prism('armour', roundedPoly([[2.5, -1.1], [2.36, 0.68], [-2.36, 0.68], [-2.5, -1.1]], 0.16, 1), 0.12, 0.34, 0.07);
      p.frame('frame', rect(PAD.w + 0.34, PAD.h + 0.26, 0.12, 0, 0), rect(PAD.w, PAD.h, 0.06, 0, 0), 0.2, 0.52, 0.05);
      p.at([0, 0, 0.34], [0, 0, 0], () => { p.both(() => p.bolt(2.3, -0.88, 0.08)); p.ticks(-1.9, -0.98, 7, 0.24, 0.1, 0.08, 0.04); });
    });
    // Television for the crew, on a bracket by the left stick
    p.at(TV.at, TV.turn, () => {
      p.prism('frame', roundedPoly([[1.35, -1.2], [1.3, 1.2], [-1.3, 1.2], [-1.35, -1.2]], 0.3, 2), -1.5, 0.1, 0.14);
      p.frame('armour', roundedPoly([[1.38, -1.24], [1.34, 1.24], [-1.34, 1.24], [-1.38, -1.24]], 0.32, 3), roundedPoly([[1.02, -0.86], [1.02, 0.98], [-1.02, 0.98], [-1.02, -0.86]], 0.22, 3), -0.1, 0.32, 0.09);
      p.at([0, -1.05, 0.3], [0, 0, 0], () => { for (const x of [-0.7, -0.4]) p.at([x, 0, 0], [Math.PI / 2, 0, 0], () => p.cyl('frame', 0.1, 0, 0.14, 8, 0.03)); for (let i = 0; i < 5; i++) p.seam([[0.1 + i * 0.16, -0.07], [0.1 + i * 0.16, 0.07]], 0.05, 0.03); });
      p.box('frame', 0.7, 1.6, 0.7, [0, -1.9, -0.6], [0, 0, 0], 0.1);
    }, TV.scale);
    // Dials
    DIALS.forEach((at) => p.at(at, [-0.55, -0.2, 0], () => {
      p.at([0, 0, 0], [Math.PI / 2, 0, 0], () => {
        p.lathe('armourDark', [[0.62, -0.5], [0.62, 0.08], [0.54, 0.14], [0.44, 0.14], [0.42, 0]], 16, false, 'end');
        p.lathe('frame', [[0.44, 0.01], [0, 0.015]], 14);
      });
      for (let i = 0; i < 7; i++) { const a = -2.2 + i * 0.73; p.at([0, 0, 0.03], [0, 0, a], () => p.decal('armour', rect(0.05, 0.13, 0, 0, 0.34), 0.01)); }
    }));
    // Sockets for the lamps, switches, grilles, loose cables
    for (const { at, size } of LAMPS) p.at([at[0], at[1] - 0.02, at[2]], [-0.25, 0, 0], () => p.lathe('armourDark', [[0.44 * size, -0.5 * size], [0.44 * size, 0], [0.36 * size, 0.06 * size]], 14));
    p.both(() => {
      p.at([3.9, -4.15, -6.7], [-0.62, 0, 0], () => { for (let i = 0; i < 4; i++) { p.box('armourDark', 0.2, 0.3, 0.2, [i * 0.3, 0, 0.1], [0, 0, 0], 0.03); p.box('armour', 0.09, 0.2, 0.09, [i * 0.3, 0.06, 0.26], [i % 2 ? 0.5 : -0.5, 0, 0], 0.02); } });
      p.hose('frame', [[7.6, -5, -6.8], [7.2, -2.6, -7.0], [8.2, 0.5, -6.8], [7.8, 5, -6.5]], 0.2, 12, 8);
    });
    // Wiper, parked along the sill
    const sill = w.y0 + 0.16;
    p.hose('frame', [[w.bottom * 0.3, w.y0 - 0.3, Z + 0.15], [w.bottom * 0.4, sill, Z - 0.1], [w.bottom * 0.86, sill + 0.1, Z - 0.1]], 0.07, 8, 5);
  });
  for (const bone of ['stickL', 'stickR']) s.on(bone, (p) => {
    p.lathe('frame', [[0.6, -0.4], [0.52, 0.1], [0.42, 0.18], [0.46, 0.3], [0.32, 0.42], [0.35, 0.52], [0.2, 0.62]], 12);
    p.lathe('armourDark', [[0.15, 0.5], [0.13, 1.3]], 10);
    p.at([0, 1.62, 0], [0, 0, 0], () => p.lathe('frame', [[0.12, -0.42], [0.36, -0.22], [0.42, 0.02], [0.34, 0.25], [0.18, 0.37], [0, 0.4]], 14));
    p.at([0, 1.95, 0.12], [0.5, 0, 0], () => p.cyl('armour', 0.13, 0, 0.12, 10, 0.03));
  });
  DIALS.forEach((_, i) => s.on(`needle${i}`, (p) => { p.decal('glow', [[-0.035, -0.1], [0.035, -0.1], [0.012, 0.38], [-0.012, 0.38]], 0.09); p.at([0, 0, 0.06], [Math.PI / 2, 0, 0], () => p.cyl('armourDark', 0.07, 0, 0.06, 8, 0.01)); }));
}

/** Blocks in the hull bar, and the share of it under which the bar blinks. */
const BLOCKS = 12, LOW = 0.35;
/** Left edge of the arrows and of the hull bar, and the line between them. Pixels. */
const LEFT = 172, RULE = 110;
/** "EJECT CODE" and its arrows, and under it what is left of the hull. Brightness is all that counts; the screen shader adds the colour. */
class CodePad {
  readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private drawn = '';

  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = 656;
    canvas.height = 160;
    this.ctx = canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.LinearFilter;
  }

  show(code: string, typed: number, wrong: boolean, hull: number, blink: boolean): void {
    const full = Math.ceil(hull * BLOCKS), dim = hull < LOW && blink, key = `${code}/${typed}/${wrong}/${full}/${dim}`;
    if (key === this.drawn) return;
    this.drawn = key;
    const { ctx } = this, { width: W, height: H } = ctx.canvas, typing = typed >= 0;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    const word = (text: string, y: number, size: number) => { ctx.font = `${size}px 'HIJACK Cut', sans-serif`; ctx.fillText(text, 14, y, LEFT - 30); };
    ctx.fillStyle = dim ? '#606060' : '#e0e0e0';
    word('HULL', 150, 42);
    for (let i = 0, w = (W - LEFT - 12) / BLOCKS; i < BLOCKS; i++) {
      ctx.fillStyle = i < full ? (dim ? '#606060' : '#e0e0e0') : '#303030';
      ctx.fillRect(LEFT + i * w, RULE + 9, w - 5, 32);
    }
    if (wrong) { ctx.fillStyle = '#b0b0b0'; ctx.fillRect(0, 0, W, RULE); }
    ctx.fillStyle = wrong ? '#000' : '#e0e0e0';
    word('EJECT', 49, 52);
    word('CODE', 99, 52);
    const cell = Math.min(116, (W - LEFT - 8) / Math.max(1, code.length));
    for (let i = 0; i < code.length; i++) {
      const x = LEFT + cell * (i + 0.5), done = i < typed, next = typing && i === typed;
      ctx.fillStyle = wrong ? '#000' : done ? '#fff' : next ? '#a8a8a8' : typing ? '#606060' : '#8c8c8c';
      if (next) ctx.fillRect(x - cell * 0.4, RULE - 9, cell * 0.8, 8);
      ctx.save();
      ctx.translate(x, RULE / 2 - 3);
      ctx.rotate({ W: 0, D: Math.PI / 2, S: Math.PI, A: -Math.PI / 2 }[code[i]] ?? 0);
      const s = Math.min(cell, 104) * 0.43;
      ctx.beginPath();
      for (const [px, py] of [[0, -1], [0.92, 0.02], [0.36, 0.02], [0.36, 0.92], [-0.36, 0.92], [-0.36, 0.02], [-0.92, 0.02]]) ctx.lineTo(px * s, py * s);
      ctx.fill();
      ctx.restore();
    }
    this.texture.needsUpdate = true;
  }
}

/** Dim static, so an empty screen does not beg for attention. */
const DEAD_AIR = 0x3f565c;
const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
black.needsUpdate = true;

/** One titan's interior. Built once per type and kept. */
class Interior {
  readonly root = new THREE.Group();
  readonly rig: Rig;
  readonly crack = inkCrackMaterial();
  readonly arms: Partial<Record<'L' | 'R', TitanArm>> = {};
  readonly code: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly glass: THREE.Mesh;

  constructor(readonly id: CockpitId, codePad: THREE.Texture, readonly outside: THREE.Group) {
    const style: CockpitStyle = COCKPITS[id];
    const sketch = new Sketch();
    drawCockpit(sketch, style);
    const all: InkMaterialOptions = { colors: style.colors, fog: 0, patch: 0.3 };
    this.rig = new Rig(sketch, {
      all, armour: { value: -0.04, patch: 0.75 }, armourDark: { value: -0.14, patch: 0.4 }, frame: { value: -0.2, patch: 0.12 }, glow: { color: style.display, core: 1 },
    });
    const w = style.window, panes = [{ ...crackPane(windowShape(w), 11, 11 + id.length * 7, 0), place: new THREE.Matrix4().makeTranslation(0, 0, Z - 0.7) }];
    if (style.sideWindows) {
      const turn = new THREE.Matrix4().makeRotationY(-SIDE_TURN).setPosition(...sideAt(w)), mirror = new THREE.Matrix4().makeScale(-1, 1, 1);
      panes.push({ ...crackPane(sideShape(w), 4, 31, -0.5), place: turn }, { ...crackPane(sideShape(w), 4, 47, -0.5), place: mirror.multiply(turn) });
    }
    this.glass = new THREE.Mesh(crackGeometry(panes), this.crack);
    this.glass.frustumCulled = false;
    this.code = new THREE.Mesh(new THREE.PlaneGeometry(PAD.w + 0.04, PAD.h + 0.02), inkScreenMaterial({ map: codePad, color: style.display, lines: 28 }));
    // Never tears or flickers, least of all in a dying titan: these words and arrows have to be read at a glance
    this.code.material.uniforms.uSignal.value = 1.1;
    this.code.position.set(...PAD.at);
    this.code.rotation.x = PAD.tilt;
    this.code.translateZ(0.42);
    this.root.add(this.rig.root, this.glass, this.code);
    for (const [side, at] of [['R', style.right], ['L', style.left]] as const) {
      if (!at) continue;
      this.arms[side] = new TitanArm(id, side, at);
      outside.add(this.arms[side].root, this.arms[side].loose);
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.rig.dispose();
    this.glass.geometry.dispose();
    this.crack.dispose();
    this.code.geometry.dispose();
    this.code.material.dispose();
    this.arms.L?.dispose();
    this.arms.R?.dispose();
  }
}

const RED = new THREE.Color(0xff2a14), AMBER = new THREE.Color(0xffa21f), OFF = new THREE.Color(0x4a0f0c);
const clampLag = (v: number, m: number) => THREE.MathUtils.clamp(v, -m, m);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The titan seat: frame, dash, glass, crew screen and the weapons outside. In decimetres, view space. */
export class Cockpit {
  readonly root = new THREE.Group();
  readonly flash = new MuzzleFlash();
  /** Hang a torn-off boss arm here: 'L' and 'R' sit where a titan's own arms do. One unit is a decimetre. */
  readonly mounts = { L: new THREE.Group(), R: new THREE.Group() };
  /** 0..1 red wash for the light inside. */
  alarm = 0;
  private readonly frame = new THREE.Group();
  private readonly interiors = new Map<CockpitId, Interior>();
  private readonly pad = new CodePad();
  private readonly tv: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly lamps: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private now: Interior | null = null;
  private time = 0;
  private yaw = NaN;
  private pitch = 0;
  private lagX = 0;
  private lagY = 0;
  private live = false;
  private signal = 0;
  private lastBarrel: 'L' | 'R' = 'L';
  private readonly jolt = new Spring(19, 0.32);
  private readonly side = new Spring(15, 0.3);
  private readonly steerX = new Spring(14, 0.8);
  private readonly steerY = new Spring(14, 0.8);
  private readonly needles = [new Spring(11, 0.45), new Spring(11, 0.45)];
  private readonly tint = new THREE.Color();

  constructor() {
    this.tv = new THREE.Mesh(new THREE.PlaneGeometry(2.06, 1.86), inkScreenMaterial({ map: black, color: DEAD_AIR, lines: 46 }));
    this.tv.position.set(...TV.at);
    this.tv.rotation.set(...TV.turn);
    this.tv.scale.setScalar(TV.scale);
    this.tv.translateZ(0.13 * TV.scale);
    this.tv.translateY(0.06 * TV.scale);
    const sketch = new Sketch();
    sketch.bone('dome', null);
    sketch.on('dome', (p) => {
      p.lathe('glow', [[0.36, 0], [0.36, 0.42], [0.3, 0.6], [0.16, 0.7], [0, 0.72]], 14);
    });
    const bucket = sketch.pen.nodes.get('dome').get('glow');
    const dome = new THREE.BufferGeometry()
      .setAttribute('position', new THREE.Float32BufferAttribute(bucket.p, 3))
      .setAttribute('normal', new THREE.Float32BufferAttribute(bucket.n, 3));
    this.lamps = new THREE.InstancedMesh(dome, inkMaterial('glow', { core: 0.86 }), LAMPS.length);
    this.lamps.frustumCulled = false;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.25);
    LAMPS.forEach(({ at, size }, i) => {
      this.lamps.setMatrixAt(i, m.compose(new THREE.Vector3(...at), q, new THREE.Vector3(size, size, size)));
      this.lamps.setColorAt(i, OFF);
    });
    this.frame.add(this.tv, this.lamps);
    this.root.add(this.frame, this.mounts.L, this.mounts.R, this.flash.root);
    this.mounts.L.position.set(-22.5, 3.5, -22);
    this.mounts.R.position.set(22.5, 3.5, -22);
  }

  /** Builds a titan's interior ahead of time, so stealing one does not cost a frame. */
  prepare(id: CockpitId): Interior {
    let i = this.interiors.get(id);
    if (!i) {
      const outside = new THREE.Group();
      this.interiors.set(id, (i = new Interior(id, this.pad.texture, outside)));
      this.frame.add(i.root);
      this.root.add(outside);
      i.root.visible = outside.visible = false;
    }
    return i;
  }

  /** Shows every interior until the next update, so one hidden frame can load them all onto the GPU. */
  reveal(): void {
    this.root.visible = true;
    this.interiors.forEach((i) => (i.root.visible = i.outside.visible = true));
    this.now = null;
  }

  /** What your upgrades for titan weapons do to the arms of every titan. */
  wear(worn: readonly Worn[]): void {
    this.interiors.forEach((i) => { i.arms.L?.wear(worn[0]); i.arms.R?.wear(worn[0]); });
  }

  /** The weapons outside the glass that upgrades grow on. */
  barrels(): readonly Edge[] {
    const { edges, now } = this;
    edges.length = 0;
    if (now) {
      const { L, R } = now.arms, at = now.outside.position, r = R?.barrel(at), l = L?.barrel(at);
      if (r) edges.push(r);
      if (l) edges.push(l);
    }
    return edges;
  }
  private readonly edges: Edge[] = [];

  get style(): CockpitStyle {
    return COCKPITS[this.now?.id ?? 'minigun'];
  }

  /** Puts a crew member on the dash screen, or hangs up with null. Video textures work as they are. */
  broadcast(picture: THREE.Texture | null, color: THREE.ColorRepresentation = DEAD_AIR): void {
    const u = this.tv.material.uniforms;
    this.live = picture !== null;
    this.signal = Math.min(this.signal, 0.15);
    u.uMap.value = picture ?? black;
    this.tint.set(color).getRGB(this.tint, THREE.SRGBColorSpace);
    u.uColor.value.set(this.tint.r, this.tint.g, this.tint.b);
  }

  /** One shot from the titan's weapon. Twin weapons take turns. */
  fire(strength = 1): void {
    const arms = this.now?.arms;
    if (!arms) return;
    this.lastBarrel = arms.L && (this.lastBarrel === 'R' || !arms.R) && this.now.id !== 'bulwark' ? 'L' : 'R';
    const arm = arms[this.lastBarrel];
    arm?.fire();
    if (arm?.blade) {
      this.side.v -= 2.4 * strength; // the body turns into the cut
      return;
    }
    this.flash.pop(8 * strength);
    this.jolt.v += 0.9 * strength;
  }

  /** The floor hits the ground and the pilot sinks into the seat, so the dash comes up: a landing (1.4) or a stomp (2). */
  drop(strength: number): void {
    this.jolt.v += 9 * strength;
  }

  /** Shoves the whole cockpit: a footstep (about 0.3) or a hit (1). */
  knock(strength: number, sideways = 0): void {
    this.jolt.v -= 5 * strength;
    this.side.v += 4 * sideways * strength;
  }

  /** Muzzle in view space, decimetres. */
  muzzle(out: THREE.Vector3): THREE.Vector3 {
    const arms = this.now?.arms, arm = arms?.[this.lastBarrel] ?? arms?.R;
    if (!arm) return out.set(12, -8, -40);
    arm.root.updateMatrix();
    return out.copy(arm.muzzle).applyMatrix4(arm.root.matrix);
  }

  update(dt: number, i: CockpitInput): void {
    if (this.now?.id !== i.titan) {
      this.now = this.prepare(i.titan);
      this.interiors.forEach((n) => (n.root.visible = n.outside.visible = n === this.now));
      this.yaw = NaN;
    }
    const { now } = this;
    this.time += dt;
    // The frame follows the view like something that weighs tonnes. The view itself never waits.
    if (Number.isNaN(this.yaw)) {
      this.yaw = i.yaw;
      this.pitch = i.pitch;
    }
    const follow = 1 - Math.exp(-dt * 7.5);
    this.lagX = clampLag(this.lagX - wrap(i.yaw - this.yaw), 0.6);
    this.lagY = clampLag(this.lagY - (i.pitch - this.pitch), 0.6);
    this.yaw = i.yaw;
    this.pitch = i.pitch;
    this.lagX -= this.lagX * follow;
    this.lagY -= this.lagY * follow;
    const jolt = this.jolt.step(0, dt), side = this.side.step(0, dt);
    const danger = i.doomed ? 1 : THREE.MathUtils.clamp((0.5 - i.hull) / 0.4, 0, 1);
    const rattle = danger * 0.02 + (i.doomed ? 0.03 : 0);
    const ax = 0.09 * Math.tanh(this.lagX / 0.2), ay = 0.06 * Math.tanh(this.lagY / 0.2);
    this.frame.position.set(side * 0.6 + Math.sin(this.time * 67) * rattle, jolt * 0.7 + Math.sin(this.time * 53) * rattle, 0);
    this.frame.rotation.set(ay + jolt * 0.012, ax, -ax * 0.25 + side * 0.05, 'YXZ');
    // The hull bar at the foot of the dash has words right under it: whatever shakes, it sinks no further than this.
    const sunk = -(this.frame.position.y - this.frame.rotation.x * PAD.at[2]);
    if (sunk > 0) this.frame.position.y += sunk - SINKS * Math.tanh(sunk / SINKS);
    now.arms.L?.update(dt, ax * 1.9, ay * 1.9 + jolt * 0.02);
    now.arms.R?.update(dt, ax * 1.9, ay * 1.9 + jolt * 0.02);
    now.outside.position.copy(this.frame.position);

    now.crack.uniforms.uDamage.value = i.doomed ? 1 : 1 - i.hull;
    const sx = this.steerX.step(i.moveX, dt), sy = this.steerY.step(i.moveY, dt);
    for (const name of ['stickL', 'stickR']) now.rig.bone(name).rotation.set(-0.12 - sy * 0.26, 0, -sx * 0.24);
    const levels = [i.hull, i.heat];
    for (let n = 0; n < levels.length; n++) {
      const shake = n === 0 ? danger * 0.12 * Math.sin(this.time * 41) : 0;
      now.rig.bone(`needle${n}`).rotation.z = 2.1 - 4.2 * this.needles[n].step(levels[n], dt) + shake;
    }

    // Lamps: the beacon turns with damage, the small ones report heat, dash, power and hull
    const blink = (hz: number, on = 0.5) => (this.time * hz) % 1 < on;
    const lamp = (n: number, on: boolean, c: THREE.Color) => this.lamps.setColorAt(n, on ? c : OFF);
    lamp(0, danger > 0 && blink(1.2 + danger * 2.6, 0.55), danger > 0.6 ? RED : AMBER);
    lamp(1, i.heat > 0.75 && blink(5), RED);
    lamp(2, i.power >= 1, AMBER);
    lamp(3, i.dash >= 1, AMBER);
    lamp(4, danger > 0.3 && !blink(1.2 + danger * 2.6, 0.55), RED);
    this.lamps.instanceColor.needsUpdate = true;
    this.alarm = danger > 0.25 && blink(1.2 + danger * 2.6, 0.55) ? danger : 0;

    // Screens
    this.signal += ((this.live ? 1 : 0) - this.signal) * (1 - Math.exp(-dt * 7));
    this.tv.material.uniforms.uSignal.value = this.live && (!i.doomed || !blink(3, 0.25)) ? this.signal : this.signal * 0.4;
    this.pad.show(i.code, i.typed, i.wrong, i.hull, blink(2.5));

    this.muzzle(this.flash.root.position);
    this.flash.update(dt);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.interiors.forEach((i) => i.dispose());
    this.pad.texture.dispose();
    this.tv.geometry.dispose();
    this.tv.material.dispose();
    this.lamps.geometry.dispose();
    this.lamps.material.dispose();
    this.lamps.dispose();
    this.flash.dispose();
  }
}
