import { describe, expect, it } from 'vitest';
import { stat } from '../../src/game/core/stats';
import { BOSSES, type BiomeId, type BossId } from '../../src/game/core/vocab';
import { newSave } from '../../src/game/run/save';
import { Session } from '../../src/game/run/session';

const PLACE: Partial<Record<BossId, BiomeId>> = { icebreaker: 'shipyard', distiller: 'refinery', stormcaller: 'skycity' };
/** In front of this boss with so many places behind you: its health, and the share of a blow that you take. */
function meet(boss: BossId, stage: number): { hp: number; taken: number } {
  const rest = (['shipyard', 'refinery', 'skycity'] as BiomeId[]).filter((b) => b !== PLACE[boss]), order: BiomeId[] = [...rest.slice(0, stage), PLACE[boss], ...rest.slice(stage), 'graveyard'];
  const g = new Session(newSave());
  g.begin({ seed: 5, opening: false, noSprints: true, from: { order, room: stage * 4 + 3 } });
  const a = g.world.actors.find((o) => o.boss);
  expect(a.def).toBe(boss);
  expect(a.hp).toBe(a.maxHp);
  return { hp: a.hp, taken: stat(g.world.player.holder, 'taken') };
}

describe('a boss you can meet early or late', () => {
  it('has more health the later it comes, and the one in the air always has less than the others', () => {
    for (const boss of BOSSES.slice(0, 3)) for (const stage of [1, 2]) expect(meet(boss, stage).hp, boss).toBeGreaterThan(meet(boss, stage - 1).hp);
    for (const stage of [0, 1, 2]) {
      expect(meet('distiller', stage).hp).toBe(meet('icebreaker', stage).hp);
      expect(meet('stormcaller', stage).hp).toBeLessThan(meet('icebreaker', stage).hp);
    }
  });
  it('goes easier on you only if it is the Distiller and the first of the run', () => {
    const usual = meet('icebreaker', 0).taken;
    expect(meet('distiller', 0).taken).toBeLessThan(usual);
    for (const [boss, stage] of [['distiller', 1], ['distiller', 2], ['stormcaller', 0], ['icebreaker', 2]] as const) expect(meet(boss, stage).taken, boss).toBeCloseTo(usual);
  });
});
