import type { TitanId } from '../../src/game/core/vocab';
import type { Results } from '../../src/game/run/session';
import { newTally } from '../../src/game/run/tally';

/** The end of a run: dead in the first room of the shipyard, unless told otherwise. */
export const ended = (o: Partial<Results> & { by?: string; stolen?: Partial<Record<TitanId, number>> } = {}): Results => ({
  won: false, quit: false, room: 0, reached: o.room ?? 0, biome: 'shipyard', bestChain: 0, ...o, tally: { ...newTally(), lastHurtBy: o.by ?? null, stolen: o.stolen ?? {} },
} as Results);
