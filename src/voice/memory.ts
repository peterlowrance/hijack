// What the crew remembers from one run to the next. Plain JSON: the app keeps it in
// `save.settings.story`, so the save itself does not change shape. No sound and no
// pictures in here.
import { BIOMES, BOSSES, ENEMIES, TITANS, type BiomeId, type BossId, type TitanId } from '../game/core/vocab';
import { stageOf } from '../game/run/rooms';
import type { Results } from '../game/run/session';

export interface LastRun {
  end: 'won' | 'quit' | 'dead';
  /** What landed the last blow: an enemy, a titan, a boss or 'acid'. Null when nobody did. */
  killer: string | null;
  /** The same one ended the run before as well. */
  twice: boolean;
  biome: BiomeId;
  /** Whose room it ended in. Null when it was not a boss's, or the boss had not been reached. */
  boss: BossId | null;
  /** 0 to 15, and whether that is further than ever before. */
  room: number; record: boolean;
  chain: number;
  /** Hacked most often, and more than once. */
  titan: TitanId | null;
}
export interface Memory {
  /** Ids of the chapters and private stories heard to the end. */
  told: string[];
  /** A chapter for the results screen that the player did not stay for. */
  owed: string | null;
  /** How many lines have ever been said. */
  count: number;
  /** For each line how often it was said, and which number in that count it had the last time. */
  said: Record<string, [times: number, last: number]>;
  last: LastRun | null;
  /** Bosses that beat the player the last time they met. */
  lost: BossId[];
}

export const newMemory = (): Memory => ({ told: [], owed: null, count: 0, said: {}, last: null, lost: [] });

/** Never throws: anything missing or damaged is a crew that has never met you. */
export function readMemory(raw: unknown): Memory {
  const m = raw as Memory;
  try { return whole(m) ? m : newMemory(); } catch { return newMemory(); }
}
const whole = (m: Memory): boolean =>
  texts(m.told) && (m.owed === null || typeof m.owed === 'string') && texts(m.lost) && Number.isFinite(m.count) && plain(m.said) && Object.values(m.said).every((s) => s.length === 2 && s.every(Number.isFinite))
  && (m.last === null || (['won', 'quit', 'dead'].includes(m.last.end) && BIOMES.includes(m.last.biome) && [m.last.room, m.last.chain].every(Number.isFinite)
    && [m.last.killer, m.last.boss, m.last.titan].every((id) => id === null || typeof id === 'string')));
const texts = (list: unknown): boolean => Array.isArray(list) && list.every((t) => typeof t === 'string');
const plain = (o: unknown): boolean => !!o && typeof o === 'object' && !Array.isArray(o);

/** Counts a line. */
export function note(m: Memory, id: string): void {
  m.said[id] = [timesOf(m, id) + 1, ++m.count];
}
export const timesOf = (m: Memory, id: string): number => m.said[id]?.[0] ?? 0;
/** The higher, the more recent. 0 for never. */
export const lastOf = (m: Memory, id: string): number => m.said[id]?.[1] ?? 0;

/** The end of a run. `boss` is the one whose room it was, if it had come to that. `deepest` is the furthest room before this run, null if it was the first. */
export function remember(m: Memory, r: Results, boss: BossId | null, deepest: number | null): void {
  const end = r.won ? 'won' : r.quit ? 'quit' : 'dead', killer = end === 'dead' ? killerOf(r.tally.lastHurtBy) : null;
  const [most] = (Object.entries(r.tally.stolen) as [TitanId, number][]).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]);
  m.last = {
    end, killer, twice: killer !== null && killer === m.last?.killer, biome: r.biome, boss, room: r.room, record: deepest !== null && r.reached > deepest,
    chain: r.bestChain, titan: most?.[0] ?? null,
  };
  if (!boss) return;
  if (end === 'dead') m.lost = [...m.lost.filter((b) => b !== boss), boss];
  if (end === 'won') beaten(m, boss);
}
export function beaten(m: Memory, boss: BossId): void {
  m.lost = m.lost.filter((b) => b !== boss);
}
/** The place itself is called 'arena' in the tally. Your own explosions are nobody's fault. */
function killerOf(id: string | null): string | null {
  if (id === 'arena') return 'acid';
  return ([...ENEMIES, ...TITANS, ...BOSSES] as string[]).includes(id) ? id : null;
}

/** Steals in a row, without landing, that are worth a word the next time. */
const LONG_CHAIN = 4;
/** What the last run gives them to talk about, most particular first. `wins` counts every run ever won. */
export function lookBack(last: LastRun | null, wins: number): string[] {
  const say = (...of: (string | false)[]): string[] => of.filter((s): s is string => !!s);
  if (!last) return ['new-run'];
  const { killer, titan } = last, always = say(titan && `back-titan-${titan}`, 'new-run'), chain = last.chain >= LONG_CHAIN && 'back-chain';
  if (last.end === 'quit') return say('back-quit', ...always);
  if (last.end === 'won') return say(wins > 1 ? 'back-won-again' : 'back-won', chain, ...always);
  const by = (TITANS as readonly string[]).includes(killer) ? 'titan' : (BOSSES as readonly string[]).includes(killer) ? null : killer;
  return say(
    last.twice && 'back-same', last.boss && `back-boss-${last.boss}`, by && `back-killer-${by}`, chain, last.record && 'back-best',
    stageOf(last.room) === 0 && 'back-early', last.biome === 'graveyard' && 'back-late', ...always,
  );
}
