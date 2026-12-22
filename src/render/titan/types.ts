import type * as THREE from 'three';
import type { BiomeId, InkRampColors } from '../ink';
import type { Builder, Mounts } from './blueprint';

/**
 * What a surface is, not what it looks like. 'signal' is the reserved hot
 * magenta for things the player can rip; 'glow' carries element colours.
 */
export type SurfaceRole = 'armour' | 'armourDark' | 'frame' | 'glass' | 'signal' | 'glow';
export const SURFACE_ROLES: readonly SurfaceRole[] = ['armour', 'armourDark', 'frame', 'glass', 'signal', 'glow'];

export type MaterialFactory = (role: SurfaceRole) => THREE.Material;

export type V2 = [number, number];
export type V3 = [number, number, number];
export type Side = 'L' | 'R';

export type TorsoKind = 'bulk' | 'lean' | 'boiler' | 'saucer';
export type LegKind = 'pillar' | 'strider' | 'quad';
export type ArmKind = 'minigun' | 'fist' | 'claw' | 'talon' | 'bracer' | 'railgun' | 'flamer' | 'blade' | 'shield' | 'shotgun' | 'bombs' | 'none';
export type PauldronKind = 'dome' | 'slab' | 'fin' | 'disc' | 'bombs' | 'none';
export type BackKind = 'exhausts' | 'racks' | 'tanks' | 'coils' | 'jets' | 'mast' | 'fins';

export interface ArmRecipe {
  kind: ArmKind;
  pauldron: PauldronKind;
  /** A drawing of its own. `kind` then only says how the arm is held and what it does in a fight. */
  custom?: ArmBuild;
}

/** Draws one arm below the shoulder. Work on the left arm: `mirror` goes to the pen, `side` to `mirrorPos`. */
export interface ArmBuild {
  upperLen: number;
  /** The forearm points at the target like a gun. */
  aims: boolean;
  /** Replaces the standard upper arm. */
  upper?: (b: Builder, upper: string, mirror: boolean) => void;
  /** Draws onto the forearm, which hangs along -y; returns the muzzle, or the knuckles, in forearm space. */
  draw: (b: Builder, fore: string, side: Side, mirror: boolean, slim: number) => { muzzle: V3; spin?: string };
}

/**
 * The titan's own four flat inks, [ink, shade, mid, light], and the colour of
 * its energy parts. `value` shifts how much of the armour prints in `light`.
 */
export interface TitanPaint {
  body: InkRampColors;
  /** Second family for 'armourDark' plates; defaults to `body`. */
  dark?: InkRampColors;
  /** Third family for the bare machine, 'frame'; defaults to `body`. Its first ink also draws the panel lines. */
  frame?: InkRampColors;
  glow: number;
  value: number;
  /** Biomes whose scenery `body` would disappear into, and what the titan wears there. */
  biomes?: Partial<Record<BiomeId, InkRampColors>>;
}

export interface TitanRecipe {
  id: string;
  name: string;
  /** `custom` draws it instead. The body needs a 'chest' node, which exists already; hatch, pilot and reactor are optional. */
  torso: { kind: TorsoKind; width?: number; custom?: (b: Builder) => Mounts };
  /** `reverse` bends the knees backwards. `custom` draws them instead and has to push a `LegDef` for each. */
  legs: { kind: LegKind; bulk?: number; reverse?: boolean; custom?: (b: Builder) => void };
  armL: ArmRecipe;
  armR: ArmRecipe;
  /** 'none' for a body that brings its own. */
  back: { kind: BackKind | 'none' };
  /** Where torn-off boss parts bolt on, when the usual places are taken. See `Builder.seat`. */
  seats?: Partial<Record<SeatId, SeatDef>>;
  /**
   * Metres and radians. `lean` pitches the torso forward at rest. `crouch` is
   * spare leg length, so the knees stay bent. `stride` puts the left foot
   * forward and the right one back.
   */
  stance: { hipHeight: number; spread: number; lean: number; crouch?: number; stride?: number };
  paint: TitanPaint;
}

/** Boss parts of one slot fill seats 0, 1, 2 in that order. Legs have a set on each shin, plus one under each foot. */
export type SeatId = `arm${0 | 1 | 2}` | `core${0 | 1 | 2}` | `shin${Side}${0 | 1 | 2}` | `foot${Side}`;
export interface SeatDef {
  /** Defaults to the chest. */
  node?: string;
  pos: V3;
  rot?: V3;
  /** Size of a part here; 1 is the size it was drawn at. */
  scale?: number;
}

export interface NodeDef {
  name: string;
  parent: string | null;
  pos: V3;
  rot: V3;
}

export interface LegDef {
  id: string;
  thigh: string;
  shin: string;
  foot: string;
  /** Hip joint in hips space. */
  hip: V3;
  /** Resting foot position on the ground, in root space. */
  rest: V3;
  /** Resting foot yaw relative to the root. */
  yaw: number;
  thighLen: number;
  shinLen: number;
  /** Height of the ankle above the sole. */
  ankle: number;
  /** Direction the knee bends towards, in root space. */
  pole: V3;
  /** 1 when the armour's front faces the pole, -1 when it faces away. */
  front: 1 | -1;
  /** Legs in the same group swing together. */
  group: 0 | 1;
  /** Height of the sole above the ground line while the body is in the air. Left out, the feet tuck up under it. */
  hang?: number;
}

export interface ArmDef {
  side: Side;
  kind: ArmKind;
  upper: string;
  fore: string;
  pauldron: string | null;
  /** The weapon points down the forearm at the aim target. */
  aims: boolean;
  /** Elbow to muzzle, metres. */
  reach: number;
  /** Node that spins with the cannon, if any. */
  spin: string | null;
}

export interface PistonDef {
  sleeve: string;
  rod: string;
}

export interface SocketDef {
  name: string;
  node: string;
  pos: V3;
  rot: V3;
  scale?: number;
}

export interface WeakPointDef {
  name: string;
  node: string;
  pos: V3;
  radius: number;
  /** 'rip' is torn off by the pilot, 'shoot' is damaged by weapons. */
  kind: 'rip' | 'shoot';
}
