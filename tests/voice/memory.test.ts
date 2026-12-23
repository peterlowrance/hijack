import { describe, expect, it } from 'vitest';
import { newSave, readSave, writeSave } from '../../src/game/run/save';
import { lookBack, newMemory, note, readMemory, remember, timesOf, type LastRun, type Memory } from '../../src/voice/memory';
import { MOMENTS } from '../../src/voice/moments';
import { ended } from './ended';

const after = (o: Parameters<typeof ended>[0], boss: LastRun['boss'] = null, deepest: number | null = 15, m: Memory = newMemory()): Memory => { remember(m, ended(o), boss, deepest); return m; };
const back = (m: Memory, wins = 0): string[] => lookBack(m.last, wins);

describe('what the crew remembers', () => {
  it('survives the save, which keeps its shape', () => {
    const save = newSave(), m = after({ by: 'grunt', stolen: { tesla: 3 } }, 'icebreaker');
    note(m, 'a'); note(m, 'a'); m.told.push('one'); m.owed = 'two';
    save.settings.story = m;
    const again = readMemory(readSave(writeSave(save)).settings.story);
    expect(again).toEqual(m);
    expect(timesOf(again, 'a')).toBe(2);
  });
  it.each([
    undefined, null, 7, 'x', [], {}, { ...newMemory(), told: [1] }, { ...newMemory(), said: { a: 3 } }, { ...newMemory(), said: { a: [1, null] } }, { ...newMemory(), said: null },
    { ...newMemory(), count: 'x' }, { ...newMemory(), lost: null }, { ...newMemory(), last: {} }, { ...newMemory(), last: { end: 'dead', biome: 'moon', room: 1, chain: 1, killer: null, boss: null, titan: null } },
  ])('starts afresh when it is damaged: %j', (raw) => {
    expect(readMemory(raw)).toEqual(newMemory());
  });
  it('who lost to which boss, until it is beaten', () => {
    const m = after({}, 'distiller');
    after({}, null, 15, m);
    after({ quit: true }, 'icebreaker', 15, m);
    expect(m.lost).toEqual(['distiller']);
    after({}, 'colossus', 15, m);
    after({ won: true }, 'colossus', 15, m);
    expect(m.lost).toEqual(['distiller']);
  });
});

describe('what the last run is good for', () => {
  it('begins with the most particular thing and always has something plain at the end', () => {
    const m = after({ by: 'sniper', room: 4, biome: 'refinery', bestChain: 4, stolen: { tesla: 2, minigun: 5 } }, null, 2);
    expect(back(m)).toEqual(['back-killer-sniper', 'back-chain', 'back-best', 'back-titan-minigun', 'new-run']);
    after({ by: 'sniper', room: 1 }, null, 4, m);
    expect(back(m)).toEqual(['back-same', 'back-killer-sniper', 'back-early', 'new-run']);
  });
  it('a boss, a titan, the acid, and nobody in particular', () => {
    expect(back(after({ by: 'colossus', room: 15, biome: 'graveyard' }, 'colossus'))).toEqual(['back-boss-colossus', 'back-late', 'new-run']);
    // A soldier can finish you in a boss's room.
    expect(back(after({ by: 'grunt', room: 7 }, 'distiller')).slice(0, 2)).toEqual(['back-boss-distiller', 'back-killer-grunt']);
    expect(back(after({ by: 'tesla', room: 7 }))[0]).toBe('back-killer-titan');
    expect(back(after({ by: 'arena', room: 7 }))[0]).toBe('back-killer-acid');
    expect(back(after({ by: 'unknown', room: 7 }))).toEqual(['new-run']);
  });
  it('winning, winning again and giving up are not deaths', () => {
    expect(back(after({ won: true, by: 'grunt', room: 15, biome: 'graveyard' }, 'colossus', 3), 1)).toEqual(['back-won', 'new-run']);
    expect(back(after({ won: true, room: 15 }, 'colossus'), 2)[0]).toBe('back-won-again');
    const m = after({ quit: true, by: 'grunt' });
    expect(back(m)).toEqual(['back-quit', 'new-run']);
    after({ by: 'grunt', room: 5 }, null, 15, m);
    expect(back(m)[0]).toBe('back-killer-grunt');
  });
  it('a first run sets no record, and a player without a last run gets the plain one', () => {
    expect(back(after({ room: 6 }, null, null))).toEqual(['new-run']);
    expect(lookBack(null, 0)).toEqual(['new-run']);
  });
  it('only ever asks for moments that exist', () => {
    for (const by of ['grunt', 'tesla', 'arena', 'icebreaker']) for (const m of back(after({ by, bestChain: 9, stolen: { bomber: 4 } }, 'icebreaker'))) expect(MOMENTS).toContain(m);
  });
});
