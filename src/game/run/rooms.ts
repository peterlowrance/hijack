// The shape of a run: four places, each three arenas, a stretch to run and then a boss.
// The first three places come in a new order every run, once you have beaten the first boss.
// So there are two questions, and they have different answers: which place is this (`biomeOf`),
// and how far into the run is it (`stageOf`). Difficulty goes by the second.
import { Content } from '../core/registry';
import { BIOMES, BOSSES, type BiomeId, type BossId, type TitanId } from '../core/vocab';
import { Rng } from '../random';
import { rulesOf } from './modes';
import type { Career, RoomSpec, RunState } from './state';
import { open } from './unlocks';

export const PER_BIOME = 4;
export const ROOMS = BIOMES.length * PER_BIOME;
type Route = Pick<RunState, 'order'>;
/** How many places came before this room's: 0 to 3. */
export const stageOf = (room: number): number => Math.floor(room / PER_BIOME);
export const biomeOf = (run: Route, room: number): BiomeId => run.order[stageOf(room)];
export const isBossRoom = (room: number): boolean => room % PER_BIOME === PER_BIOME - 1;
/** Every place has a boss of its own, and it waits there whenever you come. */
export const bossOf = (run: Route, room: number): BossId => BOSSES[BIOMES.indexOf(biomeOf(run, room))];

/** One stream per decision, so nothing done in a fight, and no reroll, can change a later one. */
export const roll = (run: Pick<RunState, 'seed'>, what: string): Rng => new Rng(run.seed, `run.${what}`);

/** Beating the first boss once opens the other ways through. Until then everybody meets the simplest soldiers first. */
export const shuffles = (career: Career): boolean => (career.bossKills.icebreaker ?? 0) > 0;
export function pickOrder(run: Pick<RunState, 'seed'>, career: Career): BiomeId[] {
  if (!shuffles(career)) return [...BIOMES];
  const last = BIOMES.length - 1;
  return [...roll(run, 'order').sample(BIOMES.slice(0, last), last), BIOMES[last]];
}

/** The stretch before this room, if it is a boss's and its place has one. */
export function pickSprint(run: RunState, room: number): string | null {
  if (!isBossRoom(room)) return null;
  return roll(run, `sprint.${room}`).pick(Content.sprints.all.filter((s) => s.biome === biomeOf(run, room)))?.id ?? null;
}

/** An arena without waves is a boss arena. */
const forBoss = (id: string): boolean => !Content.arenas.get(id).waves.length;

/** `n` arenas for a room. Ones already seen this run come back only when there are not enough new ones. */
export function pickArenas(run: RunState, room: number, n: number, rng: Rng): string[] {
  const here = Content.arenas.all.filter((a) => a.biome === biomeOf(run, room)).map((a) => a.id);
  const right = here.filter((id) => forBoss(id) === isBossRoom(room));
  const pool = right.length ? right : here.length ? here : Content.arenas.all.map((a) => a.id);
  const fresh = pool.filter((id) => !run.seenArenas.includes(id));
  const from = rng.sample(fresh.length ? fresh : pool, n);
  return Array.from({ length: n }, (_, i) => from[i % from.length]);
}

/** Chance that a place changes in its 2nd fight, and in its 3rd. In the rest of the runs it never does, so nobody can wait for it. */
const CHANGES = [0.4, 0.4] as const;
/** Which fight of the place this room is in changes its arena, from 0, or null. Never the first, so never the very first of a run, and never a boss's. */
export function changeIn(run: Pick<RunState, 'seed'>, room: number): number | null {
  const n = roll(run, `change.${stageOf(room)}`).next();
  return n < CHANGES[0] ? 1 : n < CHANGES[0] + CHANGES[1] ? 2 : null;
}

/** `always`: the arena of every ordinary room changes, for looking at it and for tests. */
export function roomSpec(run: RunState, career: Career, always = false): RoomSpec {
  const { room } = run, rules = rulesOf(run.mode), stage = stageOf(room), boss = bossOf(run, room);
  return {
    room, stage, visited: run.order.slice(0, stage + 1),
    elite: run.elite || (!isBossRoom(room) && room >= rules.elitesFrom),
    boss: isBossRoom(room) && Content.bosses.has(boss) ? { id: boss, parts: run.bossParts[boss] } : null,
    // A little more in each arena of a place, and a step up with each place.
    budget: (1 + (room % PER_BIOME) * 0.15 + stage * 0.25) * rules.budget,
    hull: 1 + stage * 0.2,
    titans: open(Content.titans.all, career).map((t) => t.id as TitanId),
    ...(!isBossRoom(room) && (always || changeIn(run, room) === room % PER_BIOME) ? { change: roll(run, `version.${room}`).int(2 ** 31) } : {}),
  };
}
