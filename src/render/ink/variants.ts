import * as THREE from 'three';
import { inkCrackMaterial, inkMaterial, inkScreenMaterial, type SurfaceRole } from './material';

/**
 * One tiny object per shader the ink look can need: every surface type, on every kind of
 * mesh three.js compiles differently, one-sided and double-sided. The foreground scene
 * has other lights and therefore other shaders, but never draws batches.
 *
 * Keep `materials` until the game ends: three.js deletes a shader with its last material.
 */
export function inkVariants(front: boolean): {
  objects: THREE.Object3D[]; group: THREE.Group; materials: THREE.Material[]; dispose(): void;
} {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1e-3, 0, 0, 0, 1e-3, 0], 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
  geometry.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(new Uint8Array(12), 4));
  geometry.setAttribute('skinWeight', new THREE.Uint8BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));

  const group = new THREE.Group();
  const objects: THREE.Object3D[] = [];
  const own: { dispose(): void }[] = [geometry];
  const materials: THREE.Material[] = [];
  const keep = (o: THREE.Mesh) => {
    o.castShadow = o.receiveShadow = !front;
    o.frustumCulled = false;
    group.add(o);
    objects.push(o);
  };
  const white = new THREE.Color(1, 1, 1);
  const still = new THREE.Matrix4();

  type Make = () => THREE.Material;
  const skinned = (make: Make) => {
    const mesh = new THREE.SkinnedMesh(geometry, make()), bone = new THREE.Bone();
    mesh.add(bone);
    mesh.bind(new THREE.Skeleton([bone]));
    own.push(mesh.skeleton);
    keep(mesh);
  };
  const instanced = (tinted: boolean) => (make: Make) => {
    const mesh = new THREE.InstancedMesh(geometry, make(), 1);
    mesh.setMatrixAt(0, still);
    if (tinted) mesh.setColorAt(0, white);
    own.push(mesh);
    keep(mesh);
  };
  const batched = (tinted: boolean) => (make: Make) => {
    const mesh = new THREE.BatchedMesh(1, 3, 0, make());
    const id = mesh.addInstance(mesh.addGeometry(geometry));
    mesh.setMatrixAt(id, still);
    if (tinted) mesh.setColorAt(id, white);
    own.push(mesh);
    keep(mesh);
  };
  const plain = (make: Make) => keep(new THREE.Mesh(geometry, make()));
  const bodies = [plain, skinned, instanced(false), instanced(true)];
  if (!front) bodies.push(batched(false), batched(true));

  // Every object has its own material, because three tracks readiness per material.
  const kept = (make: Make): Make => () => {
    const material = make();
    materials.push(material);
    return material;
  };
  const roles: SurfaceRole[] = ['armour', 'glow', 'signal', 'glass']; // armourDark and frame share armour's shader
  for (const role of roles) {
    for (const side of [THREE.FrontSide, THREE.DoubleSide]) {
      for (const body of bodies) body(kept(() => inkMaterial(role, { side })));
    }
  }
  if (front) {
    plain(kept(() => inkScreenMaterial({ color: 0xffffff })));
    plain(kept(() => inkCrackMaterial()));
  }
  return { objects, group, materials, dispose: () => own.forEach((o) => o.dispose()) };
}
