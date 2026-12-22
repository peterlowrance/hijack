import { describe, expect, it } from 'vitest';
import { takeTitan } from '../../src/game/core/holder';
import { stat } from '../../src/game/core/stats';
import { dist, vec } from '../../src/game/core/vec';
import { drain } from '../../src/game/core/world';
import { lost, scene } from '../game/scene';
import { dash, pass, soldier, step, titanAt } from './helpers';

// The test dash runs 4 m along x, so (2, z) is beside its middle.

describe('Live Rail (move.shock)', () => {
  it.each([[1, 20, false], [3, 40, true]])('level %i: zaps the ones you pass for %i or more (7 m away too: %s)', (level, damage, reachesFar) => {
    const { w } = scene(['move.shock', level]);
    const beside = soldier(w, 2, 4), wide = soldier(w, 2, -7);
    dash(w);
    expect(lost(beside)).toBeGreaterThanOrEqual(damage);
    expect(beside.status.has('shocked')).toBe(true);
    expect(lost(wide) > 0).toBe(reachesFar);
  });

  it.each([[1, 1], [3, 3]])('level %i: the lightning jumps to %i enemies you did not pass', (level, jumps) => {
    const { w } = scene(['move.shock', level]);
    soldier(w, 2, 1);
    const onward = [9, 15, 21, 27].map((z) => soldier(w, 2, z));
    dash(w);
    expect(onward.filter((m) => lost(m) > 0)).toHaveLength(jumps);
  });
});

describe('Skid Mark (move.fire)', () => {
  it.each([[1, 3, false], [3, 5, true]])('level %i: the trail lasts %i s (2.8 m to the side burns: %s)', (level, seconds, wide) => {
    const { w } = scene(['move.fire', level]);
    const side = soldier(w, 0, 2.8);
    step(w, vec(0));
    pass(w, 0.6);
    expect(side.status.has('burning')).toBe(wide);
    pass(w, seconds - 1.6);
    const late = soldier(w, 0, 1);
    pass(w, 0.6);
    expect(late.status.has('burning')).toBe(true);
    pass(w, 1);
    expect(w.zones).toHaveLength(0);
  });

  it('only sliding leaves fire', () => {
    const { w } = scene('move.fire');
    step(w, vec(0), 'run');
    expect(w.zones).toHaveLength(0);
  });
});

describe('Cold Shoulder (move.frost)', () => {
  it.each([[1, 4, 2, false], [3, 2, 3.5, true]])('level %i: soldiers freeze at once, a titan after %i passes', (level, passes, seconds, reachesFar) => {
    const { w } = scene(['move.frost', level]);
    const beside = soldier(w, 2, 1), wide = soldier(w, 2, 5.5), titan = titanAt(w, 2, -3);
    dash(w);
    expect([beside.status.has('frozen'), wide.status.has('frozen')]).toEqual([true, reachesFar]);
    for (let i = 1; i < passes; i++) {
      expect(titan.status.has('frozen')).toBe(false);
      dash(w);
    }
    expect(titan.status.has('frozen')).toBe(true);
    pass(w, seconds - 0.1);
    expect(beside.status.has('frozen')).toBe(true);
    pass(w, 0.2);
    expect(beside.status.has('frozen')).toBe(false);
  });
});

describe('Tow Truck (move.magnet)', () => {
  it.each([[1, 1, false], [3, 1.8, true]])('level %i: soldiers follow you for %d s (5.5 m one hooked: %s)', (level, seconds, reachesFar) => {
    const { w, pilot } = scene(['move.magnet', level]);
    const mob = soldier(w, 2, 3), wide = soldier(w, 2, -7.5);
    dash(w);
    pilot.pos = vec(14);
    pass(w, seconds - 0.1);
    expect(dist(mob.pos, pilot.pos)).toBeLessThan(3);
    expect(wide.status.has('pulled')).toBe(reachesFar);
    pass(w, 0.4);
    pilot.pos = vec(40);
    pass(w, 0.5);
    expect(dist(mob.pos, pilot.pos)).toBeGreaterThan(20);
  });

  it('marks a titan as pulled without moving it or you', () => {
    const { w, pilot } = scene('move.magnet');
    const titan = titanAt(w, 2, 3);
    dash(w);
    pass(w, 0.5);
    expect([titan.status.has('pulled'), titan.pos.z, pilot.pos.x]).toEqual([true, 3, 0]);
  });

  it('keeps following you into the titan you board', () => {
    const { w } = scene('move.magnet');
    const mob = soldier(w, 2, 3), mine = titanAt(w, 20);
    dash(w);
    takeTitan(w, mine);
    pass(w, 1);
    expect(dist(mob.pos, mine.pos)).toBeLessThan(3);
  });
});

describe('Second Wind (move.overdrive)', () => {
  it.each([[1, 2, 2.5], [3, 4, 4]])('level %i: %i dashes, and each speeds you up for %d s', (level, charges, seconds) => {
    const { w, me } = scene(['move.overdrive', level]);
    expect(stat(me, 'dash.charges', 1)).toBe(charges);
    dash(w);
    expect(stat(me, 'move.speed')).toBeGreaterThan(1);
    pass(w, seconds - 0.1);
    expect(stat(me, 'move.speed')).toBeGreaterThan(1);
    pass(w, 0.2);
    expect(stat(me, 'move.speed')).toBe(1);
  });

  it('speeds up a titan you are driving', () => {
    const { w, me } = scene('move.overdrive');
    const mine = titanAt(w, 0);
    takeTitan(w, mine);
    drain(w);
    dash(w);
    expect(mine.status.has('hasted')).toBe(true);
    expect(stat(me, 'move.speed')).toBeGreaterThan(1);
  });
});
