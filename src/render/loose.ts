import * as THREE from 'three';
import type { WorldView } from '../game/core/world';
import { quietInk } from './ink/material';
import { floorUnder, type Frame, type ViewPart } from './part';
import type { DetachedPart } from './titan';

/** Seconds a torn-off piece lies around, and how long it takes to sink away. */
const LIE = 7, SINK = 1.5;
/** Most pieces at once: each is a few draw calls of its own. */
const MOST = 10;

interface Piece { part: DetachedPart; vel: THREE.Vector3; spin: THREE.Vector3; rate: number; age: number; still: boolean }

const turn = new THREE.Quaternion(), offset = new THREE.Vector3();

/** Hatches, plates and arms that have been torn off. They fly, bounce, lie there and sink. Only for show. */
export class LooseParts implements ViewPart {
  readonly group = new THREE.Group();
  private readonly pieces: Piece[] = [];

  /** Takes over a piece and throws it. */
  fling(part: DetachedPart | null, vel: { x: number; y: number; z: number }, spin = 6): void {
    if (!part) return;
    if (this.pieces.length >= MOST) this.drop(0);
    this.group.add(part.object);
    part.object.traverse((o) => { const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; if (mesh.isMesh) mesh.material = quietInk(mesh.material); });
    const axis = new THREE.Vector3(vel.z, 0.3, -vel.x);
    if (axis.lengthSq() < 0.2) axis.set(1, 0.3, 0);
    this.pieces.push({ part, vel: new THREE.Vector3(vel.x, vel.y, vel.z), spin: axis.normalize(), rate: spin, age: 0, still: false });
  }

  sync({ w, gameDt: dt }: Frame): void {
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      p.age += dt;
      if (p.still) {
        if (p.age > LIE) p.part.object.position.y -= (dt / SINK) * p.part.radius * 1.4;
        if (p.age > LIE + SINK) this.drop(i);
      } else this.fly(p, w, dt);
    }
  }

  private fly(p: Piece, w: WorldView, dt: number): void {
    const { object, centre, radius } = p.part;
    p.vel.y -= 22 * dt;
    // The piece turns about its middle, not about the joint it came off.
    turn.setFromAxisAngle(p.spin, p.rate * dt);
    offset.subVectors(object.position, centre).applyQuaternion(turn);
    centre.addScaledVector(p.vel, dt);
    object.position.addVectors(centre, offset);
    object.quaternion.premultiply(turn);
    const floor = floorUnder(w, centre.x, centre.y, centre.z, -30) + radius * 0.45;
    if (centre.y >= floor || p.vel.y > 0) return;
    object.position.y += floor - centre.y;
    centre.y = floor;
    p.vel.multiplyScalar(0.5);
    p.vel.y = -p.vel.y * 0.7;
    p.rate *= 0.5;
    if (p.vel.y < 1.2) { p.still = true; p.age = 0; }
  }

  private drop(i: number): void {
    const [p] = this.pieces.splice(i, 1);
    p.part.object.removeFromParent();
    p.part.dispose();
  }

  clear(): void {
    while (this.pieces.length) this.drop(0);
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }
}
