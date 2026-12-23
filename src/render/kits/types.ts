import type * as THREE from 'three';
import type { BiomeId } from '../ink';
import type { Atlas } from './atlas';
import type { Pen } from './pen';

export type V3 = readonly [number, number, number];
export type V2 = readonly [number, number];

/** What the renderer needs from an arena. ArenaLayout in src/game/core/types.ts fits as it is. */
export interface ArenaPlan {
  id: string;
  biome: string;
  size: Xyz;
  /** solids[i] is drawn as looks[i]. */
  solids: readonly PlanSolid[];
  looks: readonly string[];
  props: readonly { look: string; at: Xyz; yaw: number }[];
  doors: readonly { at: Xyz; yaw: number }[];
}
export interface Xyz { x: number; y: number; z: number }
export interface PlanSolid { c: Xyz; h: Xyz; yaw?: number; pitch?: number; hp?: number }

/**
 * The four inks a kit draws with. `main` and `accent` are batched per piece, so
 * pieces can break. `ground` and `lamp` are welded into one mesh per arena.
 */
export type Surface = 'main' | 'accent' | 'ground' | 'lamp';

export interface LookContext {
  /** Full size of the collision box. */
  w: number; h: number; d: number;
  rnd: () => number;
  atlas: Atlas;
  /** Is this local point inside another solid? Used to leave gaps in railings. */
  occupied(x: number, y: number, z: number): boolean;
}
/**
 * Draws one collision box. The origin is the middle of the box's floor, so the
 * visible surface must fill x -w/2..w/2, y 0..h, z -d/2..d/2. Trim may stand
 * proud by up to 0.15 m; railings, snow and icicles may go further because
 * running through them looks fine.
 */
export type Look = (pen: Pen, box: LookContext) => void;
/** Scenery without collision, standing at the origin and facing +z. */
export type Prop = (pen: Pen, ctx: { rnd: () => number; atlas: Atlas }) => void;

export interface Breakable {
  draw: Look;
  /** How many pieces it bursts into, 6 to 16. */
  chunks: number;
  /** What the small bits thrown around with the chunks are made of. */
  bits: BitKind;
}
export type BitKind = 'metal' | 'ice' | 'concrete';

export interface BackdropContext {
  /** The arena's. */
  id: string;
  size: Xyz;
  doors: ArenaPlan['doors'];
  rnd: () => number;
  atlas: Atlas;
  /** Stands right at the arena's edge and casts shadows. Each named section is culled on its own. */
  near: (section: string) => Pen;
  /** The far skyline: no shadows. */
  far: Pen;
}

/** Everything that makes a biome look like itself. Add a biome by writing one of these. */
export interface Kit {
  biome: BiomeId;
  /** Points from the scene towards the sun. */
  sun: V3;
  /** Paints named cells that looks can print on a face. */
  paintAtlas(atlas: Atlas): void;
  /** Paints the arena floor. One canvas unit is one metre, origin at the arena's centre, z down. */
  paintGround(g: CanvasRenderingContext2D, plan: ArenaPlan, rnd: () => number): void;
  /** Never break. Must include 'floor', 'block', 'wallrun' and 'ramp'. */
  solids: Record<string, Look>;
  breakables: Record<string, Breakable>;
  props: Record<string, Prop>;
  door: {
    /** The frame around an exit, and one of its two sliding leaves (drawn at x 0..width/2). */
    frame: Prop; leaf: Prop;
    /** How far a leaf slides, metres. */
    travel: number;
    /** Drawn in the 'lamp' surface only. `sign` is always there and changes colour; `light` fills the way out and widens with the gap. */
    sign: Prop; light: Prop;
    colors: { shut: THREE.ColorRepresentation; open: THREE.ColorRepresentation; light: THREE.ColorRepresentation };
  };
  /** Yield after each big piece: that is where a long build may pause for a frame. */
  backdrop(ctx: BackdropContext): Generator<void>;
  /** Something moving all around and below the arena, with a shader of its own. One mesh, and it needs no updates. */
  air?(size: Xyz): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Colour of floodlights and lit windows. */
  lamp: THREE.ColorRepresentation;
}
