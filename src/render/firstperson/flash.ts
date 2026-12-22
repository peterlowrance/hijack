import * as THREE from 'three';
import { createSeededRandom } from '../../game/random';
import { inkMaterial, setInkColor } from '../ink';

const LIFE = 0.075;

export function star(points: number, inner: number, rnd: () => number): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : 0.75 + rnd() * 0.75, a = (i / points) * Math.PI;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ShapeGeometry(s);
}

/** Seconds between two drawings of a charge, like hand animation. */
const REDRAW = 0.06;

/** Two flat paper stars that flip to a new angle with every shot. */
export class MuzzleFlash {
  readonly root = new THREE.Group();
  /** 1 at the shot, 0 when out. Drives the flash of light. */
  heat = 0;
  readonly color = new THREE.Color(0xff8a3a);
  /** 0..1: a weapon filling up. Grows and crackles for as long as it is set. */
  charge = 0;
  /** Fewer flashes, please: smaller ones, and hardly any light from them. */
  calm = false;
  private redraw = 0;
  private readonly rnd = createSeededRandom(91);
  private readonly outer: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly inner: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private size = 1;

  constructor() {
    this.outer = new THREE.Mesh(star(11, 0.42, this.rnd), inkMaterial('glow', { color: 0xff8a3a, core: 1, side: THREE.DoubleSide }));
    this.inner = new THREE.Mesh(star(9, 0.4, this.rnd), inkMaterial('glow', { color: 0xfff4d0, core: 1, side: THREE.DoubleSide }));
    this.inner.position.z = 0.12;
    this.outer.frustumCulled = this.inner.frustumCulled = false;
    this.root.add(this.outer, this.inner);
    this.root.visible = false;
  }

  setColor(c: THREE.ColorRepresentation): void {
    this.color.set(c);
    setInkColor(this.outer.material, c);
  }

  pop(size: number): void {
    this.heat = 1;
    this.size = size * (0.85 + this.rnd() * 0.3) * (this.calm ? 0.6 : 1);
    this.outer.rotation.z = this.rnd() * 6.28;
    this.inner.rotation.z = this.rnd() * 6.28;
  }

  update(dt: number): void {
    this.root.visible = this.heat > 0 || this.charge > 0;
    if (!this.heat) {
      if (this.charge > 0) this.fill(dt);
      return;
    }
    const s = this.size * (0.75 + 0.45 * (1 - this.heat));
    this.outer.scale.setScalar(s * 1.25);
    this.inner.scale.setScalar(s * 0.75 * (0.4 + 0.6 * this.heat));
    this.heat = Math.max(0, this.heat - dt / LIFE);
  }

  private fill(dt: number): void {
    if ((this.redraw -= dt) > 0) return;
    this.redraw = REDRAW;
    const s = (1.2 + 5.5 * this.charge) * (0.8 + this.rnd() * 0.4) * (this.calm ? 0.7 : 1);
    this.outer.scale.setScalar(s);
    this.inner.scale.setScalar(s * 0.7);
    this.outer.rotation.z = this.rnd() * 6.28;
    this.inner.rotation.z = this.rnd() * 6.28;
  }

  dispose(): void {
    for (const m of [this.outer, this.inner]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
