import type { Actor, Holder, WeaponState } from '../core/types';
import type { Vec } from '../core/vec';

/**
 * What the player is doing. Exactly one mode at a time, and only the current
 * mode's code may write the pilot's position.
 */
export type PlayerMode =
  | { k: 'foot' }
  | { k: 'hooked'; to: Vec | Actor; since: number; blocked: number }
  | { k: 'latched'; titan: Actor; rip: number }
  | { k: 'boarding'; titan: Actor; since: number }
  | { k: 'titan'; titan: Actor; code: { typed: number; lockedUntil: number } | null }
  | { k: 'ult'; titan: Actor; since: number }
  | { k: 'climbout'; titan: Actor; since: number }
  | { k: 'ripPart'; boss: Actor; part: string; rip: number }
  | { k: 'dead'; since: number };

export interface PlayerState {
  /** The build. holder.body is the pilot on foot and the titan while driving. */
  holder: Holder;
  /** The person. Has `seat` set while inside a titan. */
  pilot: Actor;
  mode: PlayerMode;
  /** Tick of the last press of each button that nothing has used yet, for input buffering. */
  pressedAt: Record<number, number>;
  guns: WeaponState[]; hand: number;
  jumps: number; dashes: number; dashUntil: number;
  /** Stays below normal after an eject, until a grapple, a dash or a landing. */
  gravity: number;
  bestChain: number;
}

export const newPlayer = (pilot: Actor): PlayerState => ({
  holder: pilot.holder, pilot, mode: { k: 'foot' }, pressedAt: {}, guns: [], hand: 0,
  jumps: 0, dashes: 0, dashUntil: 0, gravity: 24, bestChain: 0,
});
