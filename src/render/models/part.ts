import * as THREE from 'three';
import { inkMaterial, setInkFlash, type InkRampColors } from '../ink';
import { Builder, finish, levelOfDetail, titanMaterials, type SurfaceRole, type Titan, type TitanBlueprint, type TitanRecipe } from '../titan';
import type { PartLook } from './define';
import { Looks } from './index';

/**
 * 'live': on a fighting boss, its ring glows. 'dead': knocked out for now.
 * 'loose': on the wreck or in the hands, glowing all over. 'bolted': on a stolen titan, no magenta.
 */
export type PartState = 'live' | 'dead' | 'loose' | 'bolted';

/** Boss red, for what was magenta before the part was yours. */
const RED: InkRampColors = [0x18060a, 0x861a1e, 0xe0442c, 0xffb08a];
/** Four inks of the reserved magenta, so a part that glows all over still has edges and shadows. */
const TORN: InkRampColors = [0x23041f, 0xa00f7e, 0xff1fc7, 0xff9cf0];
const SIDES = ['L', 'R'] as const;
/** Middle of the two fists of the hatch grip in `firstperson/hands.ts`, and how far apart they are, in decimetres. */
const GRASP = { apart: 5.7, y: 0.35, z: 0.6 };
/** How far each handle is from the middle of a coupling, and how high up it. */
export const GRIP = { x: 0.62, up: 0.2 };

const blueprints = new Map<string, TitanBlueprint>();
function blueprintOf(id: string, look: PartLook, recipe: TitanRecipe): TitanBlueprint {
  let made = blueprints.get(id);
  if (!made) {
    const draw = (coarse: boolean): Builder => {
      const b = new Builder(recipe, coarse);
      if (look.slot !== 'legs') look.draw(b, b.node('base', null, [0, 0, 0]), '', false);
      else for (const side of SIDES) look.draw(b, b.node(`base${side}`, null, [0, 0, 0]), b.node(`foot${side}`, null, [0, 0, 0]), side === 'R');
      return b;
    };
    made = finish(draw(false), draw(true).pen);
    blueprints.set(id, made);
  }
  return made;
}

/** Builds every part's geometry, behind the loading screen. */
export function prepareParts(): void {
  for (const id of Looks.parts.ids) blueprintOf(id, Looks.parts.get(id), Looks.bosses.get(id.split('.')[0]).recipe);
}

/** One boss part, wherever it is. One draw call per surface role, and the geometry is shared. */
export class PartModel {
  /** Place this yourself while the part is loose. Unused once it is mounted. */
  readonly root = new THREE.Group();
  readonly meshes: THREE.SkinnedMesh[] = [];
  readonly look: PartLook;
  private readonly bones = new Map<string, THREE.Bone>();
  private readonly tops: THREE.Bone[] = [];
  private readonly skeleton: THREE.Skeleton;
  private readonly skins = new Map<string, THREE.ShaderMaterial>();
  private readonly recipe: TitanRecipe;
  private readonly motion = { time: 0, sinceFire: 1e6, reach: 8, level: false };
  private now: PartState;

  constructor(readonly id: string, state: PartState = 'loose', private readonly family: 'enemy' | 'hero' = 'enemy') {
    this.look = Looks.parts.get(id);
    this.recipe = Looks.bosses.get(id.split('.')[0]).recipe;
    const bp = blueprintOf(id, this.look, this.recipe);
    this.root.name = `part:${id}`;
    const list = bp.nodes.map((def) => {
      const bone = new THREE.Bone();
      bone.name = def.name;
      bone.position.set(...def.pos);
      bone.rotation.set(...def.rot);
      this.bones.set(def.name, bone);
      if (def.parent) this.bones.get(def.parent).add(bone);
      else { this.tops.push(bone); this.root.add(bone); }
      return bone;
    });
    this.skeleton = new THREE.Skeleton(list, list.map(() => new THREE.Matrix4()));
    for (const [role, geometry] of bp.geometry) {
      const mesh = new THREE.SkinnedMesh(geometry);
      mesh.name = role;
      mesh.bind(this.skeleton, new THREE.Matrix4());
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.4, 0.4), 3);
      mesh.castShadow = role !== 'glass' && role !== 'glow';
      mesh.receiveShadow = role !== 'glow';
      levelOfDetail(mesh, geometry, bp.detail.get(role), this.root);
      this.root.add(mesh);
      this.meshes.push(mesh);
    }
    if (this.look.slot === 'legs') {
      // On its own you see one leg's worth of it.
      this.bones.get('footL').position.set(0, -1.05, -0.3);
      for (const name of ['baseR', 'footR']) this.bones.get(name).scale.setScalar(0);
    }
    this.state = state;
    this.update(0);
  }

  get state(): PartState {
    return this.now;
  }
  set state(state: PartState) {
    if (state === this.now) return;
    this.now = state;
    for (const mesh of this.meshes) mesh.material = this.skin(mesh.name as SurfaceRole, state);
  }

  private skin(role: SurfaceRole, state: PartState): THREE.ShaderMaterial {
    let as: SurfaceRole | 'red' | 'torn' = role;
    if (role === 'signal') as = state === 'bolted' ? 'red' : state === 'dead' ? 'frame' : 'signal';
    else if (role === 'armourDark' && state === 'loose') as = 'torn';
    let made = this.skins.get(as);
    if (!made) {
      made = as === 'red' || as === 'torn' ? inkMaterial('armour', { ramp: this.family, colors: as === 'red' ? RED : TORN, parts: true, value: as === 'red' ? 0 : -0.04 }) : (titanMaterials(this.recipe, this.family)(as) as THREE.ShaderMaterial);
      this.skins.set(as, made);
    }
    return made;
  }

  /**
   * Bolt it onto a titan or boss as the `n`th part of its slot. It then moves with that body.
   * `legs` limits a legs part to one side, for a boss that carries two of them.
   */
  mount(titan: Titan, n = 0, legs: 'L' | 'R' | 'both' = 'both'): this {
    const seat = Math.min(n, 2);
    for (const bone of this.tops) {
      const side = bone.name.at(-1), on = this.look.slot !== 'legs' || legs === 'both' || legs === side;
      const id = this.look.slot !== 'legs' ? `${this.look.slot}${seat}` : bone.name.startsWith('foot') ? `foot${side}` : `shin${side}${seat}`;
      const socket = titan.sockets.get(`seat:${id}`);
      if (!socket) throw new Error(`${titan.recipe.id} has no seat "${id}" for ${this.id}`);
      bone.position.set(0, 0, 0);
      bone.scale.setScalar(on ? 1 : 0);
      socket.add(bone);
    }
    for (const mesh of this.meshes) {
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3.5, 0), 10);
      levelOfDetail(mesh, mesh.geometry, blueprints.get(this.id).detail.get(mesh.name as SurfaceRole), titan.root);
      titan.root.add(mesh);
    }
    return this;
  }

  /**
   * Put it where the two hands hold a hatch, torn end towards the player: add `root` to the object
   * that carries the hatch and hide the hatch. Give the part the 'hero' family for this.
   */
  inHands(): this {
    const { hold = {}, slot } = this.look, { root } = this, scale = hold.scale ?? GRASP.apart / (GRIP.x * 2);
    // The coupling faces the player: arms have it underneath, the rest behind.
    root.rotation.set(...(hold.turn ?? (slot === 'arm' ? [-1.45, 0, 0] : [0.25, Math.PI, 0])));
    root.scale.setScalar(scale);
    root.position.set(0, slot === 'arm' ? GRIP.up : 0, slot === 'arm' ? 0 : GRIP.up).multiplyScalar(-scale).applyEuler(root.rotation);
    const [x, y, z] = hold.at ?? [0, 0, 0];
    root.position.x += x;
    root.position.y += GRASP.y + y;
    root.position.z += GRASP.z + z;
    for (const mesh of this.meshes) mesh.frustumCulled = mesh.castShadow = false;
    return this;
  }

  /**
   * An arm on the player's own titan, seen through the window. Returns which of the cockpit's
   * `mounts` to add `root` to: the right shoulder first, like `mount`. Use the 'hero' family.
   */
  atWindow(n = 0): 'L' | 'R' {
    this.motion.level = true;
    const right = n % 2 === 0, s = right ? 1 : -1, { root } = this;
    root.position.set(s * -2, n > 1 ? 9 : -0.5, -6);
    root.rotation.set(0.06, Math.PI + s * 0.3, s * -0.1, 'YXZ');
    root.scale.setScalar(8);
    this.update(0);
    for (const mesh of this.meshes) mesh.frustumCulled = mesh.castShadow = false;
    return right ? 'R' : 'L';
  }

  set visible(on: boolean) {
    for (const mesh of this.meshes) mesh.visible = on;
  }

  /** It has just been used. `reach` is how far the shot goes, in metres. */
  fire(reach?: number): void {
    this.motion.sinceFire = 0;
    if (reach) this.motion.reach = reach / this.tops[0].getWorldScale(v).x;
  }

  update(dt: number): void {
    const { look, motion } = this;
    motion.time += dt;
    motion.sinceFire += dt;
    if (!look.move) return;
    for (const top of this.tops) if (!top.name.startsWith('foot')) look.move((name) => this.bones.get(top.name + name), motion);
  }

  flash(amount: number): void {
    for (const m of this.skins.values()) setInkFlash(m, amount);
  }

  /** Where its shots leave, in the world. */
  muzzle(out: THREE.Vector3): THREE.Vector3 {
    return this.tops[0].localToWorld(out.set(...(this.look.muzzle ?? [0, 0.6, 1])));
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const o of [...this.tops, ...this.meshes]) o.removeFromParent();
    for (const m of this.skins.values()) m.dispose();
    this.skeleton.dispose();
  }
}
const v = new THREE.Vector3();
