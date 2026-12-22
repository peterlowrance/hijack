// The shapes a run is made of. Types and blank values only; the rules are in the files next door.
import type { BossId, Element, TitanId } from '../core/vocab';

/** Totals over every run. Decides what is unlocked. */
export interface Career {
  runs: number; wins: number; bestChain: number;
  /** Furthest room ever reached, 0 to 15. */
  deepest: number;
  kills: number;
  stolen: Partial<Record<TitanId, number>>;
  bossKills: Partial<Record<BossId, number>>;
  boonsTaken: Partial<Record<Element, number>>;
}

export type Reward =
  | { kind: 'boon'; element: Element }
  | { kind: 'glue' } | { kind: 'gun' } | { kind: 'heal' }
  /** Taken on by walking through the door, so its good and bad sides both count in that fight. */
  | { kind: 'gamble'; id: string }
  /** A boss is behind this door. You tear one of these three parts off its wreck. */
  | { kind: 'part'; boss: BossId; parts: string[] };

export interface Door {
  reward: Reward;
  /** An elite titan is in this fight, and beating the room pays a passive as well. */
  elite: boolean;
  arena: string;
}

/** One run, as plain JSON: ids and levels, never live objects. */
export interface RunState {
  seed: number;
  /** Harder mode, 0 is standard. See MODES in run/modes.ts. */
  mode: number;
  /** 0 to 15. Every fourth room is a boss. */
  room: number;
  /** Rooms beaten so far. */
  cleared: number;
  arena: string;
  /** What clearing this room pays, and whether an elite titan is in it. */
  reward: Reward; elite: boolean;
  hp: number; maxHp: number;
  guns: string[]; hand: number;
  upgrades: { id: string; level: number }[];
  seenArenas: string[];
  /** Rolled when the run starts, so doors can tease them. */
  bossParts: Record<BossId, string[]>;
  boosts: string[];
  rerolls: number; revives: number;
  bestChain: number;
}

/**
 * Everything the director and the boss need to know about the room they are
 * about to fill. The session makes one for every room.
 */
export interface RoomSpec {
  /** 0 to 15. */
  room: number;
  elite: boolean;
  /** Which boss is in here, and the parts it carries. Null in an ordinary arena. */
  boss: { id: BossId; parts: string[] } | null;
  /** Multiplies every wave's infantry budget. */
  budget: number;
  /** Multiplies the hull of titans, enemy ones and so the ones you steal. Bosses keep their own. */
  hull: number;
  /** Titans that may appear: unlocked ones only. */
  titans: TitanId[];
  /** A player's very first fight: it starts gently and brings one new thing at a time. See director/opening.ts. */
  opening?: boolean;
}

export const newCareer = (): Career =>
  ({ runs: 0, wins: 0, bestChain: 0, deepest: 0, kills: 0, stolen: {}, bossKills: {}, boonsTaken: {} });
