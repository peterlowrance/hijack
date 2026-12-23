// What infantry arrives together. Squads, not single soldiers, are what make a
// fight readable: "a shield wall", "a swarm", "someone up there with a laser".
import { Content } from '../core/registry';
import type { EnemyDef } from '../core/types';
import type { BiomeId, EnemyId } from '../core/vocab';
import type { Rng } from '../random';
import type { RoomSpec } from '../run/state';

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
  { lead: { harpooner: 1 }, more: 'grunt', most: 2, where: 'any', weight: 2.4, cap: 2 },
  { lead: { jetpack: 1 }, more: 'grunt', most: 2, where: 'any', weight: 1.6, cap: 4 },
  { lead: { jetpack: 2 }, where: 'perch', weight: 1.4, cap: 4 },
];

/**
 * What each place is known for, so that a fight there looks like no other: how many soldiers come (never far
 * from 1; `first` instead when a run starts there, 1 if left out), whose squads come more or less often than usual, and how many titans more are waiting and may be about at once.
 */
export const CHARACTER: Record<BiomeId, { crowd: number; first?: number; often: Partial<Record<EnemyId, number>>; titans?: number }> = {
  // Crowds of simple soldiers.
  shipyard: { crowd: 1.15, often: { grunt: 1.25, climber: 1.2, harpooner: 2.6, rocket: 0.4, drone: 0.4, sniper: 0.4, jetpack: 0.5 } },
  // Pressure: something is always flying at you.
  refinery: { crowd: 1, often: { drone: 2.6, rocket: 3, shield: 0.6, climber: 0.5, sniper: 0.4, harpooner: 0.6, jetpack: 0.6 } },
  // Few of them, up high, with a good view of you. A run that starts here has hardly any of those yet, so more riflemen come, or it would be the easy way in.
  skycity: { crowd: 0.85, first: 1.3, often: { sniper: 4, jetpack: 2.6, grunt: 0.7, shield: 0.5, climber: 0.25, rocket: 0.6, drone: 0.8, harpooner: 0.4 } },
  // Titans, and the people who keep them going.
  graveyard: { crowd: 0.9, titans: 1, often: { engineer: 2.6, climber: 0.8, drone: 0.7, rocket: 0.7, sniper: 0.6 } },
};
/** In the first place of a run, the most at once of the soldiers who live only there. */
export const FEW = 2;
/** Found only in some places, so not everybody has met one. */
export const isLocal = (e: EnemyDef): boolean => e.from !== 'anywhere';

/** Who may turn up: the ones found anywhere, and those who live in a place this run has been to, this one included. */
export const introduced = ({ visited }: Pick<RoomSpec, 'visited'>): Map<EnemyId, EnemyDef> =>
  new Map(Content.enemies.all.filter((e) => e.from === 'anywhere' || visited.indexOf(e.from) >= (e.veteran ? 1 : 0)).map((e) => [e.id, e]));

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

/** How many of a squad's leaders are locals. */
function locals(s: Squad, known: ReadonlyMap<EnemyId, EnemyDef>): number {
  let n = 0;
  for (const id in s.lead) if (isLocal(known.get(id as EnemyId))) n += s.lead[id as EnemyId];
  return n;
}

/**
 * A squad for at most `money`. `alive` says how many of each kind are already
 * out there, so the arena never fills up with snipers, and `few` how many more
 * locals may come. The place decides who comes often: see `CHARACTER`.
 */
export function muster(rng: Rng, biome: BiomeId, known: ReadonlyMap<EnemyId, EnemyDef>, money: number, alive: (id: EnemyId) => number, few = Infinity): Muster | null {
  const { often } = CHARACTER[biome];
  const [squad] = rng.sample(SQUADS, 1, (s) => {
    const first = Object.keys(s.lead)[0] as EnemyId;
    if (priceOf(s, known) > money || (s.cap && alive(first) + s.lead[first] > s.cap) || locals(s, known) > few) return 0;
    return s.weight * (often[first] ?? 1);
  });
  if (!squad) return null;
  const who = Object.entries(squad.lead).flatMap(([id, n]) => Array<EnemyId>(n).fill(id as EnemyId));
  let cost = priceOf(squad, known);
  const extra = squad.more && known.get(squad.more), most = extra && isLocal(extra) ? Math.min(squad.most, few - locals(squad, known)) : squad.most;
  for (let n = extra ? rng.int(most + 1) : 0; n > 0 && cost + extra.cost <= money; n--) {
    who.push(extra.id);
    cost += extra.cost;
  }
  return { who, cost, where: squad.where };
}

/** The smallest thing that can still be bought, so a wave never ends with loose change it cannot spend. */
export const cheapest = (known: ReadonlyMap<EnemyId, EnemyDef>): number =>
  Math.min(...SQUADS.map((s) => priceOf(s, known)));
