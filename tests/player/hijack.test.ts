// The heart of the game, played with nothing but keys and a mouse.
import { describe, expect, it } from 'vitest';
import { hashWorld } from '../../src/game/core/hash';
import type { Actor } from '../../src/game/core/types';
import { vec } from '../../src/game/core/vec';
import { hatchOf } from '../../src/game/player';
import type { CodeKey } from '../../src/game/input';
import { crewed, play, stunned, type Pad } from './pad';

function hookAndRip(p: Pad, t: Actor, seconds: number): void {
  const aim = () => { p.look(hatchOf(t)); };
  stunned(p, t);
  p.down('alt', 'use');
  p.until(() => p.p.mode.k === 'boarding', seconds, aim);
  p.up('alt', 'use');
}
function hijack() {
  const p = play(), first = crewed(p, vec(4, 0, -26)), second = crewed(p, vec(-20, 0, -61)), hashes: number[] = [];
  // Let it notice and start walking.
  p.until(() => Math.hypot(first.vel.x, first.vel.z) > 2, 5, () => hashes.push(hashWorld(p.w)));
  p.go(0, 1);
  hookAndRip(p, first, 4);
  const firstModes = [...p.modes], stolenAt = p.w.tick;
  p.go(0, 0);
  p.until(() => p.p.mode.k === 'titan', 2);
  p.down('fire').tick(30, () => p.look(second.pos)).up('fire');
  const shots = p.saw('fired').filter((e) => e.by === first.id).length;
  p.down('code');
  for (const k of 'WWSD') p.key(k as CodeKey).tick(6);
  p.up('code');
  const chainInFirst = p.w.player.holder.chain;
  p.until(() => p.p.mode.k === 'foot', 8, () => p.look(second.pos));
  const ejectedFrom = { ...p.me.pos };
  p.go(0, 1);
  hookAndRip(p, second, 5);
  p.until(() => p.p.mode.k === 'titan', 2);
  hashes.push(hashWorld(p.w));
  return { p, first, second, firstModes, shots, chainInFirst, stolenAt, ejectedFrom, hashes };
}

describe('hijacking', () => {
  it('hook a stunned titan, rip, board, fire, type the code, ult, eject, hook the next one, all without landing', () => {
    const { p, first, second, firstModes, shots, chainInFirst, stolenAt, ejectedFrom } = hijack();
    expect(firstModes).toEqual(['hooked', 'latched', 'boarding']);
    expect(p.modes).toEqual(['hooked', 'latched', 'boarding', 'titan', 'ult', 'foot', 'hooked', 'latched', 'boarding', 'titan']);
    expect(shots).toBeGreaterThan(2);
    expect(chainInFirst).toBe(1);
    expect(p.saw('code').map((e) => e.result)).toEqual(['key', 'key', 'key', 'done']);
    expect(p.saw('hatch').map((e) => e.stage)).toEqual(['ripping', 'open', 'thrown', 'ripping', 'open', 'thrown']);
    expect(p.saw('ult')).toHaveLength(1);
    expect(p.saw('eject')).toHaveLength(1);
    // The heart of it: two titans, no ground in between.
    expect(p.w.player.holder.chain).toBe(2);
    expect(p.saw('chainLost')).toHaveLength(0);
    expect(p.events.filter((e) => e.t === 'move' && e.what === 'land' && e.who === p.me.id)).toHaveLength(0);
    expect(p.me.seat).toBe(second);
    expect(p.w.player.holder.body).toBe(second);
    expect(Math.hypot(ejectedFrom.x - second.pos.x, ejectedFrom.z - second.pos.z)).toBeGreaterThan(25);
    expect(p.me.alive).toBe(true);
    // The titan you left takes its surroundings with it.
    p.tick(60);
    expect(first.alive).toBe(false);
    // Fast enough to be exciting: from first hatch to second seat, code and shooting included.
    expect((p.w.tick - 60 - stolenAt) / 60).toBeLessThan(10);
  });
  it('plays out the same way every time', () => {
    expect(hijack().hashes).toEqual(hijack().hashes);
  });
});
