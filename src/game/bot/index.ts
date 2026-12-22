/**
 * A player made of code. It sees what is on screen, a moment late, and answers
 * with keys and mouse movement:
 *
 *   const bot = new Bot('average', seed), keys = new Keyboard();
 *   for (const e of bot.play(game, events, keys.yaw, keys.pitch)) keys.push(e);   // or send them to the page as DOM events
 *   events = game.step(keys.frame());
 *
 * Call it once per tick. It also picks cards and starts nothing by itself.
 */
import type { SimEvent } from '../core/events';
import { ticks } from '../core/tuning';
import { Rng } from '../random';
import type { Session } from '../run/session';
import { Hands } from './hands';
import type { RawInput } from './keys';
import { Mind, pickCard } from './mind';
import { skillOf, type BotKind, type Skill } from './skills';

export { Keyboard, type RawInput } from './keys';
export { BOTS, SKILLS, type BotKind } from './skills';

export class Bot {
  private readonly skill: Skill;
  private readonly rng: Rng;
  private readonly mind: Mind;
  private readonly hands: Hands;
  private reading = 0;

  constructor(readonly kind: BotKind, seed: number) {
    this.skill = skillOf(kind);
    this.rng = new Rng(seed, `bot.${kind}`);
    this.mind = new Mind(kind, this.skill, this.rng);
    this.hands = new Hands(this.skill, this.rng);
  }

  /** `yaw` and `pitch` are where the view points now: the same angles the input carries. */
  play(game: Session, events: readonly SimEvent[], yaw: number, pitch: number): readonly RawInput[] {
    if (this.kind === 'idle') return [];
    if (game.phase === 'cards') {
      // Reading takes a while.
      if (++this.reading > ticks(this.skill.reaction * 6)) { this.reading = 0; game.choose(pickCard(game, this.skill, this.rng)); }
      return [];
    }
    if (!game.running) return [];
    return this.hands.drive(this.mind.think(game, events, yaw, pitch), yaw, pitch);
  }
}
