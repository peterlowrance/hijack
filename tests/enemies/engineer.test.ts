import { describe, expect, it } from 'vitest';
import { strike } from '../../src/game/core/damage';
import { stun } from '../../src/game/core/stun';
import { vec } from '../../src/game/core/vec';
import { spawn, type World } from '../../src/game/core/world';
import { deploy, run, until, yard } from './scene';

/** An empty enemy titan that stands still. */
const hulk = (w: World, x: number, z: number) => spawn(w, { kind: 'titan', def: 'minigun', team: 'enemy', at: vec(x, 0, z), hp: 900 });

describe('repair engineer', () => {
  it('runs to a hurt titan and fills its hull again, until it is whole or the engineer is dead', () => {
    const { w } = yard([], { hp: 1e5 }), t = hulk(w, 0, -45), a = deploy(w, 'engineer', vec(20, 0, -20));
    t.hp = 300;
    until(w, 15, () => a.troop.state === 'mend');
    expect(Math.hypot(a.pos.x - t.pos.x, a.pos.z - t.pos.z)).toBeLessThan(17);
    run(w, 3);
    const mended = t.hp;
    expect(mended).toBeGreaterThan(350);
    strike(w, w.player.holder, a, 999, { action: 'titan' });
    run(w, 2);
    expect(t.hp).toBeLessThan(mended + 2);
  });
  it('gets a stunned titan up in half the time, and staggering the engineer stops that', () => {
    const { w } = yard([], { hp: 1e5 }), t = hulk(w, 0, -30), a = deploy(w, 'engineer', vec(8, 0, -30));
    stun(w, t, w.tick + 60 * 60);
    until(w, 15, () => a.troop.state === 'mend');
    const left = t.kneelUntil - w.tick;
    run(w, 1);
    expect(left - (t.kneelUntil - w.tick)).toBeGreaterThan(110);
    strike(w, w.player.holder, a, 35, { action: 'gun' });
    run(w, 0.1);
    const then = t.kneelUntil;
    run(w, 1);
    expect(a.troop.state).toBe('dazed');
    expect(t.kneelUntil).toBe(then);
  });
  it('cannot save one that is about to blow, or take one out of your hands', () => {
    const { w } = yard([], { hp: 1e5 }), t = hulk(w, 0, -30), a = deploy(w, 'engineer', vec(8, 0, -30));
    stun(w, t, w.tick + 6000); t.hp = 400;
    until(w, 15, () => a.troop.state === 'mend');
    w.player.mode = { k: 'latched', titan: t, rip: 0, need: 9999, sure: true };
    const hp = t.hp, kneel = t.kneelUntil;
    for (let i = 0; i < 20; i++) { w.player.mode = { k: 'latched', titan: t, rip: 0, need: 9999, sure: true }; run(w, 1 / 60); }
    expect([t.hp, t.kneelUntil >= kneel]).toEqual([hp, true]);
    w.player.mode = { k: 'foot' };
    t.doomAt = w.tick + 200;
    run(w, 1);
    expect(t.hp).toBe(hp);
  });
});
