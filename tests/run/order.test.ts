import { describe, expect, it } from 'vitest';
import { Content } from '../../src/game/core/registry';
import { BIOMES } from '../../src/game/core/vocab';
import { introduced } from '../../src/game/director/squads';
import { biomeOf, bossOf, pickOrder, roomSpec, stageOf } from '../../src/game/run/rooms';
import { newSave } from '../../src/game/run/save';
import { Session } from '../../src/game/run/session';
import { newCareer } from '../../src/game/run/state';

const beaten = { ...newCareer(), runs: 1, bossKills: { icebreaker: 1 } };

describe('the order of a run', () => {
  it('is the same for everybody until the first boss is beaten', () => {
    for (let seed = 0; seed < 20; seed++) expect(pickOrder({ seed }, newCareer())).toEqual([...BIOMES]);
  });
  it('is shuffled after that, with the Graveyard always last', () => {
    const firsts = new Map<string, number>();
    for (let seed = 0; seed < 300; seed++) {
      const order = pickOrder({ seed }, beaten);
      expect([...order].sort()).toEqual([...BIOMES].sort());
      expect(order[3]).toBe('graveyard');
      firsts.set(order[0], (firsts.get(order[0]) ?? 0) + 1);
    }
    expect(firsts.size).toBe(3);
    for (const n of firsts.values()) expect(n).toBeGreaterThan(70);
  });
  it('decides which boss waits, while how hard it is goes by how far you are', () => {
    const order = ['skycity', 'refinery', 'shipyard', 'graveyard'] as const, game = new Session({ ...newSave(), career: beaten });
    const health = (at: readonly (typeof BIOMES)[number][], room: number): [string, number] => {
      game.begin({ seed: 4, from: { order: [...at], room } });
      const boss = game.world.actors.find((a) => a.boss);
      return [boss.def, boss.maxHp];
    };
    const early = health(order, 3), late = health(BIOMES, 11);
    expect(early[0]).toBe('stormcaller'); expect(late[0]).toBe('stormcaller');
    expect(early[1]).toBeLessThan(late[1]);
    expect(bossOf({ order: [...order] }, 11)).toBe('icebreaker');
    expect(biomeOf({ order: [...order] }, 5)).toBe('refinery');
    expect(stageOf(11)).toBe(2);
    game.begin({ seed: 4, from: { order: [...order], room: 9 } });
    expect(roomSpec(game.run, beaten)).toMatchObject({ stage: 2, visited: ['skycity', 'refinery', 'shipyard'] });
  });
  it('sends only soldiers from places you have been to, and saves the worst for later', () => {
    for (const first of BIOMES) for (const id of introduced({ visited: [first] }).keys()) {
      const { from, veteran } = Content.enemies.get(id);
      expect(['anywhere', first]).toContain(from);
      expect(veteran).toBeFalsy();
    }
  });
});
