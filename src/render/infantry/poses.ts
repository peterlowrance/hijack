import * as THREE from 'three';

/** Baked animation sets, one per skeleton-and-weapon. */
export type SetId = 'rifle' | 'sniper' | 'rocket' | 'shield' | 'climber' | 'drone';

export interface PoseClip {
  /** First texture row. */
  first: number;
  frames: number;
  fps: number;
  loop?: boolean;
  /** Metres one loop covers, for clips that walk. */
  stride: number;
}

export interface PoseSet {
  offset: number;
  width: number;
  height: number;
  /** Index of the first upper-body bone. */
  top: number;
  bones: string[];
  /** Joint positions in the stance the models are drawn in. */
  joints: Record<string, [number, number, number]>;
  clips: Record<string, PoseClip>;
  /** Barrel end in weapon space. */
  muzzle?: [number, number, number];
}

export interface PoseLibrary {
  sets: Record<SetId, PoseSet>;
  data: Uint16Array;
  textures: Record<SetId, THREE.DataTexture>;
  dispose(): void;
}

/** `base` is the folder written by scripts/assets/infantry.mjs. */
export async function loadPoses(base = 'assets/infantry'): Promise<PoseLibrary> {
  const get = async (file: string) => {
    const r = await fetch(`${base}/${file}`);
    if (!r.ok) throw new Error(`${file}: ${r.status}`);
    return r;
  };
  const [sets, bin] = await Promise.all([
    get('poses.json').then((r) => r.json() as Promise<Record<SetId, PoseSet>>),
    get('poses.bin').then((r) => r.arrayBuffer()),
  ]);
  const data = new Uint16Array(bin);
  const textures = {} as Record<SetId, THREE.DataTexture>;
  for (const id of Object.keys(sets) as SetId[]) {
    const s = sets[id];
    const size = s.width * s.height * 4;
    const t = new THREE.DataTexture(data.subarray(s.offset, s.offset + size), s.width, s.height, THREE.RGBAFormat, THREE.HalfFloatType);
    t.needsUpdate = true;
    textures[id] = t;
  }
  return { sets, data, textures, dispose: () => Object.values(textures).forEach((t) => t.dispose()) };
}
