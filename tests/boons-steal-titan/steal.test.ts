import { describe, expect, it } from 'vitest';
import { takeTitan } from '../../src/game/core/holder';
import { stat } from '../../src/game/core/stats';
import { tell } from '../../src/game/core/triggers';
import type { Actor } from '../../src/game/core/types';
import { dist } from '../../src/game/core/vec';
import type { World } from '../../src/game/core/world';
import { scene } from '../game/scene';
import { enemyTitan, soldier, steal, tick } from './rig';

const hook = (w: World, target: Actor | null): void => {
  tell(w, w.player.holder, 'grapple', { target, at: target?.pos ?? { x: 0, y: 0, z: 0 } });
  tick(w);
};

describe('Rude Awakening (steal + shock)', () => {
  it.each([[1, false], [3, true]])('level %i: zaps what is near the hatch, farther with levels', (level, reachesFar) => {
    const { w } = scene(['steal.shock', level]);
    const close = soldier(w, 8), far = soldier(w, 14), outside = soldier(w, 30);
    steal(w);
    expect(close.hp).toBeLessThan(close.maxHp);
    expect(close.status.has('shocked')).toBe(true);
    expect(far.status.has('shocked')).toBe(reachesFar);
    expect(far.hp < far.maxHp).toBe(reachesFar);
    expect(outside.hp).toBe(outside.maxHp);
  });
});

describe('House Warming (steal + fire)', () => {
  it.each([[1, false, false], [3, true, true]])('level %i: the stolen titan burns what comes near it', (level, wide, long) => {
    const { w } = scene(['steal.fire', level]);
    const close = soldier(w, 5), farther = soldier(w, 0, 9.5);
    const titan = steal(w);
    tick(w, 1);
    expect(close.status.has('burning')).toBe(true);
    expect(close.hp).toBeLessThan(close.maxHp);
    expect(farther.status.has('burning')).toBe(wide);

    // The flames walk with the titan.
    titan.pos.x = 40;
    const met = soldier(w, 44);
    tick(w, 1);
    expect(met.status.has('burning')).toBe(true);

    tick(w, 10);
    const late = soldier(w, 45);
    tick(w, 1);
    expect(late.status.has('burning')).toBe(long);
  });
});

describe('Cold Call (steal + frost)', () => {
  it.each([[1, 2, false], [3, 3.5, true]])('level %i: the hooked titan stays frozen %f s', (level, seconds, wide) => {
    const { w } = scene(['steal.frost', level]);
    const titan = enemyTitan(w, 30), beside = soldier(w, 33), farther = soldier(w, 37), elsewhere = soldier(w, 5);
    hook(w, titan);
    expect(beside.status.has('frozen')).toBe(true);
    expect(farther.status.has('frozen')).toBe(wide);
    expect(elsewhere.status.has('frozen')).toBe(false);
    tick(w, seconds - 0.1);
    expect(titan.status.has('frozen')).toBe(true);
    tick(w, 0.2);
    expect(titan.status.has('frozen')).toBe(false);
  });

  it('does nothing when the grapple finds a wall or a soldier', () => {
    const { w } = scene('steal.frost');
    const near = soldier(w, 2);
    hook(w, null);
    hook(w, near);
    expect(near.status.has('frozen')).toBe(false);
  });

  it('with Cold Feet, a titan frozen by the grapple keeps a chain that a landing had ended', () => {
    const { w, me } = scene('steal.frost', 'cold-feet');
    const titan = enemyTitan(w, 30);
    me.lostChain = 3; me.lostUntil = Infinity;
    hook(w, titan);
    takeTitan(w, titan);
    expect(me.chain).toBe(4);
    expect(titan.status.has('frozen')).toBe(false);
  });
});

describe('Long Arm (steal + magnet)', () => {
  it.each([[1, 1.6, false], [3, 2.2, true]])('level %i: grapple reaches x%f and drags soldiers to the hooked titan', (level, reach, wide) => {
    const { w, me } = scene(['steal.magnet', level]);
    expect(stat(me, 'grapple.range')).toBeCloseTo(reach);
    const titan = enemyTitan(w, 30), beside = soldier(w, 35), farther = soldier(w, 39);
    hook(w, titan);
    tick(w, 1);
    expect(dist(beside.pos, titan.pos)).toBeLessThan(2);
    expect(beside.status.has('pulled')).toBe(true);
    expect(dist(farther.pos, titan.pos) < 2).toBe(wide);
    expect(titan.pos.x).toBe(30);
  });
});

describe('Hot Wire (steal + overdrive)', () => {
  it.each([[1, 1.3, 1.08 ** 2, 6], [3, 1.7, 1.08 ** 4, 10]])(
    'level %i: hatches open at once and the new titan fires x%f faster for a while', (level, rate, speed, seconds) => {
      const { w, me } = scene(['steal.overdrive', level]);
      expect(stat(me, 'rip.time')).toBe(0);
      expect(stat(me, 'titan.fireRate')).toBe(1);
      steal(w);
      expect(stat(me, 'titan.fireRate')).toBeCloseTo(rate);
      expect(stat(me, 'move.speed')).toBeCloseTo(speed);
      tick(w, seconds - 0.2);
      expect(stat(me, 'titan.fireRate')).toBeCloseTo(rate);
      tick(w, 0.3);
      expect(stat(me, 'titan.fireRate')).toBe(1);
      expect(stat(me, 'move.speed')).toBe(1);
    });
});
