import { describe, expect, it } from 'vitest';
import { Clock } from '../../src/app/clock';

/** Runs a second of frames and counts the ticks. */
function ticksIn(clock: Clock, seconds: number, fps: number, scale = 1, everyFrame: () => void = () => {}): number {
  let n = 0;
  for (let i = 0; i < Math.round(seconds * fps); i++) { everyFrame(); clock.advance(1 / fps, () => scale, () => { n++; }); }
  return n;
}

describe('game time', () => {
  it.each([30, 60, 75, 144])('runs at the same speed on a %i Hz screen', (fps) => {
    expect(Math.abs(ticksIn(new Clock(), 4, fps) - 240)).toBeLessThanOrEqual(1);
  });

  it('gives a 60 Hz screen exactly one tick a frame, so nothing judders', () => {
    const clock = new Clock();
    for (let i = 0; i < 600; i++) {
      let n = 0;
      clock.advance(1 / 60, () => 1, () => { n++; });
      expect(n).toBe(1);
    }
  });

  it('slows down by running fewer ticks, and stays smooth in between', () => {
    const clock = new Clock();
    expect(Math.abs(ticksIn(clock, 2, 60, 0.35) - 42)).toBeLessThanOrEqual(1);
    const alphas = Array.from({ length: 3 }, () => clock.advance(1 / 60, () => 0.35, () => {}));
    expect(new Set(alphas.map((a) => a.toFixed(3))).size).toBe(3);
  });

  it('drops time after a long hang instead of racing to catch up', () => {
    let n = 0;
    new Clock().advance(3, () => 1, () => { n++; });
    expect(n).toBe(6);
  });

  it('freezes for the longest request, not the sum', () => {
    const clock = new Clock();
    clock.freeze(0.05); clock.freeze(0.1); clock.freeze(0.08);
    // 0.1 s of 60 frames is 6 frames without a tick.
    expect(ticksIn(clock, 1, 60)).toBeGreaterThanOrEqual(53);
    expect(ticksIn(new Clock(), 1, 60)).toBe(60);
  });

  it('never freezes more than a fifth of any second, however much is asked for', () => {
    expect(ticksIn(asking(), 5, 60)).toBeGreaterThanOrEqual(5 * 60 * 0.78);
    function asking(): Clock {
      const clock = new Clock(), advance = clock.advance.bind(clock);
      clock.advance = (...args) => { clock.freeze(0.12); return advance(...args); };
      return clock;
    }
  });

  it('stops at the tick that asked for the freeze', () => {
    const clock = new Clock();
    let n = 0;
    clock.advance(0.1, () => 1, () => { if (++n === 2) clock.freeze(0.05); });
    expect(n).toBe(2);
  });
});
