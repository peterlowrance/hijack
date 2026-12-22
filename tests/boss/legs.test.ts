// You choose a pair of legs because you have seen the boss use them. So every
// pair has to show what it does, and to reach somebody who does not get out of the way.
import { describe, expect, it } from 'vitest';
import { Content } from '../../src/game/core/registry';
import { stepWorld } from '../../src/game/core/step';
import { NO_INPUT } from '../../src/game/input';
import { duel } from './fight';

const LEGS = Content.parts.all.filter((p) => p.slot === 'legs');

/** Uses of the legs, how many of them did what the card says, and how many reached a pilot who never moves. */
function watch(id: string): { uses: number; shown: number; reached: number } {
  const { w, boss, pilot } = duel(Content.parts.get(id).boss, { parts: [id] }), { move } = boss.boss;
  pilot.maxHp = pilot.hp = 1e7;
  let uses = 0, shown = 0, reached = 0, from = -1, seen = false, hit = false;
  for (let i = 0; i < 60 * 90; i++) {
    stepWorld(w, NO_INPUT);
    boss.hp = boss.maxHp;
    if (move.part === id && move.stage === 'warn' && move.since !== from) { from = move.since; uses++; seen = hit = false; }
    const mine = (e: object): boolean => (e as { source?: string }).source === id;
    if (uses && !seen && (w.events.some(mine) || [...w.zones, ...w.marks].some((z) => z.look === id))) { seen = true; shown++; }
    if (uses && !hit && w.events.some((e) => (e.t === 'hit' || e.t === 'status') && e.target === pilot.id && (e.t === 'hit' ? mine(e) : e.status === 'frozen' && e.on))) { hit = true; reached++; }
    w.events.length = 0;
  }
  return { uses, shown, reached };
}

describe.each(LEGS.map((p) => p.id))('%s', (id) => {
  it('does its trick nearly every time the boss uses it, and catches whoever stands still', () => {
    const { uses, shown, reached } = watch(id);
    expect(uses).toBeGreaterThanOrEqual(3);
    expect(shown).toBeGreaterThan(uses * 0.7);
    expect(reached).toBeGreaterThan(uses * 0.3);
  });
});
