import { describe, expect, it } from 'vitest';
import { destroy, settle, strike } from '../../src/game/core/damage';
import { leaveTitan } from '../../src/game/core/holder';
import { vec } from '../../src/game/core/vec';
import { drain } from '../../src/game/core/world';
import { add, driving, facing, lost, pass, ult } from './kit';

describe('Twister Core', () => {
  it('hunts soldiers down after the titan is gone and throws them into the sky', () => {
    const { w, me, titan } = driving('twister');
    const mobs = [vec(20, 0, 0), vec(20, 0, -15), vec(-10, 0, 10)].map((at) => add(w, 'trooper', at, 1000));
    let top = 0;
    ult(w, titan, () => { leaveTitan(w, titan); destroy(w, titan, me); });
    pass(w, 7.5, mobs, () => { top = Math.max(top, ...mobs.map((m) => m.pos.y)); });
    expect(mobs.every((m) => lost(m) > 0)).toBe(true);
    expect(top).toBeGreaterThan(4);
    expect(w.zones).toHaveLength(0);
  });
  it('lasts longer with levels', () => {
    const life = (level: number) => {
      const { w, titan } = driving('twister', level);
      let ticks = 0;
      ult(w, titan); pass(w, 20, [], () => { if (w.zones.length) ticks++; });
      return ticks / 60;
    };
    expect(life(1)).toBeCloseTo(7, 0);
    expect(life(3)).toBeCloseTo(11, 0);
  });
  it('a pilot who keeps running outruns the one a boss leaves', () => {
    const { w, boss, pilot } = facing('twister', 12);
    ult(w, boss); pass(w, 8, [pilot], () => { pilot.vel.z = 10; });
    expect(lost(pilot)).toBe(0);
    const stood = facing('twister', 12);
    ult(stood.w, stood.boss); pass(stood.w, 4, [stood.pilot]);
    expect(lost(stood.pilot)).toBeGreaterThan(0);
  });
});

describe('Ball Lightning Core', () => {
  it('throws out more balls with every level, and all of them end', () => {
    for (const [level, balls] of [[1, 8], [3, 12]]) {
      const { w, titan } = driving('ball-lightning', level);
      ult(w, titan); pass(w, 0.1);
      expect(w.shots).toHaveLength(balls);
      pass(w, 6);
      expect(w.shots).toHaveLength(0);
      expect(drain(w).filter((e) => e.t === 'burst')).toHaveLength(balls);
    }
  });
  it('bounces far enough to reach soldiers all round, and tears into titans', () => {
    const { w, titan } = driving('ball-lightning');
    const mobs = Array.from({ length: 30 }, (_, i) => add(w, 'trooper', vec(Math.sin(i / 4.77) * 24, 0, Math.cos(i / 4.77) * 24), 1000));
    ult(w, titan); pass(w, 6);
    expect(mobs.filter((m) => lost(m) > 0).length).toBeGreaterThan(8);
  });
  it('a pilot between two of the boss\'s balls is safe', () => {
    const hurt = (x: number) => {
      const { w, boss, pilot } = facing('ball-lightning', 14);
      boss.pos.y = 6;                                           // where Stormcaller floats
      pilot.pos.x = x;
      ult(w, boss); pass(w, 1.6);
      return lost(pilot);
    };
    const spots = [-8, -6, -4, -2, 0, 2, 4, 6, 8].map(hurt);
    expect(spots.filter((n) => n === 0).length).toBeGreaterThanOrEqual(4);
    expect(Math.max(...spots)).toBeGreaterThan(0);
    expect(Math.max(...spots)).toBeLessThan(100);
  });
});

describe('Lightning Rod Core', () => {
  it('gives the next hits after an ult a bolt each, on foot too, and then runs out', () => {
    const { w, me, titan } = driving('lightning-rod'), foe = add(w, 'titan', vec(0, 0, -20), 100000);
    const shoot = (n: number) => { for (let i = 0; i < n; i++) { strike(w, me, foe, 1, { action: 'gun' }); pass(w, 0.25); } pass(w, 1); };
    const bolts = () => drain(w).filter((e) => e.t === 'burst' && e.source === 'stormcaller.lightning-rod').length;
    shoot(3);
    expect(bolts()).toBe(0);
    ult(w, titan, () => { leaveTitan(w, titan); destroy(w, titan, me); }); pass(w, 0.2);
    shoot(12);
    expect(bolts()).toBe(8);
    shoot(3);
    expect(bolts()).toBe(0);
  });
  it('spends one bolt on one shotgun blast', () => {
    const { w, me, titan } = driving('lightning-rod'), foe = add(w, 'trooper', vec(0, 0, -20), 100000);
    ult(w, titan); pass(w, 0.1);
    for (let i = 0; i < 8; i++) strike(w, me, foe, 1, { action: 'gun' });
    settle(w); pass(w, 1);
    expect(drain(w).filter((e) => e.t === 'burst')).toHaveLength(1);
  });
  it('the boss\'s bolts miss a pilot who keeps moving', () => {
    for (const [speed, hurts] of [[10, false], [0, true]] as const) {
      const { w, boss, pilot } = facing('lightning-rod', 20);
      ult(w, boss); pass(w, 0.1);
      strike(w, boss.holder, pilot, 1); pass(w, 1, [pilot], () => { pilot.vel.x = speed; });
      expect(lost(pilot) > 1).toBe(hurts);
    }
  });
});
