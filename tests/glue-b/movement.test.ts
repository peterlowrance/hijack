import { describe, expect, it } from 'vitest';
import { strike } from '../../src/game/core/damage';
import { stat } from '../../src/game/core/stats';
import { vec } from '../../src/game/core/vec';
import { add, lost, row, scene, settle } from '../game/scene';
import { say } from './scene';

describe.each([{ level: 1, hurt: [30, 30, 0, 0, 0] }, { level: 3, hurt: [50, 50, 50, 50, 0] }])('Shock Absorbers, level $level', ({ level, hurt }) => {
  it.each(['double', 'wall'] as const)('a %s jump throws lightning through the nearest enemies', (what) => {
    const { w, me } = scene(['shock-absorbers', level]);
    const mobs = row(w, 5);
    say(w, me, 'jump', { at: vec(), what });
    expect(mobs.map(lost)).toEqual(hurt);
    expect(mobs[0].status.has('shocked')).toBe(true);
  });
  it('an ordinary jump does nothing', () => {
    const { w, me } = scene(['shock-absorbers', level]);
    const [mob] = row(w, 1);
    say(w, me, 'jump', { at: vec(), what: 'jump' });
    expect(lost(mob)).toBe(0);
  });
});

describe.each([{ level: 1, stacks: 1 }, { level: 3, stacks: 3 }])('Tin Opener, level $level', ({ level, stacks }) => {
  const shoot = (grounded: boolean) => {
    const { w, me, pilot } = scene(['tin-opener', level]);
    pilot.grounded = grounded;
    const [mob] = row(w, 1);
    strike(w, me, mob, 20, { action: 'gun' });
    settle(w);
    return { w, me, mob };
  };
  it(`melts ${stacks} layer(s) from the air, so the next shot hurts more`, () => {
    const { w, me, mob } = shoot(false);
    expect(mob.status.get('melted').stacks).toBe(stacks);
    strike(w, me, mob, 20, { action: 'gun' });
    settle(w);
    expect(lost(mob)).toBeCloseTo(20 + 20 * 1.25 ** stacks);
  });
  it('does nothing from the ground', () => {
    expect(shoot(true).mob.status.has('melted')).toBe(false);
  });
});

describe.each([{ level: 1, steps: 4, seconds: 4 }, { level: 3, steps: 2, seconds: 6 }])('Tailwind, level $level', ({ level, steps, seconds }) => {
  const set = () => {
    const s = scene(['tailwind', level]);
    const move = (mode: 'run' | 'slide' | 'wallrun', n: number) => { for (let i = 0; i < n; i++) say(s.w, s.me, 'step', { at: vec(), mode }); };
    return { ...s, move };
  };
  it(`speeds you up every ${steps * 1.5} m of wall-running or sliding, stacking to 5`, () => {
    const { w, me, pilot, move } = set();
    move('wallrun', steps - 1);
    expect(pilot.status.size).toBe(0);
    move('slide', 1);
    expect(pilot.status.get('hasted')).toMatchObject({ stacks: 1, until: w.tick + seconds * 60 });
    move('wallrun', steps * 9);
    expect(stat(me, 'move.speed')).toBeCloseTo(1.08 ** 5);
  });
  it('gives nothing for plain running', () => {
    const { pilot, move } = set();
    move('run', 20);
    expect(pilot.status.size).toBe(0);
  });
});
