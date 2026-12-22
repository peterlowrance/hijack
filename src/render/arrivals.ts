import * as THREE from 'three';
import type { SimEvent } from '../game/core/events';
import type { WorldView } from '../game/core/world';
import type { Fx } from './fx';
import { inkMaterial } from './ink';
import { clamp01, findBody, floorUnder, type Body, type Frame } from './part';

const ICE = 0xd8f7ff, WATER = 0xf2fbff, ACID = 0xc8ff2e, STORM = 0x232a52, BOLT = 0xffe21f, RIP = 0xff1fc7, SOOT = 0x15151c, SAND = 0xe0a050;
const UP = new THREE.Vector3(0, 1, 0), OUT = new THREE.Vector3();
const p = new THREE.Vector3(), q = new THREE.Vector3(), v = new THREE.Vector3();
/** Height the lightning comes from. The cloud it comes out of hangs further off and lower, or nobody would see it without looking up. */
const CLOUD = 40, THUNDERHEAD = { away: 26, high: 27, wide: 30 };

/** Shakes the view around a place: how hard, and metres to where nothing is felt. */
export type Quake = (at: { x: number; y: number; z: number }, amount: number, reach: number) => void;

/**
 * What a boss breaks, drags along and lights up on its way in. The simulation moves the body; see
 * boss/arrive.ts. Everything is made of the effects there are, except the pipes on the Distiller.
 */
export class ArrivalView {
  readonly group = new THREE.Group();
  quake: Quake = () => {};
  private harness: THREE.Mesh[] = [];
  private torn = 0;
  private nextAt = 0;
  private turn = 0;
  private boss: Body | null = null;

  constructor(private readonly fx: Fx) {}

  /** Behind the loading screen, or the first Distiller would stutter. */
  prepare(): void {
    const steel = inkMaterial('armour', { value: -0.24, flat: false });
    this.harness = HOSES.map((lines) => {
      const mesh = new THREE.Mesh(weld(lines.map(([r, ...points]) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z))), 18, r, 8))), steel);
      mesh.castShadow = true;
      mesh.visible = false;
      this.group.add(mesh);
      return mesh;
    });
  }

  event(ev: SimEvent, w: WorldView): void {
    if (ev.t !== 'arrival') return;
    const boss = findBody(w, ev.who), { fx } = this, id = boss?.def;
    if (!boss) return;
    const floor = p.set(ev.at.x, floorUnder(w, ev.at.x, ev.at.y, ev.at.z) + 0.03, ev.at.z);
    if (ev.stage === 'part') { this.point(ev.at); return; }
    if (ev.stage === 'name') { this.quake(ev.at, 0.7, 90); return; }
    if (id === 'icebreaker') this.ice(ev.stage, floor);
    else if (id === 'distiller') this.plant(ev.stage, floor);
    else if (id === 'stormcaller') this.storm(ev.stage, floor);
    else if (id === 'colossus' && ev.stage === 'land') { fx.dustWall(floor, 9, 28, 3, 20); this.quake(floor, 1, 110); }
  }

  /** One of its parts, lit up as its name is called. */
  private point(at: { x: number; y: number; z: number }): void {
    const { fx } = this;
    fx.muzzleFlash(at, UP, 3.4, RIP);
    fx.sparks(at, UP, 24, RIP, 16);
    fx.flash(at, RIP, 160, 12, 0.35);
    this.quake(at, 0.32, 80);
  }

  private ice(stage: string, at: THREE.Vector3): void {
    const { fx } = this;
    if (stage === 'omen') {
      fx.groundCrack(at, 5.5, 12);
      fx.crystals(at, 3.2, 7, 2.2, 4.2);
      fx.splinters(at, 9, 1.4, 17, at.y);
      fx.dust(at, 2.6, 8);
      this.quake(at, 0.42, 60);
    } else if (stage === 'burst') {
      fx.groundCrack(at, 15, 24);
      fx.element('frost', at, 12);
      fx.crystals(at, 8, 18, 2.2, 6);
      fx.splinters(at, 34, 3, 32, at.y);
      fx.debris(at, UP, 10, 0.5, 26, at.y);
      fx.smoke(q.copy(at).setY(at.y + 3), 6, 5, 1.3, WATER);
      fx.dustWall(at, 5, 20, 2.8, 12);
      fx.shockwave(at, 30, ICE, 0.7);
      fx.flash(q.copy(at).setY(at.y + 5), 0x9feaff, 900, 50, 0.6);
      this.quake(at, 1, 110);
    } else if (stage === 'land') {
      fx.groundCrack(at, 13, 24);
      fx.shockwave(at, 26, undefined, 0.55);
      fx.dustWall(at, 4, 22, 2, 16);
      fx.splinters(at, 16, 1.8, 20, at.y);
      this.quake(at, 1, 110);
    }
  }

  private plant(stage: string, at: THREE.Vector3): void {
    const { fx } = this, c = Math.cos(this.group.rotation.y), s = Math.sin(this.group.rotation.y);
    if (stage === 'omen' || stage === 'burst') {
      // The next bundle of pipes gives, and what was in it sprays out
      const last = stage === 'burst' ? HOSES.length : this.torn + 1;
      for (; this.torn < last && this.torn < HOSES.length; this.torn++) {
        if (this.harness[this.torn]) this.harness[this.torn].visible = false;
        for (const line of HOSES[this.torn]) {
          const [, a, , b] = line, end = line.at(-1) as Spot;
          for (const [x, y, z] of [a, b, end]) {
            q.set(at.x + x * c + z * s, at.y + y, at.z + z * c - x * s);
            fx.sparks(q, UP, 5, 0xffc93a, 13);
            fx.debris(q, UP, 3, 0.34, 9, at.y, SOOT);
          }
          fx.smoke(q, 2.6, 3, 1.1, ACID);
        }
      }
      this.quake(at, stage === 'burst' ? 1 : 0.6, 90);
      fx.dust(at, 2.4, 9);
    }
    if (stage === 'burst') {
      fx.explosion(q.copy(at).addScaledVector(OUT.set(s, 0, c), 5).setY(at.y + 6), 7, ACID, at.y);
      fx.debris(q, UP, 18, 0.8, 19, at.y);
      fx.smoke(q, 5, 6, 1.6, ACID);
      fx.groundCrack(at, 9, 20);
      fx.shockwave(at, 24, ACID, 0.6);
    } else if (stage === 'land') {
      fx.groundCrack(at, 9, 20);
      fx.shockwave(at, 20, undefined, 0.5);
      fx.dustWall(at, 4, 19, 1.8, 14);
      this.quake(at, 0.9, 90);
    }
  }

  private storm(stage: string, at: THREE.Vector3): void {
    const { fx } = this;
    if (stage === 'omen') {
      this.strike(at, 0.5);
      fx.element('shock', at, 4.5, 0.7);
      fx.scorch(at, 3, 20);
      fx.debris(at, UP, 6, 0.3, 10, at.y);
      this.quake(at, 0.5, 80);
    } else if (stage === 'burst') {
      // The bolt it falls down
      fx.beam(q.set(at.x, at.y + CLOUD, at.z), at, 2.6, BOLT, 0.55);
      for (let i = 0; i < 3; i++) this.strike(at, 0.6);
      fx.flash(q.set(at.x, at.y + 12, at.z), BOLT, 900, 70, 0.6);
      this.quake(at, 0.9, 110);
    } else if (stage === 'land') {
      fx.element('shock', at, 15);
      fx.shockwave(at, 30, BOLT, 0.6);
      fx.groundCrack(at, 13, 24);
      fx.scorch(at, 8, 24);
      fx.debris(at, UP, 22, 0.55, 17, at.y);
      fx.dustWall(at, 4, 22, 1.9, 16);
      fx.flash(q.set(at.x, at.y + 4, at.z), BOLT, 900, 50, 0.6);
      this.quake(at, 1, 110);
    }
  }
  private strike(at: THREE.Vector3, width: number): void {
    const k = this.turn++ * 2.4;
    this.fx.lightning(q.set(at.x + Math.cos(k) * 5, at.y + CLOUD, at.z + Math.sin(k) * 5), at, BOLT, width, 0.34);
  }

  /** Whatever goes on between those moments. */
  sync(boss: Body | undefined, f: Frame): void {
    const go = boss?.alive ? boss.boss.arrival : null, { fx } = this;
    if (!go) { if (this.boss) this.clear(); return; }
    const now = f.w.tick + f.alpha;
    if (this.boss !== boss) this.meet(boss);
    if (f.time < this.nextAt) return;
    const { x, z } = boss.pos, y = go.home.y, id = boss.def, close = clamp01((now - go.began) / (go.burst - go.began));
    if (id === 'icebreaker') {
      if (now < go.burst) {
        // The ice heaves along the way it comes
        this.nextAt = f.time + 0.07;
        p.set(x, y + 0.03, z);
        fx.crystals(p, 2.4, 3, 1.1 + close * 0.6, 2.8 - close * 0.6);
        fx.splinters(p, 1, 1, 13, y);
        fx.dust(p, 2, 4);
        this.quake(p, 0.05 + close * 0.06, 60);
      } else if (now < go.land) {
        this.nextAt = f.time + 0.05;
        // Water and splinters running off it as it flies
        this.around(boss, 2.8, 2 + this.random(3) * 6);
        fx.debris(p, v.set(0, -0.3, 0), 1, 0.3, 5, y);
        fx.smoke(p, 1.7, 1, 0.8, WATER);
      } else this.steam(boss, f, now > go.name && now < go.name + 70 ? 0.05 : 0.2, 11.5, WATER);
    } else if (id === 'distiller') {
      if (now < go.burst) {
        this.nextAt = f.time + 0.14 - close * 0.07;
        this.around(boss, 3.2, 3 + this.random(5) * 7);
        fx.smoke(p, 1.4 + close * 1.4, 2, 0.9, this.turn % 3 ? 0xeaf7d0 : ACID);
        fx.sparks(p, UP, 3, 0xffc93a, 8 + close * 8);
        this.quake(p, 0.05 + close * 0.08, 60);
      } else this.steam(boss, f, now > go.name && now < go.name + 70 ? 0.05 : 0.16, 12, 0xeaf7d0);
    } else if (id === 'stormcaller') {
      // A thunderhead gathers over the place, dark against any sky, and flickers from inside
      if (now < go.land + 40) {
        this.nextAt = f.time + 0.05;
        const { away, high, wide } = THUNDERHEAD, dx = go.home.x - go.to.x, dz = go.home.z - go.to.z, l = Math.hypot(dx, dz) || 1, r = wide * (0.35 + close * 0.65);
        const puff = (to: THREE.Vector3, n: number): THREE.Vector3 => {
          const side = (this.random(n) * 2 - 1) * r, deep = this.random(n + 1) * 14;
          return to.set(go.to.x + (dx / l) * (away + deep) - (dz / l) * side, y + high + this.random(n + 2) * 8 * (1 - Math.abs(side) / wide), go.to.z + (dz / l) * (away + deep) + (dx / l) * side);
        };
        fx.smoke(puff(p, 1), 12, 2, 2.2, STORM);
        if (this.turn % 6 === 0) fx.lightning(puff(p, 1), puff(q, 4), BOLT, 0.4, 0.2);
      } else {
        // Arcs hold it up as it climbs off the deck
        this.nextAt = f.time + 0.09;
        this.around(boss, 3, 1 + this.random(4) * 7);
        const a = this.random(5) * 6.283;
        fx.lightning(p, q.set(boss.pos.x + Math.cos(a) * 8, y, boss.pos.z + Math.sin(a) * 8), BOLT, 0.16, 0.22);
      }
    } else {
      // It drags the desert along with it
      this.nextAt = f.time + 0.12;
      this.around(boss, 7, 0.5);
      p.y = Math.max(0, boss.pos.y) + 0.5;
      fx.smoke(p, 3.4, 1, 1.6, SAND);
    }
    this.turn++;
  }

  private steam(boss: Body, f: Frame, every: number, high: number, colour: number): void {
    this.nextAt = f.time + every;
    this.around(boss, 1.1, high);
    this.fx.smoke(p, 1.9, 2, 1.1, colour);
  }
  /** Some point on the outside of it, into `p`. */
  private around(boss: Body, r: number, high: number): void {
    const a = this.random(7) * 6.283;
    p.set(boss.pos.x + Math.cos(a) * r, boss.pos.y + high, boss.pos.z + Math.sin(a) * r);
  }
  /** Looks only, so a number that is different every time is enough. */
  private random(n: number): number {
    const x = Math.sin((this.turn + 1) * 12.9898 + n * 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  private meet(boss: Body): void {
    this.clear();
    this.boss = boss;
    if (boss.def !== 'distiller') return;
    const { home } = boss.boss.arrival;
    this.group.position.set(home.x, home.y, home.z);
    this.group.rotation.y = boss.titan.legYaw;
    for (const mesh of this.harness) mesh.visible = true;
  }

  clear(): void {
    this.boss = null;
    this.torn = this.turn = this.nextAt = 0;
    for (const mesh of this.harness) mesh.visible = false;
  }

  dispose(): void {
    for (const mesh of this.harness) { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }
    this.group.removeFromParent();
  }
}

type Spot = readonly [x: number, y: number, z: number];
type Hose = readonly [radius: number, ...points: Spot[]];
/**
 * What ties the Distiller to the three tanks behind it, in body space with its front at -z: one bundle
 * for every time it throws itself against them. The tanks stand at `refinery.still`.
 */
const HOSES: readonly (readonly Hose[])[] = [
  [
    [0.42, [3, 9.4, 0.4], [4, 11.4, 0.6], [5.6, 12, 1.6], [6.3, 9.8, 2.5]],
    [0.26, [-2.4, 5.2, -1.2], [-4, 3.9, -1.4], [-5.6, 4.6, 0], [-6, 5, 1.2]],
    [0.26, [2.6, 6.4, -1.4], [4.2, 5.2, -1.4], [5.4, 6.2, -0.4], [6, 6.6, 1]],
  ],
  [
    [0.42, [-3, 9.4, 0.4], [-4, 11.4, 0.6], [-5.6, 12, 1.6], [-6.3, 9.8, 2.5]],
    [0.5, [1.5, 10.6, 1], [2.2, 14, 2], [2, 15.2, 4.6], [1.4, 13.2, 6.4]],
    [0.26, [2.4, 4.4, -1], [4, 3, -1.2], [5.4, 3.4, 0], [6, 3, 1.2]],
  ],
  [
    [0.5, [-1.5, 10.6, 1], [-2.2, 14, 2], [-2, 15.2, 4.6], [-1.4, 13.2, 6.4]],
    [0.34, [-3.4, 7.6, 0], [-4.6, 8.4, -0.6], [-5.6, 7.8, 0.4], [-6.2, 7.4, 1.4]],
    [0.34, [3.4, 7.6, 0], [4.6, 8.4, -0.6], [5.6, 7.8, 0.4], [6.2, 7.4, 1.4]],
  ],
  [
    [0.6, [0, 7, 2.6], [0.4, 6, 3.6], [0, 7.4, 4.4], [0, 8, 5]],
    [0.3, [1.6, 3.4, 1], [2.4, 2, 2], [3.6, 1.4, 2.4], [4.8, 1.8, 2.6]],
    [0.3, [-1.6, 3.4, 1], [-2.4, 2, 2], [-3.6, 1.4, 2.4], [-4.8, 1.8, 2.6]],
  ],
];

/** Several tubes as one mesh. */
function weld(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const whole = new THREE.BufferGeometry(), index: number[] = [];
  let first = 0;
  for (const g of parts) { for (const i of g.index.array) index.push(i + first); first += g.attributes.position.count; }
  for (const name of ['position', 'normal', 'uv'] as const) {
    const size = parts[0].attributes[name].itemSize, all = new Float32Array(first * size);
    let at = 0;
    for (const g of parts) { all.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
    whole.setAttribute(name, new THREE.BufferAttribute(all, size));
  }
  whole.setIndex(index);
  for (const g of parts) g.dispose();
  return whole;
}
