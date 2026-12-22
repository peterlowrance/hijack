import * as THREE from 'three';
import { TitanAnimator } from './animator';
import { buildArm } from './arms';
import { buildBack } from './back';
import { Builder, finish, type TitanBlueprint } from './blueprint';
import { buildLegs } from './legs';
import { Pen } from './pen';
import { buildTorso } from './torso';
import { setInkFlash } from '../ink';
import { SURFACE_ROLES } from './types';
import type { MaterialFactory, SurfaceRole, TitanRecipe, WeakPointDef } from './types';

const blueprints = new Map<string, TitanBlueprint>();

/**
 * Past this a titan is drawn coarse: distance times tan(half the vertical fov),
 * so a zoomed view keeps its detail. About 35 m at the game's field of view.
 */
const COARSE_BEYOND = 26;

function draw(b: Builder): Builder {
  const { recipe } = b;
  b.node('hips', null, [0, recipe.stance.hipHeight, 0]);
  buildLegs(b);
  b.node('chest', 'hips', [0, 0.42, 0]);
  const mounts = buildTorso(b);
  buildArm(b, 'L', recipe.armL, mounts);
  buildArm(b, 'R', recipe.armR, mounts);
  buildBack(b, mounts);
  return b;
}

/** Geometry and rig for a recipe, built once and shared by every instance. */
export function blueprintFor(recipe: TitanRecipe): TitanBlueprint {
  const cached = blueprints.get(recipe.id);
  if (cached) return cached;
  const made = finish(draw(new Builder(recipe)), draw(new Builder(recipe, true)).pen);
  blueprints.set(recipe.id, made);
  return made;
}

export function disposeBlueprints(): void {
  for (const bp of blueprints.values()) for (const g of bp.geometry.values()) g.dispose();
  blueprints.clear();
}

/** A piece that has come off. Add `object` to the scene and move it; call `dispose` when it is gone. */
export interface DetachedPart {
  name: string;
  object: THREE.Group;
  /** World-space centre at the moment it broke off. */
  centre: THREE.Vector3;
  radius: number;
  dispose(): void;
}

/** One titan: at most one draw call per surface role, all on a shared skeleton. */
export class Titan {
  readonly root = new THREE.Group();
  readonly nodes = new Map<string, THREE.Bone>();
  readonly sockets = new Map<string, THREE.Object3D>();
  readonly meshes = new Map<SurfaceRole, THREE.SkinnedMesh>();
  readonly blueprint: TitanBlueprint;
  readonly anim: TitanAnimator;
  private readonly gone = new Set<string>();
  private readonly skeleton: THREE.Skeleton;

  constructor(readonly recipe: TitanRecipe, private readonly materials: MaterialFactory) {
    const bp = (this.blueprint = blueprintFor(recipe));
    this.root.name = `titan:${recipe.id}`;
    const bones = bp.nodes.map((def) => {
      const bone = new THREE.Bone();
      bone.name = def.name;
      bone.position.set(...def.pos);
      bone.rotation.set(...def.rot);
      this.nodes.set(def.name, bone);
      (def.parent ? this.nodes.get(def.parent) : this.root).add(bone);
      return bone;
    });
    for (const s of bp.sockets) {
      const o = new THREE.Object3D();
      o.name = `socket:${s.name}`;
      o.position.set(...s.pos);
      o.rotation.set(...s.rot);
      this.nodes.get(s.node).add(o);
      this.sockets.set(s.name, o);
    }
    // Vertices are stored in node space, so every bind matrix is the identity.
    this.skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()));
    for (const [role, geometry] of bp.geometry) {
      const mesh = new THREE.SkinnedMesh(geometry, materials(role));
      mesh.name = role;
      mesh.bind(this.skeleton, new THREE.Matrix4());
      // Generous: it has to hold a blade mid-swing and a pilot in mid-air.
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3.5, 0), 10);
      mesh.castShadow = role !== 'glass' && role !== 'glow';
      mesh.receiveShadow = role !== 'glow';
      this.levelOfDetail(mesh, geometry, bp.detail.get(role));
      this.root.add(mesh);
      this.meshes.set(role, mesh);
    }
    this.anim = new TitanAnimator(this);
  }

  /**
   * Shadows are always cast by the coarse half of the geometry, and a distant
   * titan is drawn with it. A material that leaves no colour (the player's own
   * titan) draws nothing at all. The geometry is shared, so the range is put back.
   */
  private levelOfDetail(mesh: THREE.SkinnedMesh, geometry: THREE.BufferGeometry, n: { full: number; coarse: number }): void {
    const full = () => geometry.setDrawRange(0, n.full);
    mesh.onBeforeShadow = () => geometry.setDrawRange(n.full, n.coarse);
    mesh.onBeforeRender = (_renderer, _scene, camera, _geometry, material) => {
      if (!material.colorWrite) return geometry.setDrawRange(n.full, 0);
      const at = this.root.matrixWorld.elements;
      const eye = camera.matrixWorld.elements;
      const away = Math.hypot(at[12] - eye[12], at[13] - eye[13], at[14] - eye[14]) / camera.projectionMatrix.elements[5];
      if (away > COARSE_BEYOND * this.root.scale.y) geometry.setDrawRange(n.full, n.coarse);
    };
    mesh.onAfterRender = mesh.onAfterShadow = full;
  }

  node(name: string): THREE.Bone {
    const n = this.nodes.get(name);
    if (!n) throw new Error(`${this.recipe.id} has no node "${name}"`);
    return n;
  }

  isAttached(name: string): boolean {
    for (let n: string | null = name; n; n = this.blueprint.parents.get(n)) {
      if (this.gone.has(n)) return false;
    }
    return true;
  }

  /** The angle a node was built at, for parts that swing about it. */
  restRotationX(name: string): number {
    return this.blueprint.restX.get(name);
  }

  /** Make a node and everything on it vanish without leaving debris. */
  remove(name: string): void {
    this.node(name).scale.setScalar(0);
    this.gone.add(name);
  }

  /** 0..1 white-out for a hit, on this titan only. */
  flash(amount: number): void {
    for (const mesh of this.meshes.values()) setInkFlash(mesh.material as THREE.ShaderMaterial, amount);
  }

  /** Armour that can still be broken off. */
  get plates(): string[] {
    return this.blueprint.plates.filter((p) => this.isAttached(p));
  }

  /** Weak points still on the titan. */
  get weakPoints(): WeakPointDef[] {
    return this.blueprint.weakPoints.filter((w) => this.isAttached(w.node));
  }

  weakPointPosition(name: string, out = new THREE.Vector3()): THREE.Vector3 {
    const w = this.blueprint.weakPoints.find((q) => q.name === name);
    if (!w) throw new Error(`${this.recipe.id} has no weak point "${name}"`);
    return this.node(w.node).localToWorld(out.set(...w.pos));
  }

  /** Bolt a boss part, or anything else, onto a socket. */
  attach(socket: string, object: THREE.Object3D): void {
    const s = this.sockets.get(socket);
    if (!s) throw new Error(`${this.recipe.id} has no socket "${socket}"`);
    s.add(object);
  }

  /**
   * Tear off a node with everything below it: a plate, the hatch, the pilot, a
   * whole arm. Returns the loose piece in world space, or null if already gone.
   */
  detach(name: string): DetachedPart | null {
    if (!this.isAttached(name)) return null;
    const top = this.node(name);
    this.root.updateWorldMatrix(true, true);
    const taken = new Set(this.blueprint.nodes.filter((d) => {
      for (let n = d; n; n = this.blueprint.nodes.find((q) => q.name === n.parent)) {
        if (this.gone.has(n.name)) return false;
        if (n.name === name) return true;
      }
      return false;
    }).map((d) => d.name));

    const object = new THREE.Group();
    object.name = `${this.recipe.id}:${name}`;
    top.matrixWorld.decompose(object.position, object.quaternion, object.scale);
    const inverse = top.matrixWorld.clone().invert();
    const bounds = new THREE.Box3();
    for (const role of SURFACE_ROLES) {
      const ranges = this.blueprint.ranges.get(role);
      if (!ranges) continue;
      const src = this.blueprint.geometry.get(role);
      const pos: number[] = [];
      const nor: number[] = [];
      const part: number[] = [];
      const v = new THREE.Vector3();
      for (const n of taken) {
        const range = ranges.get(n);
        if (!range) continue;
        const local = inverse.clone().multiply(this.node(n).matrixWorld);
        const nm = new THREE.Matrix3().getNormalMatrix(local);
        for (let i = range.start; i < range.start + range.count; i++) {
          v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(local);
          bounds.expandByPoint(v);
          pos.push(v.x, v.y, v.z);
          v.fromBufferAttribute(src.attributes.normal, i).applyMatrix3(nm).normalize();
          nor.push(v.x, v.y, v.z);
          part.push(src.attributes.inkPart.getX(i));
        }
      }
      if (!pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('inkPart', new THREE.Float32BufferAttribute(part, 1));
      const mesh = new THREE.Mesh(g, this.materials(role));
      mesh.name = role;
      mesh.castShadow = role !== 'glass' && role !== 'glow';
      mesh.receiveShadow = role !== 'glow';
      object.add(mesh);
    }
    // A zero-scaled bone collapses its triangles, so the shared geometry is untouched.
    this.remove(name);
    object.updateMatrixWorld(true);
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    return {
      name, object, radius: sphere.radius, centre: object.localToWorld(sphere.center.clone()),
      dispose: () => object.children.forEach((c) => (c as THREE.Mesh).geometry.dispose()),
    };
  }

  /** Frees per-instance GPU data. Geometry is shared; see `disposeBlueprints`. */
  dispose(): void {
    this.root.removeFromParent();
    this.skeleton.dispose();
  }
}

/** Build loose hardware, such as a boss part for a socket, from the same shape vocabulary. */
export function sculpt(materials: MaterialFactory, draw: (pen: Pen) => void): THREE.Group {
  const pen = new Pen();
  pen.on('part', false, () => draw(pen));
  const group = new THREE.Group();
  for (const [role, bucket] of pen.nodes.get('part')) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(bucket.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.n, 3));
    g.setAttribute('inkPart', new THREE.Float32BufferAttribute(bucket.k, 1));
    const mesh = new THREE.Mesh(g, materials(role));
    mesh.name = role;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
