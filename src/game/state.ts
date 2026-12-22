// Pure game state + rules. NO three.js and NO DOM imports — that is what lets
// vitest run this in Node with no browser. Keep game rules here; keep rendering
// in src/main.ts. This split is why you can debug logic deterministically
// instead of guessing from screenshots.
import { Constants } from './constants';

export type Phase = 'menu' | 'playing' | 'gameover';
export type Result = null | 'win' | 'lose';

export class GameState {
  phase: Phase = 'menu';
  result: Result = null;
  score = 0;
  bestScore = 0;
  timeLeft: number = Constants.START_TIME;
  isMuted = false;

  get started(): boolean {
    return this.phase === 'playing';
  }

  get gameOver(): boolean {
    return this.phase === 'gameover';
  }

  start(): void {
    this.phase = 'playing';
    this.result = null;
    this.score = 0;
    this.timeLeft = Constants.START_TIME;
  }

  collect(): void {
    if (this.phase !== 'playing') return;
    this.score += 1;
    this.timeLeft += Constants.TIME_PER_PICKUP;
    if (this.score >= Constants.TARGET_SCORE) this.end('win');
  }

  /** Advance the clock. Running out of time is the fail condition, so doing
   *  nothing always loses — never make a no-input run winnable. */
  tick(dt: number): void {
    if (this.phase !== 'playing') return;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.end('lose');
    }
  }

  end(result: Exclude<Result, null>): void {
    this.phase = 'gameover';
    this.result = result;
    if (this.score > this.bestScore) this.bestScore = this.score;
  }

  toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    return this.isMuted;
  }
}
