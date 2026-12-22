import { describe, expect, it } from 'vitest';
import { dist, vec } from '../../src/game/core/vec';
import { drain } from '../../src/game/core/world';
import { add, crash, driving, eject, lost, pass } from './kit';

describe('Storm Front (eject.shock)', () => {
  const storm = (level: number) => {
    const s = driving('eject.shock', level);
    // Six soldiers spread too far apart to share a bolt, and out of the blast.
    const mobs = [0, 1, 2, 3, 4, 5].map((i) => add(s.w, 'trooper', vec(11 * Math.cos(i), 0, 11 * Math.sin(i)), 1000));
    eject(s);
    crash(s);
    drain(s.w);
    return { ...s, mobs };
  };
  const bolts = (w: ReturnType<typeof storm>['w']) => drain(w).filter((e) => e.t === 'burst').length;
  it('keeps striking two at a time for four seconds, then stops', () => {
    const { w, mobs } = storm(1);
    pass(w, 1 / 60);
    expect(bolts(w)).toBe(2);
    expect(mobs.filter((m) => m.status.has('shocked'))).toHaveLength(2);
    pass(w, 4);
    expect(bolts(w)).toBe(14);
    pass(w, 2);
    expect(bolts(w)).toBe(0);
  });
  it('strikes four at a time, longer, at level 3', () => {
    const { w } = storm(3);
    pass(w, 1 / 60);
    expect(bolts(w)).toBe(4);
    pass(w, 7);
    expect(bolts(w)).toBe(44);
  });
});

describe('Scorched Earth (eject.fire)', () => {
  const crater = (level: number) => {
    const s = driving('eject.fire', level);
    eject(s);
    crash(s);
    const inside = add(s.w, 'trooper', vec(6, 0, 0), 1000), edge = add(s.w, 'trooper', vec(11, 0, 0), 1000);
    return { ...s, inside, edge };
  };
  it('sets fire to whoever walks in, worse the longer they stay', () => {
    const { w, inside, edge } = crater(1);
    pass(w, 3);
    expect(inside.status.get('burning').stacks).toBe(5);
    expect(lost(inside)).toBeGreaterThan(30);
    expect(lost(edge)).toBe(0);
    pass(w, 8);
    expect(inside.status.has('burning')).toBe(false);
  });
  it('is wider and lasts longer at level 3', () => {
    const { w, edge } = crater(3);
    pass(w, 11);
    expect(edge.status.has('burning')).toBe(true);
  });
});

describe('Flash Freeze (eject.frost)', () => {
  const blast = (level: number) => {
    const s = driving('eject.frost', level);
    const weak = add(s.w, 'trooper', vec(4, 0, 0), 50), tough = add(s.w, 'trooper', vec(-4, 0, 0), 500);
    const past = add(s.w, 'trooper', vec(0, 0, 10)), farther = add(s.w, 'trooper', vec(0, 0, 14));
    eject(s);
    crash(s);
    return { ...s, weak, tough, past, farther };
  };
  it('freezes survivors, including just past the blast', () => {
    const { w, weak, tough, past, farther } = blast(1);
    expect(weak.alive).toBe(false);
    expect([tough, past, farther].map((m) => m.status.has('frozen'))).toEqual([true, true, false]);
    pass(w, 4.1);
    expect(tough.status.has('frozen')).toBe(false);
  });
  it('reaches further and holds longer at level 3', () => {
    const { w, farther } = blast(3);
    pass(w, 5);
    expect(farther.status.has('frozen')).toBe(true);
  });
});

describe('Group Hug (eject.magnet)', () => {
  const hug = (level: number) => {
    const s = driving('eject.magnet', level);
    const near = add(s.w, 'trooper', vec(14, 0, 0)), far = add(s.w, 'trooper', vec(0, 0, 22));
    const plan = eject(s);
    pass(s.w, plan.fuse);
    return { ...s, near, far, plan };
  };
  it('has everyone at the wreck before it blows', () => {
    const s = hug(1);
    expect(s.plan.fuse).toBe(0.9);
    expect(dist(s.near.pos, s.titan.pos)).toBeLessThan(2);
    expect(dist(s.far.pos, s.titan.pos)).toBe(22);
    crash(s);
    expect([lost(s.near), lost(s.far)]).toEqual([100, 0]);
  });
  it('drags from further at level 3', () => {
    const s = hug(3);
    expect(dist(s.far.pos, s.titan.pos)).toBeLessThan(2);
  });
});

describe('Big Air (eject.overdrive)', () => {
  it('launches higher with slow motion, more of both at level 3', () => {
    const one = eject(driving('eject.overdrive', 1)), three = eject(driving('eject.overdrive', 3));
    expect(one.height).toBeCloseTo(26);
    expect(one.slowmo).toBeCloseTo(1.2);
    expect(three.height).toBeCloseTo(34);
    expect(three.slowmo).toBeCloseTo(2);
  });
});
