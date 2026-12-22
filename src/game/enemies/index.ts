import type { World } from '../core/world';
import { move } from './move';
import { think } from './think';

/** Runs each brain and writes `intent` for infantry, climbers and drones. Enemy titans have their own pilots in src/game/titan. */
export function thinkEnemies(w: World): void { think(w); }

/** Moves infantry, climbers and drones by their `intent` and fires their weapons. */
export function stepTroops(w: World): void { move(w); }
