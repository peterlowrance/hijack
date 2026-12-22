import type * as THREE from 'three';
import type { BiomeId, InkRampColors } from '../ink';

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
}

/**
 * The titan's own four flat inks, [ink, shade, mid, light], and the colour of
 * its energy parts. `value` shifts how much of the armour prints in `light`.
 */
export interface TitanPaint {
  body: InkRampColors;
  /** Second family for 'armourDark' plates; defaults to `body`. */
  dark?: InkRampColors;
  glow: number;
  value: number;
  /** Biomes whose scenery `body` would disappear into, and what the titan wears there. */
  biomes?: Partial<Record<BiomeId, InkRampColors>>;
}

export interface TitanRecipe {
  id: string;
  name: string;
  torso: { kind: TorsoKind; width?: number };
  /** `reverse` bends the knees backwards. */
  legs: { kind: LegKind; bulk?: number; reverse?: boolean };
  armL: ArmRecipe;
  armR: ArmRecipe;
  back: { kind: BackKind };
  /**
   * Metres and radians. `lean` pitches the torso forward at rest. `crouch` is
   * spare leg length, so the knees stay bent. `stride` puts the left foot
   * forward and the right one back.
   */
  stance: { hipHeight: number; spread: number; lean: number; crouch?: number; stride?: number };
  paint: TitanPaint;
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
}

export interface WeakPointDef {
  name: string;
  node: string;
  pos: V3;
  radius: number;
  /** 'rip' is torn off by the pilot, 'shoot' is damaged by weapons. */
  kind: 'rip' | 'shoot';
}
