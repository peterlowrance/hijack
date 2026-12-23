import * as THREE from 'three';
import { createSeededRandom } from '../../game/random';
import type { Atlas } from './atlas';
import type { Chunk } from './fracture';
import { Pen, bucketGeometry } from './pen';
import type { BitKind, Surface, Xyz } from './types';

const GRAVITY = 20;
/** Seconds a piece lies still before it sinks away. Big ones go first: nothing solid is there, so they must not hide a fight. */
const restFor = (size: number): number => Math.max(1.5, 8 - size * 7);
const SINK = 1.2;

export interface DebrisLimits { chunks: number; bits: number }
/** Height of the ground below a point, or +Infinity when the point is inside a wall. */
export type GroundQuery = (x: number, y: number, z: number) => number;

/** Fixed pool of tumbling bodies. A new piece replaces the oldest when it is full. */
class Bodies {
  readonly pos: Float32Array; readonly vel: Float32Array; readonly spin: Float32Array; readonly rot: Float32Array;
  readonly size: Float32Array; readonly age: Float32Array;
  /** Seconds spent lying still, or -1 while flying. */
  readonly still: Float32Array;
  readonly ground: Float32Array;
  readonly alive: Uint8Array;
  readonly scale: Float32Array;
  live = 0;
  private head = 0;

  constructor(readonly capacity: number) {
    this.pos = new Float32Array(capacity * 3); this.vel = new Float32Array(capacity * 3);
    this.spin = new Float32Array(capacity * 3); this.rot = new Float32Array(capacity * 4);
    this.size = new Float32Array(capacity); this.age = new Float32Array(capacity);
    this.still = new Float32Array(capacity); this.ground = new Float32Array(capacity);
    this.alive = new Uint8Array(capacity); this.scale = new Float32Array(capacity);
  }

  /** Full of pieces that only just took off. Taking one of those would make it vanish in mid-air. */
  get busy(): boolean {
    return this.alive[this.head] === 1 && this.age[this.head] < 0.6;
  }

  take(): number {
    const i = this.head;
    this.head = (this.head + 1) % this.capacity;
    if (!this.alive[i]) this.live++;
    this.alive[i] = 1;
    this.age[i] = 0;
    this.still[i] = -1;
    this.scale[i] = 1;
    return i;
  }

  clear(): void {
    this.alive.fill(0);
    this.live = 0;
    this.head = 0;
  }
}

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _dq = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _axis = new THREE.Vector3();
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * Flying wreckage. Purely for show: nothing in the game can read it, it uses
 * its own random stream, and dropping pieces never changes a fight.
 */
export class Debris {
  readonly group = new THREE.Group();
  private readonly chunks: Bodies;
  private readonly bits: Bodies;
  private readonly batches: { surface: Surface; mesh: THREE.BatchedMesh; geometry: Map<Chunk, number> }[] = [];
  private readonly bitMeshes: THREE.InstancedMesh[] = [];
  private readonly bitKind: Uint8Array;
  private readonly rnd = createSeededRandom(0x5eed);
  private tick = 0;

  constructor(sets: Iterable<readonly Chunk[]>, atlas: Atlas, materials: Record<'main' | 'accent', THREE.Material>, private readonly groundAt: GroundQuery, limits: DebrisLimits) {
    this.chunks = new Bodies(limits.chunks);
    this.bits = new Bodies(limits.bits);
    this.bitKind = new Uint8Array(limits.bits);
    const all = [...sets].flat();
    for (const surface of ['main', 'accent'] as const) {
      const with_ = all.filter((c) => c.surfaces.has(surface));
      if (!with_.length) continue;
      const sum = (f: (c: Chunk) => number) => with_.reduce((t, c) => t + f(c), 0);
      const mesh = new THREE.BatchedMesh(limits.chunks, sum((c) => c.surfaces.get(surface).part.length), sum((c) => c.surfaces.get(surface).index.length), materials[surface]);
      const geometry = new Map<Chunk, number>();
      for (const c of with_) {
        const g = bucketGeometry(c.surfaces.get(surface));
        geometry.set(c, mesh.addGeometry(g));
        g.dispose();
      }
      for (let i = 0; i < limits.chunks; i++) mesh.setVisibleAt(mesh.addInstance(0), false);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.batches.push({ surface, mesh, geometry });
      this.group.add(mesh);
    }
    // Bits: one shard, dark or pale.
    for (const value of [-0.2, 0.3]) {
      const pen = new Pen(atlas).ink('main', value);
      pen.one(() => {
        const a = [0.5, 0, 0.1] as const, b = [-0.3, 0.1, 0.45] as const, c = [-0.35, -0.12, -0.4] as const, top = [0.05, 0.34, 0] as const, low = [0, -0.3, 0.05] as const;
        for (const [x, y] of [[a, c], [c, b], [b, a]]) { pen.fan([x, y, top]); pen.fan([y, x, low]); }
      });
      const mesh = new THREE.InstancedMesh(bucketGeometry(pen.buckets.get('main')), materials.main, limits.bits);
      for (let i = 0; i < limits.bits; i++) mesh.setMatrixAt(i, HIDDEN);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.bitMeshes.push(mesh);
      this.group.add(mesh);
    }
    this.group.visible = false;
  }

  /** Share of the usual weight things have. */
  weight = 1;

  /** Pieces on screen right now. */
  get live(): number {
    return this.chunks.live + this.bits.live;
  }

  private launch(b: Bodies, i: number, at: THREE.Vector3, size: number, dir: Xyz, force: number, from: THREE.Vector3 | null): void {
    const r = this.rnd, k = i * 3;
    b.pos[k] = at.x; b.pos[k + 1] = at.y; b.pos[k + 2] = at.z;
    // Outwards from the middle of the break, plus the direction of the blow, plus some lift.
    if (from) _axis.subVectors(at, from).normalize();
    else _axis.set(r() - 0.5, r() * 0.7, r() - 0.5).normalize();
    const push = force * (0.45 + r() * 0.75), out = force * (0.3 + r() * 0.45);
    b.vel[k] = dir.x * push + _axis.x * out;
    b.vel[k + 1] = dir.y * push + _axis.y * out * 0.7 + force * (0.15 + r() * 0.5);
    b.vel[k + 2] = dir.z * push + _axis.z * out;
    const spin = Math.min(14, (force * 1.1) / Math.max(0.35, size));
    for (let a = 0; a < 3; a++) b.spin[k + a] = (r() - 0.5) * spin;
    b.size[i] = size;
    b.ground[i] = this.groundAt(at.x, at.y, at.z);
    this.group.visible = true;
  }

  /**
   * Bursts a broken prop. `place` is where the whole prop stood. When one blast breaks more than
   * the pool holds, the later props only leave rubble, so break the nearest ones first.
   */
  shatter(set: readonly Chunk[], place: THREE.Matrix4, dir: Xyz, force: number): void {
    const middle = new THREE.Vector3();
    for (const c of set) middle.add(c.centre);
    middle.divideScalar(set.length).applyMatrix4(place);
    _q.setFromRotationMatrix(place);
    for (const c of set) {
      if (this.chunks.busy) return;
      const i = this.chunks.take();
      _p.copy(c.centre).applyMatrix4(place);
      this.launch(this.chunks, i, _p, c.radius, dir, force * (0.8 + 0.4 / Math.max(0.5, c.radius)), middle);
      _q.toArray(this.chunks.rot, i * 4);
      for (const { mesh, geometry } of this.batches) {
        const id = geometry.get(c);
        mesh.setVisibleAt(i, id !== undefined);
        if (id !== undefined) mesh.setGeometryIdAt(i, id);
      }
      this.write(i);
    }
  }

  /** Throws small bits: chipped ice, sparks of metal, concrete crumbs. */
  burst(at: Xyz, dir: Xyz, force: number, kind: BitKind, count: number, spread = 0.4, size = 0.22): void {
    const r = this.rnd;
    for (let n = 0; n < count; n++) {
      const i = this.bits.take();
      _p.set(at.x + (r() - 0.5) * spread * 2, at.y + (r() - 0.5) * spread, at.z + (r() - 0.5) * spread * 2);
      this.launch(this.bits, i, _p, size * (0.4 + r() * 1.1), dir, force, null);
      _q.set(r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5).normalize().toArray(this.bits.rot, i * 4);
      this.bitKind[i] = kind === 'metal' ? 0 : 1;
      this.bitMeshes[1 - this.bitKind[i]].setMatrixAt(i, HIDDEN);
    }
  }

  /** `dt` in game seconds, so slow motion slows the wreckage too. */
  update(dt: number): void {
    if (!this.group.visible || dt <= 0) return;
    this.tick++;
    const step = Math.min(dt, 0.05);
    this.move(this.chunks, step, 0.42);
    this.move(this.bits, step, 0.3);
    for (let i = 0; i < this.chunks.capacity; i++) if (this.chunks.alive[i] || this.batches[0]?.mesh.getVisibleAt(i)) this.write(i);
    for (let i = 0; i < this.bits.capacity; i++) if (this.bits.alive[i]) this.writeBit(i);
    for (const m of this.bitMeshes) m.instanceMatrix.needsUpdate = true;
    if (!this.live) this.group.visible = false;
  }

  private move(b: Bodies, dt: number, rest: number): void {
    for (let i = 0; i < b.capacity; i++) {
      if (!b.alive[i]) continue;
      const k = i * 3, low = b.size[i] * rest;
      b.age[i] += dt;
      if (b.still[i] >= 0) {
        b.still[i] += dt;
        const rested = b.still[i] - restFor(b.size[i]);
        if (rested > 0) {
          b.pos[k + 1] -= (dt / SINK) * b.size[i] * 1.3;
          b.scale[i] = Math.max(0, 1 - (rested / SINK) * 0.4);
          if (rested > SINK) { b.alive[i] = 0; b.live--; b.scale[i] = 0; }
        }
        continue;
      }
      b.vel[k + 1] -= GRAVITY * this.weight * dt;
      const x = b.pos[k] + b.vel[k] * dt, z = b.pos[k + 2] + b.vel[k + 2] * dt;
      if ((this.tick + i) % 3 === 0) {
        const g = this.groundAt(x, b.pos[k + 1], z);
        if (g === Infinity) { b.vel[k] *= -0.35; b.vel[k + 2] *= -0.35; }
        else b.ground[i] = g;
      }
      b.pos[k] += b.vel[k] * dt;
      b.pos[k + 1] += b.vel[k + 1] * dt;
      b.pos[k + 2] += b.vel[k + 2] * dt;
      const floor = b.ground[i] + low;
      if (b.pos[k + 1] < floor && b.vel[k + 1] < 0) {
        b.pos[k + 1] = floor;
        const hit = -b.vel[k + 1];
        b.vel[k + 1] = hit > 2.2 ? hit * 0.32 : 0;
        for (const a of [0, 2]) { b.vel[k + a] *= 0.55; }
        for (let a = 0; a < 3; a++) b.spin[k + a] *= 0.5;
        if (hit <= 2.2 && Math.abs(b.vel[k]) + Math.abs(b.vel[k + 2]) < 0.6) b.still[i] = 0;
      }
      const sx = b.spin[k], sy = b.spin[k + 1], sz = b.spin[k + 2], s = Math.hypot(sx, sy, sz);
      if (s > 1e-3) {
        _dq.setFromAxisAngle(_axis.set(sx / s, sy / s, sz / s), s * dt).multiply(_q.fromArray(b.rot, i * 4));
        _dq.normalize().toArray(b.rot, i * 4);
      }
      if (b.age[i] > 12) b.still[i] = restFor(b.size[i]);
    }
  }

  private compose(b: Bodies, i: number, size: number): THREE.Matrix4 {
    return _m.compose(_p.fromArray(b.pos, i * 3), _q.fromArray(b.rot, i * 4), _s.setScalar(size * b.scale[i]));
  }

  private write(i: number): void {
    const dead = !this.chunks.alive[i];
    this.compose(this.chunks, i, 1);
    for (const { mesh } of this.batches) {
      if (dead) mesh.setVisibleAt(i, false);
      else if (mesh.getVisibleAt(i)) mesh.setMatrixAt(i, _m);
    }
  }

  private writeBit(i: number): void {
    this.compose(this.bits, i, this.bits.size[i]);
    _m.scale(_s.set(1.5, 0.7, 1));
    this.bitMeshes[this.bitKind[i]].setMatrixAt(i, _m);
  }

  clear(): void {
    this.chunks.clear();
    this.bits.clear();
    for (const { mesh } of this.batches) for (let i = 0; i < this.chunks.capacity; i++) mesh.setVisibleAt(i, false);
    for (const m of this.bitMeshes) for (let i = 0; i < this.bits.capacity; i++) m.setMatrixAt(i, HIDDEN);
    this.group.visible = false;
  }

  dispose(): void {
    for (const { mesh } of this.batches) mesh.dispose();
    for (const m of this.bitMeshes) { m.geometry.dispose(); m.dispose(); }
  }
}
