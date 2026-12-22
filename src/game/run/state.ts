import type { BossId, Element, TitanId } from '../core/vocab';

/** Totals over every run. Decides what is unlocked. */
export interface Career {
  runs: number; wins: number; bestChain: number;
  /** Furthest room ever reached, 0 to 15. */
  deepest: number;
  stolen: Partial<Record<TitanId, number>>;
  bossKills: Partial<Record<BossId, number>>;
  boonsTaken: Partial<Record<Element, number>>;
}

export type Reward =
  | { kind: 'boon'; element: Element }
  | { kind: 'glue' } | { kind: 'gun' } | { kind: 'heal' }
  | { kind: 'gamble'; id: string };

export interface Door { reward: Reward; elite: boolean; arena: string }

/** One run, as plain JSON: ids and levels, never live objects. */
export interface RunState {
  seed: number;
  /** 0 to 15. Every fourth room is a boss. */
  room: number;
  hp: number; maxHp: number;
  guns: string[]; hand: number;
  upgrades: { id: string; level: number }[];
  /** What clearing this room pays. */
  reward: Reward | null;
  seenArenas: string[];
  /** Rolled when the run starts, so doors can tease them. */
  bossParts: Record<BossId, string[]>;
  rerolls: number; revives: number;
  bestChain: number;
}

export const newCareer = (): Career => ({ runs: 0, wins: 0, bestChain: 0, deepest: 0, stolen: {}, bossKills: {}, boonsTaken: {} });
