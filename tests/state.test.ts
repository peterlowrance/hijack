// Unit tests for pure game rules — no browser, no WebGL. This is the pattern:
// put rules in src/game/, test them here, debug logic deterministically instead
// of guessing from screenshots.
import { describe, it, expect } from 'vitest';
import { GameState } from '../src/game/state';
import { Constants } from '../src/game/constants';
import { createSeededRandom } from '../src/game/random';

describe('GameState', () => {
  it('starts in menu and is not playing', () => {
    const s = new GameState();
    expect(s.phase).toBe('menu');
    expect(s.started).toBe(false);
    expect(s.gameOver).toBe(false);
  });

  it('doing nothing loses — the clock always runs out', () => {
    const s = new GameState();
    s.start();
    s.tick(Constants.START_TIME + 0.01);
    expect(s.gameOver).toBe(true);
    expect(s.result).toBe('lose');
  });

  it('collecting the target score wins', () => {
    const s = new GameState();
    s.start();
    for (let i = 0; i < Constants.TARGET_SCORE; i++) s.collect();
    expect(s.result).toBe('win');
    expect(s.score).toBe(Constants.TARGET_SCORE);
  });

  it('collecting buys time, so a competent player can survive', () => {
    const s = new GameState();
    s.start();
    s.tick(Constants.START_TIME - 1); // nearly out of time
    s.collect();
    expect(s.timeLeft).toBeGreaterThan(Constants.TIME_PER_PICKUP);
    expect(s.gameOver).toBe(false);
  });

  it('ignores input once the run is over', () => {
    const s = new GameState();
    s.start();
    s.end('lose');
    s.collect();
    expect(s.score).toBe(0);
  });

  it('restart resets score and clock, and keeps the best score', () => {
    const s = new GameState();
    s.start();
    s.collect();
    s.end('lose');
    expect(s.bestScore).toBe(1);
    s.start();
    expect(s.score).toBe(0);
    expect(s.timeLeft).toBe(Constants.START_TIME);
    expect(s.bestScore).toBe(1);
  });

  it('mute toggles both ways', () => {
    const s = new GameState();
    expect(s.toggleMute()).toBe(true);
    expect(s.toggleMute()).toBe(false);
  });
});

describe('seeded random', () => {
  it('same seed replays the same sequence', () => {
    const a = createSeededRandom(42);
    const b = createSeededRandom(42);
    const seqA = [a(), a(), a()];
    const seqB = [b(), b(), b()];
    expect(seqA).toEqual(seqB);
  });

  it('different seeds diverge, and output stays in [0,1)', () => {
    const a = createSeededRandom(1);
    const b = createSeededRandom(2);
    expect(a()).not.toBe(b());
    const c = createSeededRandom(7);
    for (let i = 0; i < 200; i++) {
      const v = c();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
