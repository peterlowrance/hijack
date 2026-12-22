import type { PartSlot } from '../core/types';
import type { Vec } from '../core/vec';

/** What only bosses have. The parts it carries are in `actor.fitted`. */
export interface BossRig {
  phase: number;
  ultReadyAt: number;
  /** Set once it is dead: the parts glowing on the wreck, for the player to rip. */
  wreck: { part: string; slot: PartSlot; at: Vec }[] | null;
}

export const newBossRig = (): BossRig => ({ phase: 0, ultReadyAt: 0, wreck: null });
