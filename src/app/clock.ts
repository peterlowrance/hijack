import { DT } from '../game/core/tuning';

/** Never catch up more than this much after a slow frame, in real seconds: drop time instead of spiralling. */
const MOST = 0.1;
/** Frozen time allowed in any one second. */
const STOP_BUDGET = 0.2;

/**
 * Turns real time into whole ticks. Slow motion runs fewer of them, and a hit
 * can stop them for a moment. A tick is always the same length.
 */
export class Clock {
  private acc = 0;
  private stop = 0;
  private now = 0;
  /** Freezes of the last second: when, and how much time went by frozen. */
  private readonly spent: { at: number; for: number }[] = [];

  /** Freeze the picture for a moment. The longest request wins; they do not add up. */
  freeze(seconds: number): void {
    this.stop = Math.max(this.stop, seconds);
  }

  /** Runs the ticks that are due and returns how far between the last two we are, 0..1. `scale` is asked again after every tick. */
  advance(dt: number, scale: () => number, tick: () => void): number {
    this.now += dt;
    while (this.spent.length && this.spent[0].at < this.now - 1) this.spent.shift();
    if (this.stop > 0) {
      const left = STOP_BUDGET - this.spent.reduce((n, s) => n + s.for, 0);
      if (left > 0) {
        const held = Math.min(dt, this.stop, left);
        this.stop -= held;
        this.spent.push({ at: this.now, for: held });
        return this.acc / DT;
      }
      this.stop = 0;
    }
    this.acc += Math.min(dt, MOST) * scale();
    // A hair of slack, or rounding makes a steady 60 Hz run 0, 2, 0, 2 ticks.
    while (this.acc >= DT - 1e-9) {
      this.acc = Math.max(0, this.acc - DT);
      tick();
      if (this.stop > 0) break;
    }
    return Math.min(1, this.acc / DT);
  }

  reset(): void {
    this.acc = this.stop = 0;
    this.spent.length = 0;
  }
}
