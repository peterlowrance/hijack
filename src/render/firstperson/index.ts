import * as THREE from 'three';
import type { InkFront } from '../ink';
import { Cockpit, type CockpitInput } from './cockpit';
import { COCKPITS, type CockpitId } from './cockpit-styles';
import { Dress } from './dress';
import { Hands, type HandsInput } from './hands';
import { UNITS_PER_METRE } from './rig';
import type { Worn } from './worn';

export type { CockpitInput, HandsInput };
export { COCKPITS, type CockpitId, type CockpitStyle } from './cockpit-styles';
export { GUN_IDS, type GunId } from './weapons';
export { gunModel } from './hands';
export { BLAZE } from './dress';
export { inTurn, wornOn, type Worn } from './worn';

const HAND_KEY = new THREE.Vector3(-0.45, 0.8, 0.45);
const _v = new THREE.Vector3(), _q = new THREE.Quaternion();

/**
 * Everything drawn in front of the world: the pilot's hands on foot, the cockpit in a titan.
 * Pass `front` to the ink pipeline's render(). Its scene always holds one directional and one
 * point light, whichever view is showing.
 */
export class FirstPerson {
  readonly hands = new Hands();
  readonly cockpit = new Cockpit();
  /** What the upgrades grow on whichever weapon is showing. */
  readonly dress = new Dress();
  /** The elements on that weapon. */
  worn: readonly Worn[] = [];
  readonly front: InkFront;
  private readonly scene = new THREE.Scene();
  /** Its own lens, so a wide field of view does not stretch the gun. */
  private readonly camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.3, 120);
  private readonly key = new THREE.DirectionalLight(0xffffff, 1);
  private readonly flare = new THREE.PointLight(0xff8a3a, 0, 0, 1.4);

  constructor() {
    this.scene.add(this.hands.root, this.cockpit.root, this.dress.group, this.key, this.key.target, this.flare);
    this.front = { scene: this.scene, camera: this.camera, unitsPerMetre: UNITS_PER_METRE };
    this.cockpit.root.visible = false;
  }

  /**
   * Call while loading, just before the pipeline's warmUp(). Builds every gun and all eight
   * interiors and leaves them showing for that one frame, so a steal never stutters.
   */
  prepare(): void {
    for (const id of Object.keys(COCKPITS) as CockpitId[]) this.cockpit.prepare(id);
    this.cockpit.reveal();
    this.hands.reveal();
    this.dress.reveal();
  }

  /**
   * Once per rendered frame, with either hands or cockpit. `sun` points from the world
   * towards its light; it swings across the gun as the player turns.
   */
  update(dt: number, world: THREE.PerspectiveCamera, sun: THREE.Vector3, show: { hands: HandsInput } | { cockpit: CockpitInput }): void {
    if (this.camera.aspect !== world.aspect) {
      this.camera.aspect = world.aspect;
      this.camera.updateProjectionMatrix();
    }
    const ratio = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / Math.tan(THREE.MathUtils.degToRad(world.fov / 2));
    this.hands.fovRatio = ratio;
    const seated = 'cockpit' in show;
    // The wreck around the boots is the cockpit that was on screen a moment ago
    if (!seated && this.cockpit.root.visible) this.hands.leaveTitan(this.cockpit.style.colors);
    this.cockpit.root.visible = seated;
    this.hands.root.visible = !seated;
    _v.copy(sun).normalize().applyQuaternion(_q.copy(world.quaternion).invert());
    let flash;
    if ('cockpit' in show) {
      this.cockpit.update(dt, show.cockpit);
      this.key.position.set(...this.cockpit.style.key).normalize().multiplyScalar(1.6).add(_v);
      flash = this.cockpit.flash;
    } else {
      this.hands.update(dt, show.hands);
      this.key.position.copy(HAND_KEY).multiplyScalar(1.3).add(_v);
      flash = this.hands.flash;
    }
    this.dress.update(dt, this.worn, seated ? this.cockpit.barrels() : this.hands.barrels());
    // One lamp does every job: muzzle flashes win, then the blast below an eject, then alarms
    if (flash.heat > 0) {
      this.flare.color.copy(flash.color);
      this.flare.position.copy(flash.root.position);
      this.flare.intensity = (seated ? 260 : 26) * flash.heat * (flash.calm ? 0.25 : 1);
    } else if (flash.charge > 0) {
      this.flare.color.copy(flash.color);
      this.flare.position.copy(flash.root.position);
      this.flare.intensity = 90 * flash.charge * flash.charge;
    } else if (!seated && this.hands.eject.blast > 0) {
      const { blast } = this.hands.eject;
      this.flare.color.setHex(0xff5a2a);
      this.flare.position.set(0, -1.2, -15);
      this.flare.intensity = 170 * blast * blast;
    } else {
      this.flare.color.setHex(0xff2a14);
      this.flare.position.set(4.4, -1.2, -6);
      this.flare.intensity = seated ? 5 * this.cockpit.alarm : 0;
    }
  }

  /** Where the current barrel appears to end, in the world, for tracers and smoke. */
  muzzle(world: THREE.PerspectiveCamera, out: THREE.Vector3): THREE.Vector3 {
    if (this.cockpit.root.visible) this.cockpit.muzzle(out);
    else this.hands.muzzle(out);
    return this.toWorld(world, out);
  }

  /** Where something in front of the player, in this scene's decimetres, appears to be in the world. Changes `out`. */
  toWorld(world: THREE.PerspectiveCamera, out: THREE.Vector3): THREE.Vector3 {
    out.multiplyScalar(1 / UNITS_PER_METRE);
    out.x /= this.hands.fovRatio;
    out.y /= this.hands.fovRatio;
    return world.localToWorld(out);
  }

  dispose(): void {
    this.hands.dispose();
    this.cockpit.dispose();
    this.dress.dispose();
  }
}
