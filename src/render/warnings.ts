import * as THREE from 'three';
import type { SimEvent } from '../game/core/events';
import type { WorldView } from '../game/core/world';
import { FX_COLORS, type Fx } from './fx';
import { flareShape } from './fx/rounds';
import { ELEMENT_COLORS, inkMaterial } from './ink';
import { between, clamp01, findBody, floorUnder, type Barrel, type Body, type Frame, type ViewPart } from './part';

const MOST = 48;
/** Circles that hurt you, and circles of your own that have no element. */
const THEIRS = 0xff4a1c, MINE = 0xfff2c8;
/** Attacks along a line. Their warning is the line itself. */
const LINES = new Set(['sniper', 'railgun']);
/** Seconds a drop pod is in sight before it hits. */
const FALLING = 0.55;

interface Warning { who: number; from: number; until: number; x: number; y: number; z: number; radius: number; down: boolean; line: boolean }

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), to = new THREE.Vector3(), dir = { x: 0, y: 0, z: 0 };
const color = new THREE.Color();

/**
 * Shows everything that is about to happen: a ring that fills on the ground, a
 * laser, or a flare on the barrel. Drop pods get the ring and then the pod itself.
 */
export class WarningsView implements ViewPart {
  readonly group = new THREE.Group();
  private readonly live: Warning[] = [];
  private readonly rings: THREE.InstancedMesh;
  private readonly glints: THREE.InstancedMesh;
  private readonly pods: THREE.InstancedMesh;

  constructor(private readonly fx: Fx, private readonly barrel: Barrel) {
    const make = (g: THREE.BufferGeometry, material: THREE.Material, count: number, tinted: boolean) => {
      const mesh = new THREE.InstancedMesh(g, material, count);
      if (tinted) for (let i = 0; i < count; i++) mesh.setColorAt(i, color.set(0xffffff));
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.group.add(mesh);
      return mesh;
    };
    const flat = inkMaterial('glow', { color: 0xffffff, core: 1, side: THREE.DoubleSide });
    this.rings = make(new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2), flat, MOST * 2, true);
    this.glints = make(flareShape(), inkMaterial('armour', { ramp: 'enemy', flat: true, colors: [0x3a0c06, 0xe0381c, 0xff7a2a, 0xfff0c8] }), MOST, false);
    const hull = [[0, 0], [0.7, 0.15], [1, 0.8], [0.95, 2.4], [0.5, 3], [0, 3.1]].map(([x, y]) => new THREE.Vector2(x, y));
    this.pods = make(new THREE.LatheGeometry(hull, 9), inkMaterial('armour', { ramp: 'enemy', flat: true }), 8, false);
    this.pods.castShadow = true;
  }

  event(ev: SimEvent, w: WorldView): void {
    if (ev.t === 'warn' || ev.t === 'pod') {
      if (this.live.length >= MOST) this.live.shift();
      const who = ev.t === 'warn' ? ev.who : 0;
      this.live.push({
        who, from: w.tick, until: w.tick + ev.seconds * 60, x: ev.at.x, z: ev.at.z, radius: ev.radius,
        down: ev.t === 'pod', line: ev.t === 'warn' && LINES.has(findBody(w, who)?.def),
        y: ev.radius ? floorUnder(w, ev.at.x, ev.at.y, ev.at.z) : ev.at.y,
      });
    } else if (ev.t === 'died') {
      for (let i = this.live.length - 1; i >= 0; i--) if (this.live[i].who === ev.target) this.live.splice(i, 1);
    }
  }

  sync(f: Frame): void {
    const { w } = f, now = w.tick + f.alpha;
    let rings = 0, glints = 0, pods = 0;
    q.identity();
    for (let i = this.live.length - 1; i >= 0; i--) {
      const it = this.live[i];
      if (now >= it.until) { this.live.splice(i, 1); continue; }
      const t = clamp01((now - it.from) / Math.max(1, it.until - it.from)), left = (it.until - now) / 60;
      if (it.radius > 0) {
        rings = this.ring(rings, it.x, it.y + 0.06, it.z, it.radius, t, THEIRS);
        if (it.down && left < FALLING && pods < 8) {
          const high = (left / FALLING) * 70, wide = it.radius * 0.42;
          this.pods.setMatrixAt(pods++, m.compose(p.set(it.x, it.y + high, it.z), q, s.set(wide, wide, wide)));
          this.fx.exhaust(p, to.set(it.x, it.y + high + 9, it.z), wide * 0.8);
        }
        continue;
      }
      const who = findBody(w, it.who);
      if (!who || who.seat) continue;
      if (!this.barrel(it.who, p)) p.set(who.pos.x, who.pos.y + who.eye, who.pos.z);
      if (it.line) this.aim(who, w, t);
      const size = (who.size === 'infantry' ? 0.1 : 0.45) * (0.4 + t) * (1 + 0.35 * Math.sin(now * 1.1));
      this.glints.setMatrixAt(glints++, m.compose(p, q, s.set(size, size * 1.6, size)));
    }
    for (const k of w.marks) {
      if (rings >= MOST * 2) break;
      const at = k.follow ? between(k.follow as Body, f.alpha, p) : p.set(k.at.x, k.at.y, k.at.z), y = floorUnder(w, at.x, at.y, at.z) + 0.06;
      const tone = k.owner.team === 'enemy' ? THEIRS : k.element ? ELEMENT_COLORS[k.element] : MINE;
      rings = this.ring(rings, at.x, y, at.z, k.radius, clamp01((now - k.from) / Math.max(1, k.until - k.from)), tone);
    }
    this.put(this.rings, rings);
    this.put(this.glints, glints);
    this.put(this.pods, pods);
  }

  /** The outer ring stands still; the inner one grows until it meets it, and then it happens. */
  private ring(n: number, x: number, y: number, z: number, radius: number, t: number, tone: number): number {
    if (n >= MOST * 2) return n;
    const r = radius * Math.max(0.05, t) * 0.92;
    this.rings.setMatrixAt(n, m.compose(p.set(x, y, z), q, s.set(radius, 1, radius)));
    this.rings.setMatrixAt(n + 1, m.compose(p.set(x, y + 0.02, z), q, s.set(r, 1, r)));
    this.rings.setColorAt(n, color.set(tone)); this.rings.setColorAt(n + 1, color);
    return n + 2;
  }

  /** The line follows the aim until the shot. */
  private aim(who: Body, w: WorldView, charge: number): void {
    const c = Math.cos(who.pitch), from = { x: who.pos.x, y: who.pos.y + who.eye, z: who.pos.z };
    dir.x = -Math.sin(who.yaw) * c; dir.y = Math.sin(who.pitch); dir.z = -Math.cos(who.yaw) * c;
    const far = w.solids.ray(from, dir, 120)?.dist ?? 120;
    this.fx.laser(p, to.set(from.x + dir.x * far, from.y + dir.y * far, from.z + dir.z * far), charge, FX_COLORS.laser);
  }

  private put(mesh: THREE.InstancedMesh, count: number): void {
    mesh.count = count;
    mesh.visible = count > 0;
    if (!count) return;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  clear(): void {
    this.live.length = 0;
  }

  dispose(): void {
    for (const mesh of [this.rings, this.glints, this.pods]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
    this.group.removeFromParent();
  }
}
