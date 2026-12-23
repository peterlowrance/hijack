// The shapes a run is made of. Types and blank values only; the rules are in the files next door.
import type { BiomeId, BossId, Element, TitanId } from '../core/vocab';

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

/** A gun you carry. Its mark is how many places in you found it. */
export interface Gun { id: string; mark: number }

/** One run, as plain JSON: ids and levels, never live objects. */
export interface RunState {
  seed: number;
  /** Harder mode, 0 is standard. See MODES in run/modes.ts. */
  mode: number;
  /** 0 to 15. Every fourth room is a boss. */
  room: number;
  /** The places in the order this run visits them. The Graveyard is always last. Set when the run starts: see run/rooms.ts. */
  order: BiomeId[];
  /** The stretch still to be run before this room, a boss's. Null once it is behind you, and in every other room. */
  sprint: string | null;
  /** Rooms beaten so far. */
  cleared: number;
  arena: string;
  /** What clearing this room pays, and whether an elite titan is in it. */
  reward: Reward; elite: boolean;
  hp: number; maxHp: number;
  guns: Gun[]; hand: number;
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
  /** How many places came before this one, 0 to 3. Everything that gets harder over a run goes by this, never by the place itself. */
  stage: number;
  /** The places seen so far this run, this one last. Soldiers met there may turn up here. */
  visited: readonly BiomeId[];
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
  /** Set when this arena changes before its last wave. The number decides which version of that. See director/change.ts. */
  change?: number;
}

export const newCareer = (): Career =>
  ({ runs: 0, wins: 0, bestChain: 0, deepest: 0, kills: 0, stolen: {}, bossKills: {}, boonsTaken: {} });
