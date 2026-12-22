import { describe, expect, it } from 'vitest';
import { newWeapon, stepWeapon } from '../../src/game/core/firing';
import { Content } from '../../src/game/core/registry';
import { stat } from '../../src/game/core/stats';
import type { Actor } from '../../src/game/core/types';
import { dist, forward } from '../../src/game/core/vec';
import { drain } from '../../src/game/core/world';
import { lost, scene } from '../game/scene';
import { bolt, enemyTitan, hit, inTitan, soldier, tick } from './rig';

/** Soldiers in a line, 4 m apart, out beyond the titan. */
const line = (w: Parameters<typeof soldier>[0], n: number): Actor[] => Array.from({ length: n }, (_, i) => soldier(w, 10 + i * 4));

describe('Daisy Chain (titan weapon + shock)', () => {
  it.each([[1, 2, 0.5], [3, 4, 0.7]])('level %i: a hit jumps to %i more', (level, jumps, share) => {
    const { w, titan } = inTitan(['titan.shock', level]);
    const them = line(w, 6);
    hit(w, titan, them[0], 1, 100);
    expect(them.slice(1, jumps + 1).every((a) => a.status.has('shocked'))).toBe(true);
    expect(them.slice(jumps + 1).every((a) => a.hp === a.maxHp)).toBe(true);
    // A tenth more for the one titan in the steal chain.
    expect(lost(them[1])).toBeCloseTo(100 * share * 1.1);
  });

  it('a light weapon saves hits up into one bolt instead of one each', () => {
    const { w, titan } = inTitan('titan.shock');
    const [first, second] = line(w, 2);
    hit(w, titan, first, 0.4);
    hit(w, titan, first, 0.4);
    expect(second.hp).toBe(second.maxHp);
    hit(w, titan, first, 0.4);
    expect(lost(second)).toBeCloseTo(3 * 10 * 0.5 * 1.1);
  });

  it('leaves your pilot gun alone', () => {
    const { w, pilot } = scene('titan.shock');
    const [first, second] = line(w, 2);
    hit(w, pilot, first);
    expect(second.hp).toBe(second.maxHp);
  });
});

describe('Napalm Rounds (titan weapon + fire)', () => {
  it.each([[1, false, false], [3, true, true]])('level %i: hits leave burning ground', (level, wide, long) => {
    const { w, titan } = inTitan(['titan.fire', level]);
    const target = soldier(w, 20);
    hit(w, titan, target);
    tick(w, 0.5);
    expect(target.status.has('burning')).toBe(true);

    const onEdge = soldier(w, 20, 1.5), outside = soldier(w, 20, -2.5);
    tick(w, 0.6);
    expect(onEdge.status.has('burning')).toBe(true);
    expect(outside.status.has('burning')).toBe(wide);

    tick(w, 2.5);
    const late = soldier(w, 21);
    tick(w, 0.6);
    expect(late.status.has('burning')).toBe(long);
  });

  it('a stream of fire on one spot lays one patch, and it can be laid again once it burns out', () => {
    const { w, titan } = inTitan('titan.fire');
    const target = soldier(w, 20);
    for (let i = 0; i < 20; i++) hit(w, titan, target, 0.4);
    expect(w.zones.length).toBe(1);
    tick(w, 4);
    expect(w.zones.length).toBe(0);
    hit(w, titan, target);
    expect(w.zones.length).toBe(1);
  });

  it('never lays more than a dozen patches', () => {
    const { w, titan } = inTitan('titan.fire');
    for (let i = 0; i < 30; i++) hit(w, titan, soldier(w, 20 + i * 5));
    expect(w.zones.length).toBe(12);
  });
});

describe('Deep Freeze (titan weapon + frost)', () => {
  it.each([[1, 2.5, 6], [3, 4, 3]])('level %i: soldiers freeze %f s; a titan takes %i clean hits', (level, seconds, hits) => {
    const { w, titan } = inTitan(['titan.frost', level]);
    const grunt = soldier(w, 20), big = enemyTitan(w, 40);
    hit(w, titan, grunt);
    expect(grunt.status.has('frozen')).toBe(true);
    tick(w, seconds - 0.1);
    expect(grunt.status.has('frozen')).toBe(true);
    tick(w, 0.2);
    expect(grunt.status.has('frozen')).toBe(false);

    for (let i = 1; i < hits; i++) hit(w, titan, big);
    expect(big.status.has('frozen')).toBe(false);
    hit(w, titan, big);
    expect(big.status.has('frozen')).toBe(true);
  });
});

describe('Come Here (titan weapon + magnet)', () => {
  it.each([[1, false], [3, true]])('level %i: firing drags soldiers onto the target', (level, wide) => {
    const { w, titan } = inTitan(['titan.magnet', level]);
    const target = soldier(w, 30), beside = soldier(w, 30, 3.5), farther = soldier(w, 30, -6);
    hit(w, titan, target);
    tick(w, 1);
    expect(dist(beside.pos, target.pos)).toBeLessThan(1.5);
    expect(beside.status.has('pulled')).toBe(true);
    expect(dist(farther.pos, target.pos) < 1.5).toBe(wide);
  });

  it('drags again only after more fire', () => {
    const { w, titan } = inTitan('titan.magnet');
    const target = soldier(w, 30);
    drain(w);
    const pulls = () => drain(w).filter((e) => e.t === 'pull').length;
    hit(w, titan, target);
    expect(pulls()).toBe(1);
    hit(w, titan, target);
    expect(pulls()).toBe(0);
    hit(w, titan, target);
    expect(pulls()).toBe(1);
  });

  it.each([1, 3])('level %i: a shot fired wide curves into the enemy', (level) => {
    for (const [upgrades, lands] of [[[], false], [[['titan.magnet', level]], true]] as const) {
      const { w, titan } = inTitan(...(upgrades as unknown as [string, number][]));
      const target = soldier(w, 0, -30);
      // About twelve degrees to the right of them, and dipping to their chest.
      bolt(w, titan, target, forward(-0.2, Math.atan2(0.9 - titan.eye, 30)));
      tick(w, 1.5);
      expect(target.hp < target.maxHp).toBe(lands);
    }
  });
});

describe('Spin Up (titan weapon + overdrive)', () => {
  it.each([[1, 1.6], [3, 2.2]])('level %i: holding fire speeds the weapon up to x%f, letting go winds it down', (level, top) => {
    const { w, me, titan } = inTitan(['titan.overdrive', level]);
    titan.intent.fire = true;
    hit(w, titan, soldier(w, 20));
    expect(stat(me, 'titan.fireRate')).toBe(1);
    tick(w, 1.3);
    const half = stat(me, 'titan.fireRate');
    expect(half).toBeGreaterThan(1.15);
    expect(half).toBeLessThan(top - 0.15);
    tick(w, 1.5);
    expect(stat(me, 'titan.fireRate')).toBeCloseTo(top);
    expect(titan.status.has('hasted')).toBe(true);
    tick(w, 3);
    expect(stat(me, 'titan.fireRate')).toBeCloseTo(top);
    titan.intent.fire = false;
    tick(w, 1.5);
    expect(stat(me, 'titan.fireRate')).toBe(1);
  });

  it('the minigun gets more rounds out in the same time', () => {
    const rounds = (...upgrades: string[]): number => {
      const { w, titan } = inTitan(...upgrades);
      const minigun = Content.titans.get('minigun').weapon, gun = newWeapon('minigun');
      titan.intent.fire = true;
      drain(w);
      let fired = 0;
      for (let i = 0; i < 180; i++) {
        stepWeapon(w, titan, gun, minigun, true);
        tick(w);
        fired += drain(w).filter((e) => e.t === 'fired').length;
      }
      return fired;
    };
    expect(rounds('titan.overdrive')).toBeGreaterThan(rounds() + 5);
  });
});

describe('steal and titan weapon boons together', () => {
  it('lightning carries the fire and the frost to whoever it jumps to', () => {
    const { w, titan } = inTitan('titan.shock', 'titan.fire', 'titan.frost');
    const [first, second, third] = line(w, 3);
    hit(w, titan, first);
    tick(w, 0.6);
    expect(second.status.has('burning')).toBe(true);
    expect(third.status.has('burning')).toBe(true);
    hit(w, titan, first);
    tick(w);
    expect(second.status.has('frozen')).toBe(true);
  });

  it('all ten at level 8 in a crowd settle without running away', () => {
    const ids = ['shock', 'fire', 'frost', 'magnet', 'overdrive'].flatMap((e) => [`steal.${e}`, `titan.${e}`]);
    const { w, titan } = inTitan(...ids.map((id) => [id, 8] as [string, number]));
    const crowd = Array.from({ length: 40 }, (_, i) => soldier(w, 8 + (i % 8) * 3, (i >> 3) * 3, 100000));
    titan.intent.fire = true;
    const minigun = Content.titans.get('minigun').weapon, gun = newWeapon('minigun');
    for (let i = 0; i < 300; i++) {
      stepWeapon(w, titan, gun, minigun, true);
      if (i % 5 === 0) hit(w, titan, crowd[i % crowd.length]);
      else tick(w);
    }
    expect(w.muted).toBe(0);
    expect(w.zones.length).toBeLessThanOrEqual(13);
    expect(crowd.every((a) => Number.isFinite(a.hp) && Number.isFinite(a.pos.x))).toBe(true);
  });
});
