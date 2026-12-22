import { describe, expect, it } from 'vitest';
import { stat } from '../../src/game/core/stats';
import { drain } from '../../src/game/core/world';
import { lost, scene } from '../game/scene';
import { fireRound, pass, shoot, soldier, titanAt } from './helpers';

describe('Party Line (gun.shock)', () => {
  it.each([[1, 1, 4], [3, 3, 6]])('level %i: arcs to %i more for %i damage of a 10 damage shot', (level, jumps, each) => {
    const { w } = scene(['gun.shock', level]);
    const mobs = [5, 9, 13, 17, 21].map((x) => soldier(w, x));
    shoot(w, mobs[0]);
    expect(mobs.slice(1).map(lost)).toEqual([0, 1, 2, 3].map((i) => (i < jumps ? each : 0)));
  });
});

describe('Pilot Light (gun.fire)', () => {
  it.each([[1, 1], [3, 3]])('level %i: a hit lights %i flames that keep hurting', (level, flames) => {
    const { w } = scene(['gun.fire', level]);
    const mob = soldier(w, 5);
    shoot(w, mob);
    expect(mob.status.get('burning').stacks).toBe(flames);
    pass(w, 1);
    expect(lost(mob)).toBeGreaterThan(10);
  });

  it.each([[1, 3.5], [3, 5.5]])('level %i: shooting a burning enemy dead lights everyone within %d metres', (level, radius) => {
    const { w } = scene(['gun.fire', level]);
    const victim = soldier(w, 5, 0, 30);
    // Distances are to a soldier's skin, 0.4 m closer than the middle.
    const inside = soldier(w, 5, radius), outside = soldier(w, 5, -(radius + 1));
    shoot(w, victim);
    shoot(w, victim, 100);
    expect([inside.status.has('burning'), outside.status.has('burning')]).toEqual([true, false]);
  });

  it('a kill on an enemy that was not burning, or by the fire itself, does not burst', () => {
    const { w } = scene('gun.fire');
    const clean = soldier(w, 5, 0, 5), beside = soldier(w, 5, 2);
    shoot(w, clean);
    expect(beside.status.size).toBe(0);
    const slow = soldier(w, 30, 0, 12), near = soldier(w, 30, 2);
    shoot(w, slow);
    pass(w, 4);
    expect([slow.alive, near.status.size]).toEqual([false, 0]);
  });
});

describe('Cold Snap (gun.frost)', () => {
  it.each([[1, 4, 2.5], [3, 2, 3.5]])('level %i: %i hits freeze a soldier for %d seconds', (level, hits, seconds) => {
    const { w } = scene(['gun.frost', level]);
    const mob = soldier(w, 5);
    for (let i = 1; i < hits; i++) shoot(w, mob);
    expect(mob.status.has('frozen')).toBe(false);
    shoot(w, mob);
    expect(mob.status.has('frozen')).toBe(true);
    pass(w, seconds - 0.1);
    expect(mob.status.has('frozen')).toBe(true);
    pass(w, 0.2);
    expect(mob.status.has('frozen')).toBe(false);
  });

  it('weak rapid hits need more of them, and a titan needs far more', () => {
    const { w } = scene('gun.frost');
    const mob = soldier(w, 5), titan = titanAt(w, 30);
    for (let i = 0; i < 4; i++) { shoot(w, mob, 5, 0.45); shoot(w, titan); }
    expect([mob.status.has('frozen'), titan.status.has('frozen')]).toEqual([false, false]);
    for (let i = 0; i < 5; i++) shoot(w, mob, 5, 0.45);
    for (let i = 0; i < 20; i++) shoot(w, titan);
    expect([mob.status.has('frozen'), titan.status.has('frozen')]).toEqual([true, true]);
  });
});

describe('Last Call (gun.magnet)', () => {
  const crowd = (level: number) => {
    const { w } = scene(['gun.magnet', level]);
    // The first is in the line of fire; the others stand 5 and 9 m off to the side of it.
    return { w, hit: soldier(w, 20), close: soldier(w, 20, 5), far: soldier(w, 20, 9) };
  };

  it.each([[1, false], [3, true]])('level %i: the last shot drags its neighbours in (9 m one too: %s)', (level, reachesFar) => {
    const { w, hit, close, far } = crowd(level);
    fireRound(w, 1);
    pass(w, 1);
    expect(Math.abs(close.pos.z - hit.pos.z)).toBeLessThan(2);
    expect(far.pos.z < 3).toBe(reachesFar);
  });

  it('does nothing on any other shot', () => {
    const { w, close } = crowd(3);
    fireRound(w, 2);
    pass(w, 1);
    expect([close.pos.z, close.status.has('pulled')]).toEqual([5, false]);
  });

  it('makes one pile even when the shot goes through several enemies', () => {
    const { w } = scene('gun.magnet');
    soldier(w, 10); soldier(w, 20); soldier(w, 30);
    drain(w);
    fireRound(w, 1);
    expect(drain(w).filter((e) => e.t === 'pull')).toHaveLength(1);
  });
});

describe('Hot Streak (gun.overdrive)', () => {
  it.each([[1, 0.12, 4, 3], [3, 0.2, 6, 4.5]])('level %i: each kill adds %d fire rate, %i times, for %d s', (level, boost, stacks, seconds) => {
    const { w, me } = scene(['gun.overdrive', level]);
    const kill = () => shoot(w, soldier(w, 40, 0, 5));
    kill();
    expect(stat(me, 'gun.fireRate')).toBeCloseTo(1 + boost, 6);
    expect(stat(me, 'move.speed')).toBeGreaterThan(1);
    for (let i = 0; i < 9; i++) kill();
    expect(stat(me, 'gun.fireRate')).toBeCloseTo((1 + boost) ** stacks, 6);
    pass(w, seconds - 0.1);
    expect(stat(me, 'gun.fireRate')).toBeGreaterThan(1);
    pass(w, 0.2);
    expect([stat(me, 'gun.fireRate'), stat(me, 'move.speed')]).toEqual([1, 1]);
  });
});
