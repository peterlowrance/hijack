import type { WeaponState } from '../core/types';

/** What only infantry, climbers and drones have. Owned by the enemies module. */
export interface TroopRig {
  /** Current brain state and the tick it began. */
  state: string; since: number;
  weapon: WeaponState | null;
  /** A climber hanging off this titan. */
  clingTo: number | null;
}

export const newTroopRig = (start: string): TroopRig => ({ state: start, since: 0, weapon: null, clingTo: null });
