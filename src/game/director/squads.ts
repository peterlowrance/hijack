// What infantry arrives together. Squads, not single soldiers, are what make a
// fight readable: "a shield wall", "a swarm", "someone up there with a laser".
import { Content } from '../core/registry';
import type { EnemyDef } from '../core/types';
import { BIOMES, type BiomeId, type EnemyId } from '../core/vocab';
import type { Rng } from '../random';

export interface Squad {
  /** Who is in it. `more` fills up what is left of its money. */
  lead: Partial<Record<EnemyId, number>>;
  more?: EnemyId;
  /** Most of `more`. */
  most?: number;
  where: 'ground' | 'perch' | 'any' | 'air';
  weight: number;
  /** Most of this squad's first kind alive at once. */
  cap?: number;
}

const SQUADS: readonly Squad[] = [
  { lead: { grunt: 2 }, more: 'grunt', most: 3, where: 'any', weight: 5 },
  { lead: { shield: 1, grunt: 1 }, more: 'grunt', most: 2, where: 'ground', weight: 3, cap: 5 },
  { lead: { shield: 2 }, more: 'shield', most: 1, where: 'ground', weight: 1.2, cap: 5 },
  { lead: { climber: 5 }, more: 'climber', most: 7, where: 'ground', weight: 2.4, cap: 24 },
  { lead: { rocket: 1, grunt: 1 }, more: 'grunt', most: 1, where: 'any', weight: 2.6, cap: 4 },
  { lead: { rocket: 2 }, where: 'perch', weight: 1.4, cap: 4 },
  { lead: { drone: 2 }, more: 'drone', most: 2, where: 'air', weight: 2.6, cap: 8 },
  { lead: { sniper: 1 }, where: 'perch', weight: 2.6, cap: 3 },
  { lead: { sniper: 1, shield: 1 }, where: 'perch', weight: 1, cap: 3 },
  { lead: { engineer: 1, grunt: 1 }, more: 'grunt', most: 2, where: 'ground', weight: 2.4, cap: 2 },
];

/** Enemies met in this biome or an earlier one. */
export const introduced = (biome: BiomeId): Map<EnemyId, EnemyDef> => {
  const here = BIOMES.indexOf(biome);
  return new Map(Content.enemies.all.filter((e) => BIOMES.indexOf(e.from) <= here).map((e) => [e.id, e]));
};

export interface Muster { who: EnemyId[]; cost: number; where: Squad['where'] }

const priceOf = (s: Squad, known: ReadonlyMap<EnemyId, EnemyDef>): number => {
  let cost = 0;
  for (const id in s.lead) {
    const def = known.get(id as EnemyId);
    if (!def) return Infinity;
    cost += def.cost * s.lead[id as EnemyId];
  }
  return cost;
};

/**
 * A squad for at most `money`. `alive` says how many of each kind are already
 * out there, so the arena never fills up with snipers. The newest enemy of a
 * biome comes more often, so every biome is recognisable by who it sends.
 */
export function muster(rng: Rng, biome: BiomeId, known: ReadonlyMap<EnemyId, EnemyDef>, money: number, alive: (id: EnemyId) => number): Muster | null {
  const [squad] = rng.sample(SQUADS, 1, (s) => {
    const first = Object.keys(s.lead)[0] as EnemyId;
    if (priceOf(s, known) > money || (s.cap && alive(first) + s.lead[first] > s.cap)) return 0;
    return s.weight * (known.get(first).from === biome && biome !== 'shipyard' ? 1.7 : 1);
  });
  if (!squad) return null;
  const who = Object.entries(squad.lead).flatMap(([id, n]) => Array<EnemyId>(n).fill(id as EnemyId));
  let cost = priceOf(squad, known);
  const extra = squad.more && known.get(squad.more);
  for (let n = extra ? rng.int(squad.most + 1) : 0; n > 0 && cost + extra.cost <= money; n--) {
    who.push(extra.id);
    cost += extra.cost;
  }
  return { who, cost, where: squad.where };
}

/** The smallest thing that can still be bought, so a wave never ends with loose change it cannot spend. */
export const cheapest = (known: ReadonlyMap<EnemyId, EnemyDef>): number =>
  Math.min(...SQUADS.map((s) => priceOf(s, known)));
