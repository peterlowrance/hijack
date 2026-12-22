// What someone reading the cards would call a lie, checked over every boon, duo, glue passive, gamble and elite.
import { describe, expect, it } from 'vitest';
import { cardText, Content } from '../../src/game/core/registry';
import { own } from '../../src/game/core/triggers';
import type { UpgradeDef } from '../../src/game/core/types';
import type { Tag } from '../../src/game/core/vocab';
import { BOOSTS } from '../../src/game/run/modes';

const mine = Content.upgrades.all.filter((d) => d.kind !== 'part');
const needs = (d: UpgradeDef): readonly Tag[] => [...(d.needs ?? []), ...(d.needsAny ?? [])];

describe('cards', () => {
  it('no two things in the game share a name', () => {
    const named = new Map<string, string>();
    for (const { id, name } of [...Content.upgrades.all, ...Content.weapons.all, ...Content.titans.all, ...BOOSTS]) {
      expect(named.get(name), `${id} is also called ${name}`).toBeUndefined();
      named.set(name, id);
    }
  });
  it('a level somebody can pick always reads differently from the one they have', () => {
    for (const d of mine.filter((u) => u.kind !== 'gamble' && u.kind !== 'elite')) {
      for (let level = 2; level < 30; level++) {
        const had = own(d, level - 1).v, next = own(d, level).v;
        if (JSON.stringify(had) === JSON.stringify(next)) break;
        expect(cardText(d, next), `${d.id} at level ${level}`).not.toBe(cardText(d, had));
      }
    }
  });
  it('nothing can be levelled for ever', () => {
    for (const d of mine.filter((u) => u.kind !== 'gamble' && u.kind !== 'elite')) expect(own(d, 12).v, d.id).toEqual(own(d, 13).v);
  });
  it('whatever a card needs, something in the pool gives', () => {
    const given = new Set(Content.upgrades.all.flatMap((d) => d.gives ?? []));
    for (const d of mine) for (const tag of needs(d)) expect(given.has(tag), `${d.id} needs ${tag}`).toBe(true);
  });
});
