import type * as THREE from 'three';
import type { PartSlot } from '../../game/core/types';
import type { Builder, TitanRecipe, V3 } from '../titan';

export interface BossLook {
  recipe: TitanRecipe;
  /** Moves what the titan animator knows nothing about, once a frame. Seconds. */
  move?(node: (name: string) => THREE.Object3D, time: number): void;
}

/** What a moving part knows. Seconds. */
export interface PartMotion {
  time: number;
  /** Since it last fired; large when it never has. */
  sinceFire: number;
  /** How far its shot goes, in the part's own units. */
  reach: number;
  /** Seen through the cockpit window: keep long pieces level, or they leave the picture. */
  level: boolean;
}

export interface PartLook {
  slot: PartSlot;
  /**
   * Draws on `base`; legs also get a `foot` node, on the sole with +z to the toes.
   * Extra nodes hang off `base` and must have a name that starts with it.
   */
  draw(b: Builder, base: string, foot: string, mirror: boolean): void;
  /** Turns its moving nodes; `node('Fan')` is the node called `${base}Fan`. */
  move?(node: (name: string) => THREE.Object3D, s: PartMotion): void;
  /** Where shots leave, in the part's own space. */
  muzzle?: V3;
  /** Changes how it sits between the two hands. Decimetres in the hands' own space, radians. */
  hold?: { at?: V3; turn?: V3; scale?: number };
}

export const bossLook = (look: BossLook): BossLook => look;
export const partLook = (look: PartLook): PartLook => look;

export interface Shelf<T> {
  readonly ids: readonly string[];
  get(id: string): T;
  has(id: string): boolean;
}

/** Turns what `import.meta.glob` found into a lookup by file name. */
export function register<T>(what: string, files: Record<string, unknown>): Shelf<T> {
  const found = new Map<string, T>();
  for (const path of Object.keys(files).sort()) {
    const look = (files[path] as { default?: T }).default;
    if (!look) throw new Error(`${path}: needs a default export made with ${what}Look()`);
    found.set(path.match(/([^/]+)\.ts$/)[1], look);
  }
  return {
    ids: [...found.keys()],
    has: (id) => found.has(id),
    get(id) {
      const look = found.get(id);
      if (!look) throw new Error(`no ${what} model called "${id}": add src/render/models/${what === 'boss' ? 'bosses' : 'parts'}/${id}.ts`);
      return look;
    },
  };
}
