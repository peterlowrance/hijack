// The crew on the radio. The app does this, and nothing else:
//
//   const memory = save.settings.story = readMemory(save.settings.story);
//   const voice = new Voice(sound.engine, { say: (l) => hud.say(l), hush: () => hud.hush(), career: save.career, memory, keep: () => game.keep(), seed });
//   await voice.load();
//   voice.news(news, game.results);    // whatever game.takeNews() returned
//   voice.frame(dt, paused, events, w) // every drawn frame, after the sound engine
//   voice.stop();                      // back to the title
//
//   In a titan, put voice.picture on the dash: cockpit.broadcast(picture.texture, colour of picture.speaker),
//   and hang up when it is null. On foot the crew is only heard, and `picture` is null.
import type { SimEvent } from '../game/core/events';
import type { WorldView } from '../game/core/world';
import { Rng } from '../game/random';
import type { News, Results } from '../game/run/session';
import type * as THREE from 'three';
import { VoiceDirector, type Player } from './director';
import type { Line, Speaker } from './lines';
import { linesOf } from './spoken';
import { TALKS } from './talks';
import { VoicePlayer, type Radio } from './player';

export { VoiceDirector, LATE } from './director';
export { LINES, type Line, type Speaker } from './lines';
export { readMemory, type Memory } from './memory';
export { spoken } from './spoken';
export { VoicePlayer, readingTime, type Radio, type VoiceManifest } from './player';

export interface Subtitles {
  say(line: { who: Speaker; text: string; seconds: number }): void;
  /** The line was cut off. One that finished takes itself down after `seconds`. */
  hush(): void;
}

export class Voice {
  readonly director: VoiceDirector;
  readonly player: VoicePlayer;
  private seconds = 0;
  private inTitan = false;

  constructor(radio: Radio, private readonly o: Subtitles & Player & { seed: number }) {
    this.director = new VoiceDirector(new Rng(o.seed, 'voice'), o);
    this.player = new VoicePlayer(radio);
  }
  load(): Promise<void> { return this.player.load(); }

  news(news: readonly News[], results: Results | null = null): void { this.director.news(news, this.seconds, results); }

  /** Leave out the world while there is none, such as behind the results screen. */
  frame(dt: number, paused: boolean, events: readonly SimEvent[] = [], w: WorldView | null = null): void {
    this.player.hold(paused);
    if (paused) return;
    this.seconds += dt;
    if (w) {
      this.director.hear(events, w, this.seconds);
      this.inTitan = w.player.pilot.seat !== null;
    }
    this.player.frame(dt);
    const line = this.director.next(this.seconds, this.player.speaking);
    if (line) this.say(line); else if (this.director.cut) this.hush();
    const { coming } = this.director;
    if (coming) this.player.prepare(coming);
  }
  private say(line: Line): void {
    const seconds = this.player.play(line);
    this.o.say({ who: line.speaker, text: line.text, seconds });
  }

  /** The first chapter says what this is all about. The intro reads it out over its pictures, unless it has been heard. */
  readonly hook: readonly Line[] = linesOf(TALKS[0]);
  get hooked(): boolean { return this.director.memory.told.includes(TALKS[0].id); }
  /** Says line `n` of it. Returns how many seconds that takes. */
  tell(n: number): number { return this.player.play(this.hook[n]); }
  /** The intro is over, watched or skipped: the crew does not begin again. */
  hookDone(): void {
    this.player.stop();
    if (this.hooked) return;
    this.director.memory.told.push(TALKS[0].id);
    this.o.keep?.();
  }
  /** Every drawn frame behind a menu that talks. */
  idle(dt: number): void { this.player.frame(dt); }

  /** For the dash screen: only in a titan, and only while a clip is running. */
  get picture(): { texture: THREE.Texture; speaker: Speaker } | null {
    return this.inTitan ? this.player.picture : null;
  }

  private hush(): void {
    this.player.stop();
    this.o.hush();
  }
  stop(): void {
    this.director.clear();
    if (this.player.speaking) this.hush();
  }
}
