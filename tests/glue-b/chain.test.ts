import { describe, expect, it } from 'vitest';
import { landed } from '../../src/game/core/holder';
import { Content } from '../../src/game/core/registry';
import { fireWeapon } from '../../src/game/core/use';
import { vec } from '../../src/game/core/vec';
import { drain } from '../../src/game/core/world';
import { scene } from '../game/scene';
import { board, say } from './scene';

describe.each([{ level: 1, keeps: 13, breaks: 11 }, { level: 3, keeps: 11, breaks: 10 }])('Road Runner, level $level', ({ level, keeps, breaks }) => {
  const chainAfterTouchingAt = (speed: number) => {
    const { w, me, pilot } = scene(['road-runner', level]);
    me.chain = 2;
    pilot.vel = vec(speed);
    landed(w, pilot.pos);
    return me.chain;
  };
  it(`keeps the chain at ${keeps} m/s and loses it at ${breaks}`, () => {
    expect(chainAfterTouchingAt(keeps)).toBe(2);
    expect(chainAfterTouchingAt(breaks)).toBe(0);
  });
});

describe.each([{ level: 1, landings: 1 }, { level: 3, landings: 3 }])('Rain Check, level $level', ({ level, landings }) => {
  const set = () => {
    const s = scene(['rain-check', level]);
    s.me.chain = 3;
    /** Feet on the ground for this many ticks, as the player module counts them. */
    const touch = (ticks: number) => { s.pilot.groundTicks = ticks; landed(s.w, s.pilot.pos); return s.me.chain; };
    return { ...s, touch };
  };
  it(`forgives ${landings} landing(s) after an eject, however long you stand there`, () => {
    const { w, me, touch } = set();
    say(w, me, 'eject', { at: vec(), fuse: 0.5 });
    for (let i = 0; i < landings; i++) expect([touch(10), touch(11), touch(90)]).toEqual([3, 3, 3]);
    expect(touch(10)).toBe(0);
  });
  it('also forgives when the ground is only reported once per landing', () => {
    const { w, me, touch } = set();
    say(w, me, 'eject', { at: vec(), fuse: 0.5 });
    for (let i = 0; i < landings; i++) expect(touch(10)).toBe(3);
    expect(touch(10)).toBe(0);
  });
  it('forgives nothing without an eject', () => {
    expect(set().touch(10)).toBe(0);
  });
});

describe.each([{ level: 1, shots: 2 }, { level: 3, shots: 4 }])('Winning Streak, level $level', ({ level, shots }) => {
  const tracers = (chain: number) => {
    const { w, me } = scene(['winning-streak', level]);
    const titan = board(w);
    me.chain = chain;
    drain(w);
    fireWeapon(w, titan, 'minigun', Content.titans.get('minigun').weapon, { aim: vec(1) });
    return drain(w).filter((e) => e.t === 'tracer').length;
  };
  it(`fires ${shots} side by side from the second titan of a chain`, () => {
    expect(tracers(1)).toBe(1);
    expect(tracers(2)).toBe(shots);
  });
  it('leaves the pilot\'s gun alone', () => {
    const { w, me, pilot } = scene(['winning-streak', level]);
    me.chain = 4;
    fireWeapon(w, pilot, 'x', { trigger: 'auto', rate: 1, damage: 1, proc: 1, fire: ({ do: act, muzzle, aim }) => { act.ray(muzzle, aim, { range: 10 }); } });
    expect(drain(w).filter((e) => e.t === 'tracer')).toHaveLength(1);
  });
});
