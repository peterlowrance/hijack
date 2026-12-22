// Plays the crew's clips: one line at a time, the sound through the radio, the
// picture as a texture for the cockpit screen. Two video elements take turns, one
// playing and one loading. A line without a clip is still a line: it is over after
// the time it takes to read.
import * as THREE from 'three';
import type { Line, Speaker } from './lines';

/** What this needs from the sound engine. `voiceInput` already sounds like a radio. */
export interface Radio {
  readonly ctx: BaseAudioContext;
  readonly voiceInput: AudioNode;
  duck(bus: 'music', decibels: number, seconds: number): void;
}

/** public/voice/manifest.json, written by scripts/assets/voice.mjs. */
export interface VoiceManifest { clips: Record<string, { text: string; seconds: number; bytes: number }> }

/** Seconds a clip gets to start before the line goes on without it. */
const PATIENCE = 0.8;
const DUCK_DB = -9;
/** The music is held down in short steps, so it comes back by itself when a line is cut off. */
const DUCK_STEP = 0.25;

/** Seconds a line without sound stays up. */
export const readingTime = (text: string): number => Math.max(2.2, 0.8 + text.split(/\s+/).length * 0.27);

interface Deck {
  video: HTMLVideoElement;
  picture: THREE.VideoTexture;
  /** Id of the clip in it. */
  clip: string | null;
  broken: boolean;
}

export class VoicePlayer {
  private clips: VoiceManifest['clips'] = {};
  private readonly decks: Deck[];
  private line: Line | null = null;
  /** The deck saying the line, or null when there is only text. */
  private deck: Deck | null = null;
  private started = false;
  private waited = 0;
  private left = 0;
  private ducked = 0;
  private held = false;

  constructor(private readonly radio: Radio, private readonly base = 'voice/', video = () => document.createElement('video')) {
    this.decks = [this.build(video()), this.build(video())];
  }

  private build(video: HTMLVideoElement): Deck {
    video.playsInline = true;
    video.preload = 'auto';
    const picture = new THREE.VideoTexture(video);
    picture.generateMipmaps = false;
    const deck: Deck = { video, picture, clip: null, broken: false };
    video.addEventListener('error', () => { deck.broken = true; });
    (this.radio.ctx as AudioContext).createMediaElementSource(video).connect(this.radio.voiceInput);
    return deck;
  }

  /** Finds out which clips exist. Without the list every line is text only. */
  async load(): Promise<void> {
    try {
      const res = await fetch(`${this.base}manifest.json`);
      if (res.ok) this.clips = (await res.json() as VoiceManifest).clips;
    } catch { /* text only */ }
  }
  /** Lines whose clip says exactly their text. */
  has(line: Line): boolean {
    return this.clips[line.id]?.text === line.text;
  }

  /** Loads a line that is likely to come next into the idle deck. */
  prepare(line: Line): void {
    if (this.has(line)) this.fill(this.idle(line), line);
  }
  private idle(line: Line): Deck {
    const free = this.decks.filter((d) => d !== this.deck);
    return free.find((d) => d.clip === line.id) ?? free[0];
  }
  private fill(deck: Deck, line: Line): void {
    if (deck.clip === line.id && !deck.broken) return;
    deck.clip = line.id;
    deck.broken = false;
    deck.video.src = `${this.base}${line.id}.mp4`;
    deck.video.load();
  }

  /** Says a line, instead of whatever was being said. Returns how long it will take. */
  play(line: Line): number {
    const next = this.has(line) ? this.idle(line) : null;
    this.stop();
    this.line = line;
    this.waited = this.ducked = 0;
    this.left = next ? this.clips[line.id].seconds : readingTime(line.text);
    if (next) {
      this.fill(next, line);
      this.deck = next;
      next.video.currentTime = 0;
      this.roll(next);
    }
    return this.left;
  }
  private roll(deck: Deck): void {
    const line = this.line;
    // Refused before the first click, or a damaged file. A stopped line also ends up here: that is not a fault.
    deck.video.play().catch(() => { if (this.line === line && this.deck === deck && !this.held) deck.broken = true; });
  }

  stop(): void {
    this.deck?.video.pause();
    this.deck = this.line = null;
    this.started = false;
  }

  /** Holds the line in the middle of a word while the game is paused. */
  hold(on: boolean): void {
    if (on === this.held) return;
    this.held = on;
    if (!this.deck) return;
    if (on) this.deck.video.pause();
    else this.roll(this.deck);
  }

  /** Once per drawn frame, with real seconds. */
  frame(dt: number): void {
    if (!this.line || this.held) return;
    const { deck } = this;
    if (deck && !this.started) {
      if (!deck.broken && deck.video.currentTime > 0) this.started = true;
      else if (deck.broken || (this.waited += dt) > PATIENCE) this.goOnWithout(deck);
      else return;
    }
    this.left -= dt;
    if (!this.deck) { if (this.left <= 0) this.stop(); return; }
    // The clip decides when it is over, unless it hangs.
    if (deck.broken || deck.video.ended || this.left < -PATIENCE) { this.stop(); return; }
    this.ducked -= dt;
    if (this.ducked <= 0) { this.ducked = DUCK_STEP; this.radio.duck('music', DUCK_DB, DUCK_STEP * 2); }
  }
  private goOnWithout(deck: Deck): void {
    deck.video.pause();
    // Forget what is in it, so the next time it is loaded afresh.
    deck.clip = null;
    this.deck = null;
    this.left = readingTime(this.line.text) - this.waited;
  }

  get speaking(): boolean { return this.line !== null; }
  /** The face for the cockpit screen, once there is something to see. */
  get picture(): { texture: THREE.Texture; speaker: Speaker } | null {
    return this.deck && this.started ? { texture: this.deck.picture, speaker: this.line.speaker } : null;
  }

  dispose(): void {
    this.stop();
    for (const d of this.decks) { d.picture.dispose(); d.video.removeAttribute('src'); d.video.load(); }
  }
}
