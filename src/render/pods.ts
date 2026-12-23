// Drop pods, from a light in the sky to four doors lying in the dirt. A red beam
// marks the spot, the pod comes down on its own fire, stands there for a breath,
// and blows open. For an elite titan the beam and the pod are gold. Who is inside is up to director/arrivals.ts.
import * as THREE from 'three';
import type { SimEvent } from '../game/core/events';
import type { WorldView } from '../game/core/world';
import { FX_COLORS, type Fx } from './fx';
import { inkMaterial, type InkRampColors } from './ink';
import { GOLD, GOLD_LIGHT } from './titan';
import { clamp01, floorUnder, type Frame, type ViewPart } from './part';

const MOST = 12, SIDES = 4;
const BEAM = 0xff3a1c, SKY = 90;
/** Seconds after landing that the doors go, how long they take to fall, and how long they lie there. */
const DOORS = 0.28, FALLS = 0.26, LIES = 7, SINKS = 1;
/** How far the doors open, a little past flat, so that they rest on the ground by their rims. */
const FLAT = 1.72;
/** Half its width and its height in metres. It has to hide everybody until it opens. */
const SIZE = { squad: { wide: 2.2, high: 3.4 }, titan: { wide: 3.1, high: 7 } } as const;
/** The last this many seconds it brakes on its engines. */
const BRAKES = 0.7;

interface Pod { x: number; y: number; z: number; from: number; lands: number; wide: number; high: number; turn: number; was: number; landed: boolean; open: boolean; elite: boolean }

/** Metres above the ground with this many seconds to go: fast far up, slower at the end, so that you see it come. */
const height = (left: number): number => 11 * left + 25 * left * left;
const UP = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), r = new THREE.Vector3(), d = new THREE.Vector3();
const m = new THREE.Matrix4(), step = new THREE.Matrix4();

/** One of the four sides, one metre wide and high, hinged at its foot, which is the origin. It faces -z. */
function side(): THREE.BufferGeometry {
  const outline = [[1, 0], [1.06, 0.1], [1.08, 0.3], [1, 0.66], [0.72, 0.88], [0.3, 0.98], [0.02, 1]].map(([x, y]) => new THREE.Vector2(x, y)), gap = 0.05;
  return new THREE.LatheGeometry(outline, 5, Math.PI * 0.75 + gap, Math.PI / 2 - gap * 2).translate(0, 0, 1);
}

export class PodsView implements ViewPart {
  readonly group = new THREE.Group();
  private readonly pods: Pod[] = [];
  /** The ordinary ones, and those with an elite titan inside. */
  private readonly sides: THREE.InstancedMesh;
  private readonly gold: THREE.InstancedMesh;

  constructor(private readonly fx: Fx) {
    const shape = side(), make = (many: number, colors?: InkRampColors): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(shape, inkMaterial('armour', { ramp: 'enemy', colors, flat: true, side: THREE.DoubleSide }), many * SIDES);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.count = 0;
      this.group.add(mesh);
      return mesh;
    };
    this.sides = make(MOST);
    this.gold = make(MOST, GOLD);
  }

  event(ev: SimEvent, w: WorldView): void {
    if (ev.t !== 'pod') return;
    if (this.pods.length >= MOST) this.pods.shift();
    const { wide, high } = ev.titan ? SIZE.titan : SIZE.squad, lands = w.tick + ev.seconds * 60;
    this.pods.push({ x: ev.at.x, y: floorUnder(w, ev.at.x, ev.at.y, ev.at.z), z: ev.at.z, from: w.tick, lands, wide, high, turn: ev.id * 0.7, was: 0, landed: false, open: false, elite: ev.elite });
  }

  sync(f: Frame): void {
    const { sides, gold } = this, now = f.w.tick + f.alpha;
    sides.count = gold.count = 0;
    for (let i = this.pods.length - 1; i >= 0; i--) {
      const it = this.pods[i], left = (it.lands - now) / 60, since = -left;
      if (since > LIES + SINKS) { this.pods.splice(i, 1); continue; }
      const high = left > 0 ? height(left) : 0;
      if (left > 0) this.fall(it, left, high, f.gameDt);
      else if (!it.landed) this.land(it);
      if (since >= DOORS && !it.open) this.blow(it);
      // They fall like doors: slowly at first, then with a bang and a small bounce.
      const u = clamp01((since - DOORS) / FALLS), angle = FLAT * (u < 1 ? u * u : 1) - (u >= 1 ? Math.max(0, 0.1 - (since - DOORS - FALLS) * 0.5) * Math.abs(Math.sin((since - DOORS) * 26)) : 0);
      const mesh = it.elite ? gold : sides, sunk = clamp01((since - LIES) / SINKS) * it.wide * 0.5;
      for (let k = 0; k < SIDES; k++) {
        m.makeTranslation(it.x, it.y + high - sunk, it.z)
          .multiply(step.makeRotationY(it.turn + (k * Math.PI) / 2))
          .multiply(step.makeTranslation(0, 0, -it.wide))
          .multiply(step.makeRotationX(-angle))
          .multiply(step.makeScale(it.wide, it.high, it.wide));
        mesh.setMatrixAt(mesh.count++, m);
      }
    }
    for (const mesh of [sides, gold]) {
      mesh.visible = mesh.count > 0;
      if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private fall(it: Pod, left: number, high: number, gameDt: number): void {
    const { fx } = this, beam = it.elite ? GOLD_LIGHT : BEAM, t = clamp01(1 - left / ((it.lands - it.from) / 60));
    // Two of them, a thin bright one in a wide faint one that beats faster and faster.
    fx.laser(p.set(it.x, it.y, it.z), r.set(it.x, it.y + SKY, it.z), 1.6, beam);
    fx.exhaust(p, r, it.wide * (0.16 + 0.07 * Math.sin((it.lands - it.from) / 60 * t * t * 40)), beam);
    // The fire it falls in, streaming up past it.
    fx.exhaust(p.set(it.x, it.y + high + it.high * 0.5, it.z), r.set(it.x, it.y + high + it.high + 12 + left * 14, it.z), it.wide * 0.75);
    if (left < BRAKES) fx.exhaust(p.set(it.x, it.y + high + 0.3, it.z), r.set(it.x, Math.max(it.y, it.y + high - it.wide * 3), it.z), it.wide * 0.55, FX_COLORS.gun);
    if (it.was && gameDt > 0) fx.rocketTrail(p.set(it.x, it.was + it.high, it.z), r.set(it.x, it.y + high + it.high, it.z), it.wide * 0.8);
    it.was = it.y + high;
    // Its engines reach the ground before it does.
    if (left < 0.35 && gameDt > 0) fx.dust(p.set(it.x, it.y + 0.1, it.z), it.wide * 0.7, 2);
  }

  /** No fireball: that would hide what everybody is looking at. */
  private land(it: Pod): void {
    const { fx } = this;
    it.landed = true;
    p.set(it.x, it.y + 0.03, it.z);
    fx.groundCrack(p, it.wide * 2.2, 12);
    fx.shockwave(p, it.wide * 4.5, undefined, 0.4);
    fx.dustWall(p, it.wide, it.wide * 4, it.wide * 0.55, 12);
    fx.debris(p, UP, 9, it.wide * 0.1, 8 + it.wide * 2, it.y);
  }

  private blow(it: Pod): void {
    const { fx } = this;
    it.open = true;
    for (let k = 0; k < SIDES; k++) {
      const a = it.turn + ((k + 0.5) * Math.PI) / 2;
      d.set(-Math.sin(a), 0.5, -Math.cos(a)).normalize();
      p.set(it.x - Math.sin(a) * it.wide, it.y + it.high * 0.35, it.z - Math.cos(a) * it.wide);
      fx.sparks(p, d, 9, FX_COLORS.gun, 12);
      fx.vent(p, d, it.wide * 0.35, 2, 7);
    }
    fx.muzzleFlash(p.set(it.x, it.y + it.high * 0.7, it.z), UP, it.wide * 0.9, FX_COLORS.explosion);
  }

  clear(): void {
    this.pods.length = 0;
    for (const mesh of [this.sides, this.gold]) { mesh.count = 0; mesh.visible = false; }
  }
  dispose(): void {
    this.sides.geometry.dispose();
    for (const mesh of [this.sides, this.gold]) { (mesh.material as THREE.Material).dispose(); mesh.dispose(); }
    this.group.removeFromParent();
  }
}
