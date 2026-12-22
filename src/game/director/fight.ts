// What the director remembers about the fight in progress. The HUD, music and
// voice may read it from `world.fight`; only the director changes it.
import type { Vec } from '../core/vec';
import type { EnemyId, TitanId } from '../core/vocab';
import type { RoomSpec } from '../run/state';
import type { Hazards } from './hazards';
import type { Opening } from './opening';

export interface Wave { budget: number; titans: number; when: 'start' | 'half' | 'clear' }

/** Somebody about to appear at a spot already checked to be free. */
export interface Arrival { def: EnemyId; at: Vec }

/** Something falling from the sky. Seen coming for `landsAt - calledAt` ticks. */
export interface Pod {
  readonly id: number;
  /** Where it comes down, at floor level. */
  readonly at: Vec;
  readonly calledAt: number; readonly landsAt: number;
  readonly titan: { def: TitanId; elite: boolean } | null;
  readonly squad: readonly Arrival[];
}

export interface Fight {
  readonly spec: RoomSpec;
  /** 'clear' means the doors are open. */
  stage: 'fight' | 'clear';
  readonly startedAt: number;
  clearedAt: number | null;
  readonly waves: readonly Wave[];
  /** Index into `waves`, and the tick that wave began. */
  wave: number; waveAt: number;
  /** Nobody new is sent before this tick: the breath between waves. */
  calmUntil: number;
  /** Infantry money left in this wave, and spent so far over the whole fight. */
  purse: number; spent: number;
  /** Titans this wave still has to send. */
  owed: number;
  eliteDue: boolean;
  nextSquadAt: number; nextTitanAt: number;
  arrivals: Arrival[]; pods: Pod[];
  /** The last titans sent, newest first, so the next one is something else. */
  recent: TitanId[];
  /** Tick each infantry spawn point was last used. */
  readonly usedAt: number[];
  /** 0 when quiet, 1 when everything is happening at once. For music. */
  intensity: number;
  /** Tick since only a few stragglers have been left. */
  quietSince: number | null;
  /** Id of the boss, and the last phase its reinforcements were sent for. */
  bossId: number | null; bossPhase: number;
  readonly hazards: Hazards;
  /** The lesson a player's very first fight begins with. Null once it is over, and in every other fight. */
  opening: Opening | null;
}

/** How much of the infantry has been sent, 0..1. Pressure rises with it. */
export function progress(f: Fight): number {
  let total = 0;
  for (const wave of f.waves) total += wave.budget;
  return total ? Math.min(1, f.spent / total) : 1;
}
