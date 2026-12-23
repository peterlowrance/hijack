// Who comes, by place and by how far into a run it is.
import { describe, expect, it } from 'vitest';
import { layoutArena } from '../../src/game/arena/layout';
import { destroy } from '../../src/game/core/damage';
import { Content } from '../../src/game/core/registry';
import { stepWorld } from '../../src/game/core/step';
import { BIOMES, BOSSES, type BiomeId, type EnemyId } from '../../src/game/core/vocab';
import { createWorld, type World } from '../../src/game/core/world';
import { startFight } from '../../src/game/director';
import { CHARACTER, FEW, introduced, isLocal, muster } from '../../src/game/director/squads';
import { NO_INPUT } from '../../src/game/input';
import { Rng } from '../../src/game/random';
import type { RoomSpec } from '../../src/game/run/state';

const nobody = (): number => 0;
/** A run that comes to this place after `stage` others. */
const visits = (biome: BiomeId, stage: number): BiomeId[] => [...BIOMES.filter((b) => b !== biome && b !== 'graveyard').slice(0, stage), biome];
/** Heads sent for the same money, by kind. */
function sent(biome: BiomeId, stage: number, few = Infinity): { heads: number; share(...ids: EnemyId[]): number } {
  const rng = new Rng(5, 'squads'), known = introduced({ visited: visits(biome, stage) }), met: Partial<Record<EnemyId, number>> = {};
  let heads = 0;
  for (let purse = 2000 * CHARACTER[biome].crowd; purse > 0;) {
    const squad = muster(rng, biome, known, 8, nobody, few);
    purse -= squad.cost; heads += squad.who.length;
    for (const id of squad.who) { met[id] = (met[id] ?? 0) + 1; expect(known.has(id)).toBe(true); }
  }
  return { heads, share: (...ids) => ids.reduce((n, id) => n + (met[id] ?? 0), 0) / heads };
}
function enter(biome: BiomeId, stage: number, boss = false): World {
  const arena = Content.arenas.all.find((a) => a.biome === biome && !a.waves.length === boss), w = createWorld({ seed: 4, arena: layoutArena(arena) });
  w.player.pilot.safeUntil = Infinity;
  const spec: RoomSpec = {
    room: stage * 4 + (boss ? 3 : 1), stage, visited: visits(biome, stage), elite: false, budget: 1.15 + stage * 0.25, hull: 1, titans: Content.titans.all.map((t) => t.id),
    boss: boss ? { id: BOSSES[BIOMES.indexOf(biome)], parts: [] } : null,
  };
  startFight(w, spec);
  return w;
}
const soldiers = (w: World): EnemyId[] => w.actors.filter((a) => a.alive && a.team === 'enemy' && a.size === 'infantry').map((a) => a.def as EnemyId);
const locals = (ids: EnemyId[]): number => ids.filter((id) => isLocal(Content.enemies.get(id))).length;

describe('what each place is known for', () => {
  const [yard, plant, city, graves] = [sent('shipyard', 2), sent('refinery', 2), sent('skycity', 2), sent('graveyard', 3)];
  it('the Shipyard sends the biggest crowds, of simple soldiers, and Sky City the fewest', () => {
    for (const other of [plant, city, graves]) {
      expect(yard.heads).toBeGreaterThan(other.heads * 1.15);
      expect(yard.share('grunt', 'climber')).toBeGreaterThan(other.share('grunt', 'climber'));
    }
    for (const other of [yard, plant, graves]) expect(city.heads).toBeLessThan(other.heads * 0.9);
  });
  it('the Refinery sends the most drones and rockets, Sky City the most snipers, the Graveyard the most engineers', () => {
    for (const other of [yard, city, graves]) expect(plant.share('drone', 'rocket')).toBeGreaterThan(other.share('drone', 'rocket') * 1.5);
    for (const other of [yard, plant, graves]) expect(city.share('sniper')).toBeGreaterThan(other.share('sniper') * 2);
    expect(graves.share('engineer')).toBeGreaterThan(0.03);
  });
  it('the Graveyard has two titans waiting, the others one', () => {
    for (const biome of BIOMES) expect(enter(biome, 1).actors.filter((a) => a.kind === 'titan').length, biome).toBe(biome === 'graveyard' ? 2 : 1);
  });
  it('is never more than a sixth away from an ordinary fight in numbers', () => {
    for (const biome of BIOMES) expect(Math.abs(CHARACTER[biome].crowd - 1)).toBeLessThanOrEqual(0.151);
  });
});

describe('soldiers who live in one place', () => {
  it('come one or two at a time in the first place of a run, and in numbers later', () => {
    for (const biome of ['refinery', 'skycity'] as const) for (const stage of [0, 2]) {
      const w = enter(biome, stage);
      let most = locals(soldiers(w));
      for (let i = 0; i < 100 * 60 && w.fight.stage === 'fight'; i++) {
        stepWorld(w, NO_INPUT);
        const men = w.actors.filter((a) => a.alive && a.size === 'infantry' && a.team === 'enemy' && a.kind !== 'pilot');
        most = Math.max(most, locals(men.map((a) => a.def as EnemyId)));
        // Everybody else is shot, so there is always room for more of them.
        const other = men.find((a) => !isLocal(Content.enemies.get(a.def)));
        if (w.tick % 20 === 0 && other) destroy(w, other, w.player.holder);
        if (w.tick % 900 === 0) { const next = men.find((a) => isLocal(Content.enemies.get(a.def))); if (next) destroy(w, next, w.player.holder); }
      }
      if (stage) expect(most, `${biome} later`).toBeGreaterThan(FEW); else expect(most, `${biome} first`).toBeLessThanOrEqual(FEW);
      if (!stage) expect(most, biome).toBeGreaterThan(0);
    }
  });
  it('the Harpooner is not among the first you meet, and lives in the Shipyard', () => {
    expect(introduced({ visited: ['shipyard'] }).has('harpooner')).toBe(false);
    expect(introduced({ visited: ['skycity', 'shipyard'] }).has('harpooner')).toBe(true);
    expect(introduced({ visited: ['skycity', 'refinery'] }).has('harpooner')).toBe(false);
    expect(sent('shipyard', 1).share('harpooner')).toBeGreaterThan(0.02);
  });
  it.each(['shipyard', 'refinery', 'skycity'] as const)('the boss of %s brings nobody new when it is the first', (biome) => {
    const w = enter(biome, 0, true), { known } = w.fight, met = new Set<EnemyId>(), boss = w.actors.find((a) => a.boss);
    let most = 0;
    for (let i = 0; i < 70 * 60; i++) {
      stepWorld(w, NO_INPUT);
      if (i === 25 * 60) boss.hp = boss.maxHp * 0.6;
      if (i === 45 * 60) boss.hp = boss.maxHp * 0.3;
      const men = soldiers(w);
      men.forEach((id) => met.add(id));
      most = Math.max(most, locals(men));
    }
    expect(w.fight.bossPhase).toBe(2);
    for (const id of met) expect(known.has(id), id).toBe(true);
    expect(most).toBeLessThanOrEqual(FEW);
  });
});
