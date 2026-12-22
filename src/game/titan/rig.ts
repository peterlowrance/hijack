import { newWeapon } from '../core/firing';
import type { WeaponState } from '../core/types';

/** What only titans have. Owned by the titan module; the view reads it. */
export interface TitanRig {
  /** The legs turn towards travel and the torso trails the aim. Shots use the aim, not the torso. */
  legYaw: number; torsoYaw: number;
  /** Metres walked. Footsteps, crushing and the walk cycle all read this one number. */
  stride: number;
  hatch: 'closed' | 'ripping' | 'open';
  weapon: WeaponState;
  /** One per bolted-on arm, in the order of `arms(body)` in core/use.ts. Step each with `{ arm }`. */
  arms: WeaponState[];
  dashReadyAt: number; stompReadyAt: number; powerReadyAt: number;
  /** Its driver is typing a code. */
  braced: boolean;
}

export const newTitanRig = (def: string): TitanRig => ({
  legYaw: 0, torsoYaw: 0, stride: 0, hatch: 'closed', weapon: newWeapon(def), arms: [],
  dashReadyAt: 0, stompReadyAt: 0, powerReadyAt: 0, braced: false,
});
