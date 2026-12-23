import * as THREE from 'three';

/** Floats per instance: five vec4 attributes a0..a4. */
export const STRIDE = 20;

interface Point { readonly x: number; readonly y: number; readonly z: number }
interface Region { first: number; size: number; next: number; lo: number; hi: number }

/**
 * Fixed ring buffer of instances. The shader works out all motion from the birth
 * time, so an entry costs one write when it spawns and nothing afterwards.
 *
 * Regions keep long-lived entries (burning ground) from being overwritten by a
 * flood of short ones (sparks) while still drawing everything in one call.
 */
export class Pool {
  readonly mesh: THREE.Mesh;
  readonly data: Float32Array;
  private readonly buffer: THREE.InstancedInterleavedBuffer;
  private readonly regions: Region[];
  private lastDeath = -Infinity;

  constructor(name: string, shape: THREE.BufferGeometry, material: THREE.Material, regionSizes: readonly number[]) {
    let first = 0;
    this.regions = regionSizes.map((size) => {
      const r = { first, size, next: 0, lo: Infinity, hi: -1 };
      first += size;
      return r;
    });
    this.data = new Float32Array(first * STRIDE);
    for (let i = 0; i < first; i++) this.data[i * STRIDE + 3] = -1e6;
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1);
    this.buffer.setUsage(THREE.DynamicDrawUsage);

    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = shape.index;
    for (const key of Object.keys(shape.attributes)) geometry.setAttribute(key, shape.attributes[key]);
    for (let i = 0; i < 5; i++) geometry.setAttribute(`a${i}`, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4));
    geometry.instanceCount = first;

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    // After the world, so hidden pixels are skipped by the depth test.
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
  }

  /** Claims the oldest entry of a region and returns its offset into `data`. */
  claim(region: number, birth: number, life: number): number {
    const r = this.regions[region];
    const slot = r.first + r.next;
    r.next = (r.next + 1) % r.size;
    r.lo = Math.min(r.lo, slot);
    r.hi = Math.max(r.hi, slot);
    if (!Number.isFinite(life)) life = 1e6; // held: the owner decides when it ends
    else this.lastDeath = Math.max(this.lastDeath, birth + life);
    const at = slot * STRIDE;
    this.data[at + 3] = birth;
    this.data[at + 7] = life;
    return at;
  }

  /** Where an entry is, its velocity or end point, colour and kind. A colour below 0 prints in the biome's inks. */
  fill(i: number, at: Point, v: Point, color: number, kind: number): void {
    const d = this.data;
    d[i] = at.x; d[i + 1] = at.y; d[i + 2] = at.z;
    d[i + 4] = v.x; d[i + 5] = v.y; d[i + 6] = v.z;
    if (color < 0) d[i + 12] = color;
    else {
      d[i + 12] = ((color >> 16) & 255) / 255;
      d[i + 13] = ((color >> 8) & 255) / 255;
      d[i + 14] = (color & 255) / 255;
    }
    d[i + 15] = kind;
  }
  /** The numbers every family reads its own way: a2 without the seed, the seed, then a4. See shaders.ts. */
  rest(i: number, a: number, b: number, c: number, seed: number, e: number, f: number, g: number, h: number): void {
    const d = this.data;
    d[i + 8] = a; d[i + 9] = b; d[i + 10] = c; d[i + 11] = seed;
    d[i + 16] = e; d[i + 17] = f; d[i + 18] = g; d[i + 19] = h;
  }

  /** Starts a region from its first entry again. */
  rewind(region: number): void {
    this.regions[region].next = 0;
  }

  /** Uploads what changed. Skips the draw call entirely when nothing is alive. */
  flush(now: number): void {
    for (const r of this.regions) {
      if (r.hi < 0) continue;
      this.buffer.addUpdateRange(r.lo * STRIDE, (r.hi - r.lo + 1) * STRIDE);
      this.buffer.needsUpdate = true;
      r.lo = Infinity;
      r.hi = -1;
    }
    this.mesh.visible = now < this.lastDeath;
  }

  /** Kills everything, for example between arenas. */
  clear(): void {
    for (let i = 3; i < this.data.length; i += STRIDE) this.data[i] = -1e6;
    for (const r of this.regions) {
      r.next = 0;
      r.lo = r.first;
      r.hi = r.first + r.size - 1;
    }
    this.lastDeath = -Infinity;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/** Unit square from -1 to 1. */
export function quadShape(): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(2, 2);
}

/** x = position along the line 0..1, y = side -1 or 1. */
export function stripShape(segments: number): THREE.BufferGeometry {
  const position: number[] = [], index: number[] = [];
  for (let i = 0; i <= segments; i++) {
    position.push(i / segments, -1, 0, i / segments, 1, 0);
    if (i < segments) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  return g;
}

/** Two five-sided pyramids sharing a base: stretched it is a spike, squashed it is rubble. */
export function gemShape(): THREE.BufferGeometry {
  const position = [0, 1, 0, 0, -1, 0], index: number[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    position.push(Math.cos(a), 0, Math.sin(a));
    const p = 2 + i, q = 2 + ((i + 1) % 5);
    index.push(0, q, p, 1, p, q);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  return g;
}
