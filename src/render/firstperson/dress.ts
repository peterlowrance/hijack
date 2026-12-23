import * as THREE from 'three';
import type { Element } from '../../game/core/vocab';
import { fxMaterial } from '../fx/material';
import { gemShape, Pool, quadShape, stripShape } from '../fx/pool';
import { Ribbon, ribbonFragment, ribbonVertex, Solid, solidFragment, solidVertex, Sprite, spriteFragment, spriteVertex } from '../fx/shaders';
import { ELEMENT_COLORS, setInkColor, type InkRampColors } from '../ink';
import { shared } from '../ink/material';
import type { Worn } from './worn';

/** The front of a weapon, in view space and decimetres: what an upgrade grows on. */
export interface Edge {
  /** Towards the grip, and the end shots come out of. */
  from: THREE.Vector3; to: THREE.Vector3;
  /** Half its thickness. */
  thick: number;
  /** Seen from below: things grow down from it. */
  hangs?: boolean;
}

/** What shows through the gaps of a weapon that carries an element: solid shadow, shade, middle, light. */
const INNER: Record<Element, InkRampColors> = {
  shock: [0x3a2c00, 0xe8b200, 0xffe21f, 0xfffbd0],
  fire: [0x5a1204, 0xff6a14, 0xffc93a, 0xfff8e0],
  frost: [0x0d3a5c, 0x2fa8dc, 0x9af0ff, 0xffffff],
  magnet: [0x1c0a4a, 0x5a2cc8, 0x9a5cff, 0xdcc6ff],
  overdrive: [0x3a3f52, 0xb4bccc, 0xf2f5fa, 0xffffff],
};
/** An element where it covers a lot at once, a flash or a blade's trail: fire burns hotter there, or orange sand swallows it. */
export const BLAZE: Record<Element, number> = { ...ELEMENT_COLORS, fire: 0xffae2b };
/** How much lighter those gaps are painted while something glows in them: at the first level, and more with each up to the third. */
const LIT = 0.12, BRIGHTER = 0.09;
const inks = Object.fromEntries(Object.entries(INNER).map(([e, colors]) => [e, {
  value: colors.map((c) => new THREE.Vector3(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255)),
}])) as Record<Element, { value: THREE.Vector3[] }>;

/** Lets an element glow through one lit material, and puts its own inks back afterwards. */
export class Tint {
  private on: Element | null = null;
  private lit = 0;
  constructor(private readonly material: THREE.ShaderMaterial) {
    const { uRamp, uValue } = material.uniforms, value = uValue.value as number, usual = material.onBeforeRender;
    // Some paint follows the biome just before it is drawn. That goes on underneath.
    material.onBeforeRender = (...args) => {
      const was = material.uniforms.uRamp;
      material.uniforms.uRamp = uRamp;
      usual.apply(material, args);
      if (this.on) material.uniforms.uRamp = inks[this.on];
      uValue.value = value + this.lit;
      if (was !== material.uniforms.uRamp) material.uniformsNeedUpdate = true;
    };
  }
  set(worn: Worn | undefined): void {
    this.on = worn?.element ?? null;
    this.lit = worn ? LIT + BRIGHTER * Math.min(2, worn.level - 1) : 0;
    this.material.uniformsNeedUpdate = true;
  }
}

/** Seconds before the clock starts again, and an age at which everything has long grown and nothing is near its end. */
const LAP = 1000, GROWN = 1000;
/** Drawings of a spark each second, and how many of them before it jumps somewhere else. */
const BEATS = 18, JUMP = 3;
/** Seconds for one field ring to fall in, one stroke to race along the barrel, and one mark to rise. */
const FALL = 0.9, RACE = 0.3, RISE = 0.7;

const a = new THREE.Vector3(), b = new THREE.Vector3(), along = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), d = new THREE.Vector3();
const frac = (v: number): number => v - Math.floor(v);
/** Always the same number for the same place, 0..1. */
const dice = (i: number, k = 0): number => frac(Math.sin(i * 12.9898 + k * 78.233 + 1.3) * 43758.5453);

/**
 * What your upgrades put on the weapon in front of you: flames, sparks, ice, field rings, racing strokes.
 * They are the shapes the same element has out in the world, held in place. One draw call for each kind of
 * shape, two at most.
 */
export class Dress {
  readonly group = new THREE.Group();
  /** Fewer flashes: sparks are redrawn four times a second instead of eighteen. */
  calm = false;
  private readonly marks: Pool;
  private readonly lines: Pool;
  private readonly ice: Pool;
  private readonly clock = { value: 0 };
  private readonly pools: Pool[];
  /** Entries of each pool in use, this frame and the last. */
  private readonly now = [0, 0, 0];
  private readonly before = [0, 0, 0];
  /** The weapon being dressed, and how many decimetres of it from the muzzle back. */
  private edge: Edge | null = null;
  private reach = 0;

  constructor() {
    const uniforms = {
      uTime: this.clock, uPixel: shared.pixel, uDotSize: shared.dotSize, uInk: shared.line, uScenery: shared.ramps.scenery, uGround: shared.ramps.ground,
      // Neither fog nor room for the eye: it is an arm's length away.
      uFogColor: shared.fogColor, uFog: { value: new THREE.Vector3(1e5, 1e6, 0) }, uRoom: { value: new THREE.Vector2() },
    };
    this.ice = new Pool('dress-ice', gemShape(), fxMaterial('fx-solid', solidVertex, solidFragment, uniforms), [64]);
    this.lines = new Pool('dress-lines', stripShape(14), fxMaterial('fx-ribbon', ribbonVertex, ribbonFragment, uniforms), [64]);
    this.marks = new Pool('dress-marks', quadShape(), fxMaterial('fx-sprite', spriteVertex, spriteFragment, uniforms), [64]);
    this.pools = [this.ice, this.lines, this.marks];
    for (const p of this.pools) this.group.add(p.mesh);
  }

  /** Everything is there for one hidden frame, so that the shaders get built while loading. */
  reveal(): void {
    for (const p of this.pools) p.mesh.visible = true;
  }

  update(dt: number, worn: readonly Worn[], edges: readonly Edge[]): void {
    this.clock.value = (this.clock.value + dt) % LAP;
    // Ice takes one of the two draw calls. Without it an element may use both.
    let both = true;
    for (const w of worn) if (w.element === 'frost') both = false;
    for (let e = 0; e < edges.length; e++) for (let i = 0; i < worn.length; i++) this.grow(edges[e], worn[i], both, e * 31 + i * 7);
    for (let k = 0; k < this.pools.length; k++) {
      const p = this.pools[k], used = this.now[k];
      for (let i = used; i < this.before[k]; i++) p.claim(0, -1e6, 0);
      p.rewind(0);
      p.flush(0);
      p.mesh.visible = used > 0;
      this.before[k] = used;
      this.now[k] = 0;
    }
  }

  /** A place on the weapon: `u` from the muzzle back, `angle` round it from the side you see to the top, `r` times its thickness from the middle. */
  private on(out: THREE.Vector3, u: number, angle: number, r: number): THREE.Vector3 {
    const { to, thick } = this.edge;
    return out.copy(to).addScaledVector(along, -u * this.reach).addScaledVector(side, Math.cos(angle) * r * thick).addScaledVector(up, Math.sin(angle) * r * thick);
  }

  private grow(e: Edge, { element, level }: Worn, both: boolean, salt: number): void {
    along.subVectors(e.to, e.from);
    const long = along.length(), { thick } = e, much = Math.min(4, level), { value: time } = this.clock, color = ELEMENT_COLORS[element];
    along.divideScalar(long);
    // On something upright, like a bow, they come towards you instead.
    if (Math.abs(along.y) > 0.8) up.set(0, 0, 1); else up.set(0, e.hangs ? -1 : 1, 0);
    up.addScaledVector(along, -along.dot(up)).normalize();
    side.crossVectors(along, up);
    // The side that faces the middle of the picture is the one you see.
    if (side.x * e.from.x > 0) side.negate();
    this.edge = e;
    // It starts at the muzzle and works its way back.
    this.reach = long * Math.min(1, 0.4 + 0.2 * much);

    if (element === 'fire') {
      const n = 2 + 2 * much;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.4) / n, k = dice(i, salt);
        // Short at the muzzle, so that nothing stands up into the aim point.
        this.mark(Sprite.lick, this.on(a, u, 0.35 + 1.5 * dice(i, salt + 1), 0.75), thick * (0.4 + 0.75 * u) * (0.65 + 0.15 * much) * (0.75 + 0.5 * k), color, k, -GROWN, 4 * GROWN, 0.42 + 0.3 * k);
      }
    } else if (element === 'shock') {
      const n = 1 + much, rate = this.calm ? 4 : BEATS, beat = Math.floor(time * rate);
      for (let i = 0; i < n; i++) {
        const jump = Math.floor((beat + i) / JUMP), u = dice(i + jump * 3, salt), angle = -0.5 + 2.4 * dice(i + jump * 5, salt + 1), way = dice(jump, i) > 0.5 ? 1 : -1;
        this.on(a, u, angle, 1.3);
        this.on(b, Math.min(1, Math.max(0, u + way * (0.45 + 0.3 * dice(jump, i + 9)))), angle + 0.9 * way, 1.4);
        this.line(Ribbon.bolt, a, b, thick * (0.13 + 0.025 * much), thick * 0.75, color, 3, dice(i, salt), time - (beat % 512) / BEATS, GROWN);
      }
      if (both) for (let i = 0; i < Math.min(3, much); i++) {
        const jump = Math.floor((beat + i * 2) / JUMP / 2);
        this.mark(Sprite.bolt, this.on(a, dice(jump, i + 20), 0.6 + 1.2 * dice(jump, i + 21), 1.5), thick * 0.62, color, dice(i, salt), time - (beat % 512) / BEATS, GROWN);
      }
    } else if (element === 'frost') {
      const n = 4 + 3 * much;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.3) / n, angle = -0.7 + 3 * dice(i, salt), tall = thick * (0.75 + 0.75 * dice(i, salt + 1)) * (0.65 + 0.17 * much) * (0.75 + 0.5 * u);
        this.on(a, u, angle, 0.7);
        d.copy(side).multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle)).addScaledVector(along, 0.5 * dice(i, salt + 2) - 0.45);
        const at0 = this.claim(0, -GROWN, 4 * GROWN);
        this.ice.fill(at0, a, d, color, Solid.crystal);
        this.ice.rest(at0, tall, tall * 0.26, 0, dice(i, salt + 3), 0, 0, 0, 1);
      }
    } else if (element === 'magnet') {
      const n = 1 + Math.min(3, much);
      for (let i = 0; i < n; i++) {
        const age = ((time / FALL + i / n) % 1) * FALL;
        this.mark(Sprite.ring, this.on(a, (i + 0.15) / n, 0, 0), thick * (1.45 + 0.13 * much), color, dice(i, salt), time - age, FALL / 0.625);
      }
      if (both) for (let i = 0; i < 2 * n; i++) {
        const w = i % 2 ? -1 : 1, bow = thick * (1 + 0.4 * Math.floor(i / 2));
        this.line(Ribbon.cable, this.on(a, 0, 0, 0.4), this.on(b, 1, 0, 0.4), thick * 0.075, -w * bow, color, 1.6, dice(i, salt), -GROWN, 4 * GROWN);
      }
    } else {
      const n = 2 + 2 * much;
      for (let i = 0; i < n; i++) {
        const angle = -0.6 + (3 * i) / n, age = frac(time / RACE + dice(i, salt)) * RACE;
        this.line(Ribbon.streak, this.on(a, 1, angle, 1.55), this.on(b, -0.12, angle, 1.55), thick * 0.17, this.reach * 0.7, color, 2.4, dice(i, salt), time - age, RACE);
      }
      if (both) for (let i = 0; i < Math.min(3, much); i++) {
        const age = frac(time / RISE + i * 0.29) * RISE;
        this.mark(Sprite.chevron, this.on(a, 0.3 + 0.3 * i, 1.4, 1.7), thick * 0.62, color, dice(i, salt), time - age, RISE);
      }
    }
  }

  private claim(pool: number, birth: number, life: number): number {
    this.now[pool]++;
    return this.pools[pool].claim(0, birth, life);
  }
  private mark(kind: number, at: THREE.Vector3, size: number, color: number, seed: number, birth: number, life: number, loop = 0): void {
    const i = this.claim(2, birth, life);
    this.marks.fill(i, at, ZERO, color, kind);
    this.marks.rest(i, size, 1, 0, seed, 0, 0, 0, loop);
  }
  private line(kind: number, from: THREE.Vector3, to: THREE.Vector3, width: number, bend: number, color: number, pixels: number, seed: number, birth: number, life: number): void {
    const i = this.claim(1, birth, life);
    this.lines.fill(i, from, to, color, kind);
    this.lines.rest(i, width, bend, pixels, seed, 0, 0, 0, 0);
  }

  dispose(): void {
    for (const p of this.pools) p.dispose();
    this.group.removeFromParent();
  }
}
const ZERO = new THREE.Vector3();

/** Recolours a light strip: off without an element. */
export const lightStrip = (material: THREE.ShaderMaterial, element: Element | null): void => setInkColor(material, element ? ELEMENT_COLORS[element] : 0x1a1a1a);
