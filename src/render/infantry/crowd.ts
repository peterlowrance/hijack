import * as THREE from 'three';
import { crowdMaterials } from './material';
import type { PoseClip, PoseLibrary, PoseSet, SetId } from './poses';

/** One layer of animation: where it is now, and what it is fading from. */
export class Layer {
  clip = '';
  /** Texture row, with fraction. */
  row = 0;
  private from = 0;
  private fromClip: PoseClip | null = null;
  private fade = 0;
  private rate = 8;

  /** `at` is a share of the clip, 0..1. Looping clips wrap, others hold their last frame. */
  play(set: PoseSet, clip: string, at: number, fadeSeconds: number): void {
    const c: PoseClip = set.clips[clip];
    const share = at - Math.floor(at);
    const next = c.first + (c.loop ? share * c.frames : Math.min(Math.max(at, 0), 1) * (c.frames - 1));
    if (clip !== this.clip) {
      if (this.clip && fadeSeconds > 0) {
        const last = set.clips[this.clip];
        // Changed again in the middle of a fade: carry on from the same place if that is most of what shows,
        // or if this is only a change of gait on the way out of standing still.
        const settingOff = this.fade > 0 && !this.fromClip?.stride && last.stride > 0 && c.stride > 0;
        if (this.fade < 0.5 && !settingOff) {
          this.from = Math.round(this.row);
          this.fromClip = last;
          this.fade = 1;
        }
        this.rate = 1 / fadeSeconds;
      } else this.fade = 0;
      this.clip = clip;
    }
    // Between two gaits both keep stepping, foot for foot. Anything else fades from where it stopped.
    const f = this.fromClip;
    if (this.fade > 0 && f && f.stride > 0 && c.stride > 0) this.from = f.first + Math.round(share * f.frames);
    this.row = next;
  }

  step(dt: number): void { this.fade = Math.max(0, this.fade - dt * this.rate); }

  write(out: Float32Array, at: number, w: number): void {
    out[at] = this.row;
    out[at + 1] = this.from;
    out[at + 2] = this.fade * this.fade * (3 - 2 * this.fade);
    out[at + 3] = w;
  }

  reset(): void { this.clip = ''; this.fade = 0; }
}

/** Everything the shader needs for one body. */
export interface Figure {
  matrix: THREE.Matrix4;
  low: Layer;
  top: Layer;
  /** Heading of the legs relative to the body, radians. */
  legs: number;
  /** Aim, radians, up is positive. */
  pitch: number;
  tint: THREE.Color;
  tintStrength: number;
  flash: number;
  /** 1 = about to strike, 0 = ordinary, -1 = dead and part of the ground. */
  heed: number;
  seed: number;
  wind: number;
}

/** All living and dead bodies of one kind: one draw call, plus one for shadows. */
export class Crowd {
  readonly mesh: THREE.InstancedMesh;
  readonly triangles: number;
  private low: THREE.InstancedBufferAttribute;
  private top: THREE.InstancedBufferAttribute;
  private look: THREE.InstancedBufferAttribute;
  private misc: THREE.InstancedBufferAttribute;
  private live: THREE.BufferAttribute[];

  constructor(readonly set: PoseSet, texture: THREE.DataTexture, geometry: THREE.BufferGeometry, readonly capacity: number, clock: { value: number }, meek: number) {
    const { ink, depth } = crowdMaterials(set, texture, clock, meek);
    const lane = (name: string) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(name, a);
      return a;
    };
    this.low = lane('iLow');
    this.top = lane('iTop');
    this.look = lane('iLook');
    this.misc = lane('iMisc');
    this.triangles = geometry.attributes.position.count / 3;
    this.mesh = new THREE.InstancedMesh(geometry, ink, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.customDepthMaterial = depth;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    // Bodies are posed and placed on the GPU, so three cannot know the bounds.
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.live = [this.mesh.instanceMatrix, this.low, this.top, this.look, this.misc];
  }

  begin(): void { this.mesh.count = 0; }

  add(f: Figure): void {
    const i = this.mesh.count;
    if (i >= this.capacity) return;
    this.mesh.count = i + 1;
    this.mesh.setMatrixAt(i, f.matrix);
    const at = i * 4;
    f.low.write(this.low.array as Float32Array, at, f.legs);
    f.top.write(this.top.array as Float32Array, at, f.pitch);
    const look = this.look.array, misc = this.misc.array;
    look[at] = f.tint.r; look[at + 1] = f.tint.g; look[at + 2] = f.tint.b; look[at + 3] = f.tintStrength;
    misc[at] = f.flash; misc[at + 1] = f.heed; misc[at + 2] = f.seed; misc[at + 3] = f.wind;
  }

  end(): void {
    const n = this.mesh.count;
    this.mesh.visible = n > 0;
    if (!n) return;
    for (const a of this.live) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.customDepthMaterial!.dispose();
    this.mesh.dispose();
  }
}

const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), tmp = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const half = THREE.DataUtils.fromHalfFloat;

/** The shader's bone maths for one point, on the CPU: where muzzles and hands really are. Ignores clip fades. */
export function bonePoint(lib: PoseLibrary, id: SetId, f: Figure, bone: string, pivot: number, out: THREE.Vector3): THREE.Vector3 {
  const set = lib.sets[id], index = set.bones.indexOf(bone);
  const top = index >= set.top;
  const texel = (row: number, x: number, c: number) => half(lib.data[set.offset + (row * set.width + x) * 4 + c]);
  const row = (top ? f.top : f.low).row, r = Math.floor(row), k = row - r, x = index * 2;
  q0.set(texel(r, x, 0), texel(r, x, 1), texel(r, x, 2), texel(r, x, 3));
  q1.set(texel(r + 1, x, 0), texel(r + 1, x, 1), texel(r + 1, x, 2), texel(r + 1, x, 3));
  if (q0.dot(q1) < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w);
  q0.set(q0.x + (q1.x - q0.x) * k, q0.y + (q1.y - q0.y) * k, q0.z + (q1.z - q0.z) * k, q0.w + (q1.w - q0.w) * k).normalize();
  const mix = (rw: number, kk: number, tx: number, c: number) => { const a = texel(rw, tx, c); return a + (texel(rw + 1, tx, c) - a) * kk; };
  out.applyQuaternion(q0).add(tmp.set(mix(r, k, x + 1, 0), mix(r, k, x + 1, 1), mix(r, k, x + 1, 2)));
  if (top) {
    out.y -= pivot;
    out.applyAxisAngle(tmp.set(1, 0, 0), -f.pitch);
    out.y += pivot;
    const lr = Math.floor(f.low.row), lk = f.low.row - lr, hx = set.bones.length * 2;
    out.add(tmp.set(mix(lr, lk, hx, 0), mix(lr, lk, hx, 1), mix(lr, lk, hx, 2)).applyAxisAngle(UP, f.legs));
  } else out.applyAxisAngle(tmp.set(0, 1, 0), f.legs);
  return out.applyMatrix4(f.matrix);
}
