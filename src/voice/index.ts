// The crew on the radio. The app does this, and nothing else:
//
//   const voice = new Voice(sound.engine, { say: (l) => hud.say(l), hush: () => hud.hush(), runs: save.career.runs, seed });
//   await voice.load();
//   voice.news(news);                  // whatever game.takeNews() returned
//   voice.frame(dt, paused, events, w) // every drawn frame, after the sound engine
//   voice.stop();                      // back to the title
//
//   In a titan, put voice.picture on the dash: cockpit.broadcast(picture.texture, colour of picture.speaker),
//   and hang up when it is null. On foot the crew is only heard, and `picture` is null.
import type { SimEvent } from '../game/core/events';
import type { WorldView } from '../game/core/world';
import { Rng } from '../game/random';
import type { News } from '../game/run/session';
import type * as THREE from 'three';
import { VoiceDirector } from './director';
import type { Line, Speaker } from './lines';
import { VoicePlayer, type Radio } from './player';

export { VoiceDirector, LATE } from './director';
export { LINES, type Line, type Speaker } from './lines';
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

  constructor(radio: Radio, private readonly o: Subtitles & { seed: number; runs?: number }) {
    this.director = new VoiceDirector(new Rng(o.seed, 'voice'), { runs: o.runs });
    this.player = new VoicePlayer(radio);
  }
  load(): Promise<void> { return this.player.load(); }

  news(news: readonly News[]): void { this.director.news(news, this.seconds); }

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
    if (line) this.say(line);
    const { reply } = this.director;
    if (reply) this.player.prepare(reply);
  }
  private say(line: Line): void {
    const seconds = this.player.play(line);
    this.o.say({ who: line.speaker, text: line.text, seconds });
  }

  /** For the dash screen: only in a titan, and only while a clip is running. */
  get picture(): { texture: THREE.Texture; speaker: Speaker } | null {
    return this.inTitan ? this.player.picture : null;
  }

  stop(): void {
    this.director.clear();
    if (this.player.speaking) this.o.hush();
    this.player.stop();
  }
}
