import * as THREE from 'three';
import type { KitAssets } from '../kits';
import { bucketGeometry, Pen } from '../kits/pen';
import type { Surface } from '../kits/types';

/** One thing on the stage. Things with the same `key` share one drawing. `painted`: where it stands or lies when the arena's own floor paint shows on it. */
export interface Item { key: string; draw: (pen: Pen) => void; at: THREE.Matrix4; painted?: THREE.Matrix4 }
/** The arena's floor: its ink, and how to lay its painting over a drawing that stands at `place`. */
export interface Floor { ink: THREE.Material; paint(g: THREE.BufferGeometry, place: THREE.Matrix4): void }

const SURFACES: readonly Surface[] = ['main', 'accent', 'ground', 'lamp'];
const reach = new THREE.Sphere();

/** Where an item stands: `turn` about y first, then `tip` about its own x. */
export const spot = (x: number, y: number, z: number, turn = 0, tip = 0): THREE.Matrix4 =>
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tip, turn, 0, 'YXZ')).setPosition(x, y, z);

/**
 * Many things in a few draw calls: one batch per ink, and whatever is behind the player is skipped.
 * Moving the group moves all of them; `put` moves one.
 */
export class Stage {
  readonly group = new THREE.Group();
  private readonly batches: { mesh: THREE.BatchedMesh; ids: (number | undefined)[] }[] = [];

  /** Every yield is a point where a long build may pause. `shadows`: 'taken' lie on it, but it throws none. `lamp` is what its lights are drawn with. Without a `floor`, snow and sand are plain light paint. */
  static *build(items: readonly Item[], assets: KitAssets, shadows: boolean | 'taken', lamp: THREE.Material = assets.materials.lamp, floor?: Floor): Generator<void, Stage> {
    const stage = new Stage(), pens = new Map<string, Pen>();
    for (const { key, draw } of items) {
      if (pens.has(key)) continue;
      const pen = new Pen(assets.atlas);
      draw(pen);
      pens.set(key, pen);
      yield;
    }
    for (const surface of SURFACES) {
      const bucket = (key: string) => { const b = pens.get(key).buckets.get(surface); return b?.index.length ? b : null; };
      const keys = [...pens.keys()].filter(bucket), used = items.filter((i) => bucket(i.key));
      if (!used.length) continue;
      const sum = (f: 'part' | 'index') => keys.reduce((n, k) => n + bucket(k)[f].length, 0);
      const ink = surface === 'lamp' ? lamp : surface !== 'ground' ? assets.materials[surface] : floor?.ink ?? assets.materials.main;
      const mesh = new THREE.BatchedMesh(used.length, sum('part'), sum('index'), ink), geometry = new Map<string, number>();
      for (const k of keys) {
        const g = bucketGeometry(bucket(k));
        if (surface === 'ground' && floor) { const { at, painted } = used.find((i) => i.key === k); floor.paint(g, painted ?? at); }
        geometry.set(k, mesh.addGeometry(g));
        mesh.getBoundingSphereAt(geometry.get(k), reach);
        g.dispose();
        yield;
      }
      const ids = items.map(({ key, at }) => {
        if (!geometry.has(key)) return undefined;
        const id = mesh.addInstance(geometry.get(key));
        mesh.setMatrixAt(id, at);
        return id;
      });
      mesh.castShadow = shadows === true && surface !== 'lamp' && !(surface === 'ground' && floor);
      mesh.receiveShadow = !!shadows;
      mesh.frustumCulled = false;
      mesh.name = `stage-${surface}`;
      stage.batches.push({ mesh, ids });
      stage.group.add(mesh);
    }
    return stage;
  }

  put(item: number, at: THREE.Matrix4): void {
    for (const { mesh, ids } of this.batches) if (ids[item] !== undefined) mesh.setMatrixAt(ids[item], at);
  }

  show(item: number, on: boolean): void {
    for (const { mesh, ids } of this.batches) if (ids[item] !== undefined) mesh.setVisibleAt(ids[item], on);
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const { mesh } of this.batches) mesh.dispose();
  }
}
