// What the player is told about their own deeds, and where the ones they killed fly.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { newBossRig } from '../../src/game/boss/rig';
import { FeatReader, freezeFor } from '../../src/app/feel';
import type { SimEvent } from '../../src/game/core/events';
import { takeTitan } from '../../src/game/core/holder';
import { vec } from '../../src/game/core/vec';
import { drain, type World } from '../../src/game/core/world';
import { stomp } from '../../src/game/titan/feet';
import { spawnTitan } from '../../src/game/titan/spawn';
import { heal, strike } from '../../src/game/core/damage';
import { launch } from '../../src/render/throws';
import { AudioCues, type AudioEngine, type PlayOptions } from '../../src/audio';
import { add, scene, settle } from '../game/scene';

type Died = Extract<SimEvent, { t: 'died' }>;
function drive(w: World) {
  const t = spawnTitan(w, 'minigun', vec());
  takeTitan(w, t);
  w.player.mode = { k: 'titan', titan: t, code: null };
  settle(w);
  drain(w);
  return t;
}
const crowd = (w: World, n: number) => Array.from({ length: n }, (_, i) => add(w, 'swarm', vec(Math.cos(i) * 3, 0, -1 + Math.sin(i) * 3), 30));

describe('call-outs', () => {
  it('counts everyone under one stomp, and freezes longer for a crowd than for nobody', () => {
    const { w } = scene(), t = drive(w), reader = new FeatReader();
    crowd(w, 10);
    stomp(w, t); settle(w);
    const events = drain(w);
    expect(reader.read(events, w).calls).toEqual([expect.objectContaining({ word: 'Stomp', count: 10, size: 4 })]);
    expect(freezeFor(events, w)).toBeGreaterThan(freezeFor([], w));
    expect(freezeFor(events, w)).toBeLessThanOrEqual(0.12);
    w.tick += 60;
    crowd(w, 1);
    stomp(w, t); settle(w);
    expect(reader.read(drain(w), w).calls).toEqual([expect.objectContaining({ word: 'Stomp', count: null, size: 1 })]);
  });

  it('says nothing about one gun kill, then counts kills that follow each other', () => {
    const { w, me } = scene(), reader = new FeatReader(), words: string[] = [];
    for (let i = 0; i < 4; i++) {
      strike(w, me, add(w, 'trooper', vec(0, 0, -20), 5), 50, { action: 'gun' });
      settle(w);
      words.push(reader.read(drain(w), w).calls.map((c) => `${c.word} ${c.count ?? ''}`.trim()).join());
      w.tick += 40;
    }
    expect(words).toEqual(['', 'Double kill', 'Triple kill', 'Multi kill 4']);
  });

  it('sends health from a glory kill, and only when some was won', () => {
    const { w, me, pilot } = scene(), reader = new FeatReader();
    pilot.hp = 50;
    const finish = () => { w.player.glory = { target: add(w, 'trooper', vec(0, 0, -4), 5), since: 0, move: 'punch' }; heal(w, me, 20, 'glory'); };
    finish();
    expect(reader.read(drain(w), w).gifts).toEqual([{ at: vec(0, 0, -4), amount: 20 }]);
    pilot.hp = pilot.maxHp;
    finish();
    expect(reader.read(drain(w), w).gifts).toEqual([]);
  });

  it('praises wrecking an enemy titan but not blowing up your own', () => {
    const { w } = scene(), reader = new FeatReader(), own = spawnTitan(w, 'minigun', vec());
    takeTitan(w, own);
    reader.read(drain(w), w);
    const died = (target: number): SimEvent => ({ t: 'died', target, kind: 'titan', def: 'minigun', at: vec(), vel: vec(), frozen: false, action: 'eject', how: 'blast', by: own.id, source: 'crash', element: null });
    expect(reader.read([died(own.id)], w).calls).toEqual([]);
    expect(reader.read([died(999)], w).calls).toEqual([expect.objectContaining({ word: 'Titan destroyed', size: 4 })]);
  });

  it('praises nobody for those who drop dead with their boss, and does not stop the picture for them', () => {
    const { w } = scene(), reader = new FeatReader(), boss = add(w, 'boss', vec(0, 0, -30), 100);
    boss.boss = newBossRig(); boss.alive = false;
    const died: SimEvent = { t: 'died', target: 999, kind: 'titan', def: 'minigun', at: vec(), vel: vec(), frozen: false, action: null, how: 'blast', by: w.player.pilot.id, source: null, element: null };
    expect(reader.read([died], w).calls).toEqual([]);
    expect(freezeFor([died], w)).toBe(0);
  });
});

it('stops the picture for a beat when a part comes off a living boss, and not for every arrow', () => {
  const { w } = scene(), tear = (stage: 'key' | 'torn'): SimEvent => ({ t: 'tear', boss: 9, part: 'icebreaker.harpoon', slot: 'arm', stage, typed: 4, key: 'W', at: vec() });
  expect(freezeFor([tear('torn')], w)).toBeGreaterThan(0.1);
  expect(freezeFor([tear('key')], w)).toBe(0);
});

describe('where the dead fly', () => {
  it('throws whoever is stomped up past the pilot\'s eyes, out in front, and never through the aim point', () => {
    const { w } = scene(), t = drive(w), out = { from: new THREE.Vector3(), vel: new THREE.Vector3(), spin: 0 };
    crowd(w, 12);
    stomp(w, t); settle(w);
    const dead = drain(w).filter((e): e is Died => e.t === 'died');
    expect(dead).toHaveLength(12);
    for (const ev of dead) {
      expect(launch(ev, w, out)).toBe(true);
      const up = out.vel.y / 18, top = out.from.clone().addScaledVector(out.vel, up);
      top.y -= 9 * up * up;
      expect(top.y).toBeGreaterThan(t.pos.y + t.eye * 0.9);
      expect(-(top.z - t.pos.z)).toBeGreaterThan(5);
      // Seen from the seat, more than a hand to the side of the crosshair.
      expect(Math.abs(top.x - t.pos.x) / -(top.z - t.pos.z)).toBeGreaterThan(0.1);
    }
    expect(new Set(dead.map((ev) => { launch(ev, w, out); return Math.sign(out.vel.x); })).size).toBe(2);
  });
});

describe('how it sounds', () => {
  it('climbs with every kill in a streak, stamps louder for bigger words, and crunches under a stomp', () => {
    const played: ({ id: string } & PlayOptions)[] = [], ctx = { currentTime: 0 };
    const engine = { ctx, play: (id: string, o: PlayOptions = {}) => { played.push({ id, ...o }); return true; }, duck: () => {}, codeKey: () => { played.push({ id: 'key' }); } };
    const cues = new AudioCues(engine as unknown as AudioEngine, { isPlayer: (id) => id === 1, defOf: () => 'grunt', posOf: () => undefined });
    const kill = (at: number, more = {}) => { ctx.currentTime = at; played.length = 0; cues.event({ t: 'died', target: 9, by: 1, kind: 'trooper', at: vec(), ...more }); return played.find((p) => p.id === 'kill').pitch; };
    const pitches = [kill(0), kill(0.5), kill(1)];
    expect(pitches).toEqual([...pitches].sort((a, b) => a - b));
    expect(new Set(pitches).size).toBe(3);
    expect(kill(9)).toBe(pitches[0]);
    expect(played.some((p) => p.id === 'crunch')).toBe(false);
    kill(20, { action: 'stomp', source: 'stomp' });
    expect(played.some((p) => p.id === 'crunch')).toBe(true);
    played.length = 0;
    for (const typed of [1, 2]) cues.event({ t: 'tear', stage: 'key', key: 'A', typed });
    // The metal gives a little more at every arrow of a loose part.
    const strain = played.filter((p) => p.id === 'groan').map((p) => p.pitch);
    expect(strain[1]).toBeGreaterThan(strain[0]);
    played.length = 0;
    cues.event({ t: 'tear', stage: 'torn', key: 'A', typed: 4 });
    expect(played.map((p) => p.id)).toEqual(expect.arrayContaining(['key', 'part_rip', 'big_explosion']));
    played.length = 0;
    cues.cheer(1, 1); cues.cheer(4, 10);
    expect(played.map((p) => p.id)).toEqual(['callout', 'callout']);
    expect(played[1].gain).toBeGreaterThan(played[0].gain);
  });
});
