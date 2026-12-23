import { describe, expect, it } from 'vitest';
import { strike } from '../../src/game/core/damage';
import { ticks, TUNING } from '../../src/game/core/tuning';
import { vec } from '../../src/game/core/vec';
import { play, titan, type Pad } from './pad';

const full = ticks(TUNING.doomSeconds);
/** A titan with no hull left, a moment ago. */
function dying(p: Pad) {
  const t = titan(p, vec(0, 0, -20));
  strike(p.w, p.p.holder, t, 5000);
  p.tick(1);
  expect(t.doomAt - p.w.tick).toBeGreaterThan(full - 3);
  return t;
}
const left = (p: Pad, t: { doomAt: number }): number => t.doomAt - p.w.tick;

describe('a titan about to blow up', () => {
  it('goes sooner the more you shoot it, and its stun runs down with the countdown', () => {
    const p = play(), t = dying(p), before = left(p, t);
    strike(p.w, p.p.holder, t, t.maxHp * TUNING.doomShare * 0.4, { action: 'gun' });
    p.tick(1);
    expect(before - left(p, t)).toBeCloseTo(full * 0.4 + 1, -1);
    expect(t.kneelUntil).toBe(t.doomAt);
    strike(p.w, p.p.holder, t, t.maxHp * TUNING.doomShare, { action: 'gun' });
    p.tick(3);
    expect(t.alive).toBe(false);
  });
  it('is not hurried by a fire, by other enemies, or while you are on its hatch', () => {
    const p = play(), t = dying(p), at = t.doomAt, foe = titan(p, vec(30, 0, -20));
    strike(p.w, p.p.holder, t, 300, { proc: 0 });
    strike(p.w, foe.holder, t, 300);
    p.tick(1);
    expect(t.doomAt).toBe(at);
    p.look({ x: t.pos.x, y: t.pos.y + 4, z: t.pos.z }).tap('alt').until(() => p.p.mode.k === 'latched', 2);
    const held = t.doomAt;
    strike(p.w, p.p.holder, t, 300, { action: 'gun' });
    p.tick(1);
    expect(t.doomAt).toBeGreaterThanOrEqual(held);
  });
});
