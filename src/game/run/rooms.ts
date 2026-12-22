// The shape of a run: four biomes, each three arenas and then a boss.
import { Content } from '../core/registry';
import { BIOMES, BOSSES, type BiomeId, type BossId, type TitanId } from '../core/vocab';
import { Rng } from '../random';
import { rulesOf } from './modes';
import type { Career, RoomSpec, RunState } from './state';
import { open } from './unlocks';

export const PER_BIOME = 4;
export const ROOMS = BIOMES.length * PER_BIOME;
export const biomeOf = (room: number): BiomeId => BIOMES[Math.floor(room / PER_BIOME)];
export const isBossRoom = (room: number): boolean => room % PER_BIOME === PER_BIOME - 1;
export const bossOf = (room: number): BossId => BOSSES[Math.floor(room / PER_BIOME)];

/** One stream per decision, so nothing done in a fight, and no reroll, can change a later one. */
export const roll = (run: Pick<RunState, 'seed'>, what: string): Rng => new Rng(run.seed, `run.${what}`);

/** An arena without waves is a boss arena. */
const forBoss = (id: string): boolean => !Content.arenas.get(id).waves.length;

/** `n` arenas for a room. Ones already seen this run come back only when there are not enough new ones. */
export function pickArenas(run: RunState, room: number, n: number, rng: Rng): string[] {
  const here = Content.arenas.all.filter((a) => a.biome === biomeOf(room)).map((a) => a.id);
  const right = here.filter((id) => forBoss(id) === isBossRoom(room));
  const pool = right.length ? right : here.length ? here : Content.arenas.all.map((a) => a.id);
  const fresh = pool.filter((id) => !run.seenArenas.includes(id));
  const from = rng.sample(fresh.length ? fresh : pool, n);
  return Array.from({ length: n }, (_, i) => from[i % from.length]);
}

export function roomSpec(run: RunState, career: Career): RoomSpec {
  const { room } = run, rules = rulesOf(run.mode), biome = Math.floor(room / PER_BIOME), boss = bossOf(room);
  return {
    room,
    elite: run.elite || (!isBossRoom(room) && room >= rules.elitesFrom),
    boss: isBossRoom(room) && Content.bosses.has(boss) ? { id: boss, parts: run.bossParts[boss] } : null,
    // A little more in each arena of a biome, and a step up with each biome.
    budget: (1 + (room % PER_BIOME) * 0.15 + biome * 0.25) * rules.budget,
    hull: 1 + biome * 0.2,
    titans: open(Content.titans.all, career).map((t) => t.id as TitanId),
  };
}
