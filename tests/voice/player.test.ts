import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SimEvent } from '../../src/game/core/events';
import { Voice, VoicePlayer, LINES, readingTime, type Line } from '../../src/voice';
import { scene } from '../game/scene';

/** Just enough of a video element: it plays when time is told to pass. */
class FakeVideo {
  static all: FakeVideo[] = [];
  src = ''; currentTime = 0; ended = false; paused = true; readyState = 4;
  refuses = false; length = 3;
  private heard: Record<string, () => void> = {};
  constructor() { FakeVideo.all.push(this); }
  addEventListener(name: string, f: () => void) { this.heard[name] = f; }
  removeAttribute() { this.src = ''; }
  load() { this.currentTime = 0; this.ended = false; }
  play() { if (this.refuses) return Promise.reject(new Error('no')); this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  fail() { this.heard.error(); }
  static pass(dt: number) {
    for (const v of FakeVideo.all) if (!v.paused && !v.ended) { v.currentTime += dt; if (v.currentTime >= v.length) { v.ended = true; v.paused = true; } }
  }
}
const [first, second] = LINES;
const ducks: number[] = [];
const radio = { ctx: { createMediaElementSource: () => ({ connect() {} }) }, voiceInput: {}, duck: (_: string, db: number) => { ducks.push(db); } } as any;

async function withClips(...lines: Line[]) {
  FakeVideo.all = []; ducks.length = 0;
  const clips = Object.fromEntries(lines.map((l) => [l.id, { text: l.text, seconds: 3, bytes: 1 }]));
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ clips }) }));
  const p = new VoicePlayer(radio, 'voice/', () => new FakeVideo() as any);
  await p.load();
  const pass = (seconds: number) => { for (let i = 0; i < seconds * 20; i++) { FakeVideo.pass(0.05); p.frame(0.05); } };
  return { p, pass, playing: () => FakeVideo.all.filter((v) => !v.paused) };
}
afterEach(() => vi.unstubAllGlobals());

describe('the voice player', () => {
  it('plays a clip, holds the music down, shows the face, and stops with it', async () => {
    const { p, pass, playing } = await withClips(first);
    expect(p.play(first)).toBe(3);
    expect(p.picture).toBeNull();
    pass(1);
    expect(playing()[0].src).toBe(`voice/${first.id}.mp4`);
    expect(p.picture.speaker).toBe(first.speaker);
    expect(ducks.length).toBeGreaterThan(2);
    pass(2.2);
    expect(p.speaking).toBe(false);
    expect(p.picture).toBeNull();
  });
  it('says a line without a clip, or with one that has other words, as text for as long as it takes to read', async () => {
    const { p, pass, playing } = await withClips({ ...first, text: 'Old words.' });
    expect(p.play(first)).toBe(readingTime(first.text));
    pass(1);
    expect(p.speaking).toBe(true);
    expect(playing()).toHaveLength(0);
    pass(4);
    expect(p.speaking).toBe(false);
  });
  it('survives a clip that will not play, or never starts, or breaks off', async () => {
    const { p, pass } = await withClips(first);
    for (const v of FakeVideo.all) v.refuses = true;
    p.play(first);
    await Promise.resolve(); await Promise.resolve();
    pass(1);
    expect(p.speaking).toBe(true);
    expect(p.picture).toBeNull();
    pass(5);
    expect(p.speaking).toBe(false);
    for (const v of FakeVideo.all) v.refuses = false;
    p.play(first);
    pass(0.5);
    FakeVideo.all.find((v) => !v.paused).fail();
    pass(0.1);
    expect(p.speaking).toBe(false);
  });
  it('never has two clips running, and uses the one it prepared', async () => {
    const { p, pass, playing } = await withClips(first, second);
    p.play(first);
    pass(0.5);
    p.prepare(second);
    const ready = FakeVideo.all.find((v) => v.src.includes(second.id));
    expect(ready.paused).toBe(true);
    p.play(second);
    expect(playing()).toEqual([ready]);
    pass(1);
    expect(p.picture.speaker).toBe(second.speaker);
  });
  it('stops in the middle of a word while the game is paused', async () => {
    const { p, pass, playing } = await withClips(first);
    p.play(first);
    pass(1);
    p.hold(true);
    pass(20);
    expect(playing()).toHaveLength(0);
    expect(p.speaking).toBe(true);
    p.hold(false);
    pass(2.2);
    expect(p.speaking).toBe(false);
  });
});

it('goes quiet in the middle of a word when a talk has to end', async () => {
  await withClips();
  vi.stubGlobal('document', { createElement: () => new FakeVideo() });
  const said: string[] = [], talks = [{ id: 't', kind: 'chapter', of: null, when: 'doors', lines: [{ speaker: 'static', text: 'One.' }, { speaker: 'cinder', text: 'Two.' }] }] as const;
  const voice = new Voice(radio, { say: (l) => said.push(l.text), hush: () => said.push('hush'), seed: 1, talks }), { w } = scene();
  const pass = (seconds: number) => { for (let i = 0; i < seconds * 20; i++) voice.frame(0.05, false, [], w); };
  voice.news([{ t: 'doors' }]);
  pass(2);
  expect(said).toEqual(['One.']);
  voice.news([{ t: 'room', room: 3, biome: 'shipyard', boss: 'icebreaker', elite: false }]);
  pass(5);
  expect(said).toEqual(['One.', 'hush']);
  expect(voice.player.speaking).toBe(false);
});

it('is heard on foot and seen only in a titan, with subtitles either way', async () => {
  await withClips();
  vi.stubGlobal('document', { createElement: () => new FakeVideo() });
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ clips: Object.fromEntries(LINES.map((l) => [l.id, { text: l.text, seconds: 3, bytes: 1 }])) }) }));
  const said: string[] = [], voice = new Voice(radio, { say: (l) => said.push(l.text), hush: () => said.push('hush'), seed: 1 });
  await voice.load();
  const { w, pilot } = scene();
  const pass = (seconds: number, events: SimEvent[] = []) => { for (let i = 0; i < seconds * 20; i++) { FakeVideo.pass(0.05); voice.frame(0.05, false, i ? [] : events, w); } };
  pilot.hp = 10;
  pass(1);
  expect(said).toHaveLength(1);
  expect(voice.player.picture).not.toBeNull();
  expect(voice.picture).toBeNull();
  const { spawnTitan } = await import('../../src/game/titan/spawn');
  pilot.seat = spawnTitan(w, 'tesla', { x: 0, y: 0, z: 0 });
  pass(0.5);
  expect(voice.picture).not.toBeNull();
  voice.stop();
  expect(said.at(-1)).toBe('hush');
});
