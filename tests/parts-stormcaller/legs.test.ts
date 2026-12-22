import { describe, expect, it } from 'vitest';
import { destroy } from '../../src/game/core/damage';
import { leaveTitan } from '../../src/game/core/holder';
import { stat } from '../../src/game/core/stats';
import { stepWorld } from '../../src/game/core/step';
import { vec } from '../../src/game/core/vec';
import { drain } from '../../src/game/core/world';
import { Btn, NO_INPUT } from '../../src/game/input';
import { add, dash, driving, facing, lost, pass, scene } from './kit';

describe('Storm Skirt', () => {
  it('holds a falling pilot up while jump is down, for longer with levels', () => {
    const aloft = (level: number) => {
      const { w, pilot } = scene(['stormcaller.hover', level]);
      pilot.pos.y = 6;
      let ticks = 0;
      pilot.intent.jump = true;
      pass(w, 10, [pilot], () => { if (pilot.pos.y > 4.5) ticks++; });
      return ticks / 60;
    };
    expect(aloft(1)).toBeGreaterThan(3);
    expect(aloft(1)).toBeLessThan(4);
    expect(aloft(3)).toBeGreaterThan(4.4);
  });
  it('lifts a titan off the ground and lets go when jump does', () => {
    const { w, titan } = driving('hover');
    titan.intent.jump = true; pass(w, 2, [titan]);
    expect(titan.pos.y).toBeGreaterThan(4);
    titan.intent.jump = false; pass(w, 1.5, [titan]);
    expect(titan.pos.y).toBeCloseTo(0, 1);
  });
  it('works through the real controls, on foot and in a titan', () => {
    const { w, pilot } = scene('stormcaller.hover');
    for (let i = 0; i < 30; i++) stepWorld(w, NO_INPUT);
    for (let i = 0; i < 150; i++) stepWorld(w, { ...NO_INPUT, held: Btn.jump, pressed: i ? 0 : Btn.jump });
    expect(pilot.pos.y).toBeGreaterThan(1.5);
    for (let i = 0; i < 240; i++) stepWorld(w, { ...NO_INPUT, held: Btn.jump });
    expect(pilot.pos.y).toBeLessThan(0.1);
  });
  it('gives a pilot thrown out of a titan a full tank', () => {
    const { w, me, titan, pilot } = driving('hover');
    titan.intent.jump = true; pass(w, 6, [titan]);
    leaveTitan(w, titan); destroy(w, titan, me);
    pilot.pos.y = 12; pilot.vel.y = 0; pilot.intent.jump = true;
    pass(w, 2, [pilot]);
    expect(pilot.pos.y).toBeGreaterThan(10);
  });
  it('strikes soldiers below but not one who keeps running', () => {
    const { w, titan } = driving('hover'), mob = add(w, 'trooper', vec(4, 0, 0), 1000), far = add(w, 'trooper', vec(25, 0, 0), 1000);
    titan.intent.jump = true; pass(w, 2.5, [titan]);
    expect(lost(mob)).toBeGreaterThan(0);
    expect(lost(far)).toBe(0);
    const { w: b, boss, pilot } = facing('hover', 6);
    boss.intent.jump = true; pass(b, 2.5, [boss, pilot], () => { pilot.vel.x = 10; });
    expect(lost(pilot)).toBe(0);
  });
});

describe('Thunderclap', () => {
  it('claps at both ends of a dash, throwing soldiers and hitting each once', () => {
    const { w, pilot } = scene('stormcaller.thunderclap');
    const start = add(w, 'trooper', vec(3, 0, 0), 1000), end = add(w, 'trooper', vec(3, 0, -12), 1000), both = add(w, 'trooper', vec(0, 0, -6), 1000);
    dash(w, pilot, vec(), vec(0, 0, -10)); pass(w, 0.2);
    expect([start, end].map(lost)).toEqual([35, 35]);
    expect(lost(both)).toBe(35);
    expect(end.vel.x).toBeGreaterThan(5);
  });
  it('gives the dash back for a kill, and only for a kill', () => {
    for (const [hp, dashes] of [[20, 0], [1000, 1]]) {
      const { w, pilot } = scene('stormcaller.thunderclap');
      add(w, 'trooper', vec(3, 0, 0), hp);
      w.player.dashes = 1;
      dash(w, pilot, vec(), vec(0, 0, -10)); pass(w, 0.2);
      expect(w.player.dashes).toBe(dashes);
    }
  });
  it('reaches further from a titan', () => {
    const { w, titan } = driving('thunderclap'), mob = add(w, 'trooper', vec(8, 0, 0), 1000);
    dash(w, titan, vec(), vec(0, 0, -12)); pass(w, 0.2);
    expect(lost(mob)).toBe(35);
  });
});

describe('Storm Tracks', () => {
  it('strikes where you were, not where you are, and speeds you up when it hits', () => {
    const { w, me, pilot } = scene('stormcaller.storm-tracks'), chaser = add(w, 'trooper', vec(0, 0, -6), 1000);
    pass(w, 1.6, [pilot], () => { pilot.vel.z = -12; });
    expect(lost(chaser)).toBeGreaterThan(0);
    expect(stat(me, 'move.speed')).toBeGreaterThan(1.05);
    expect(w.events.filter((e) => e.t === 'burst').length).toBeGreaterThanOrEqual(1);
  });
  it('lays more lightning with levels, on the ground even when you fly', () => {
    const tracks = (level: number, y: number) => {
      const { w, pilot } = scene(['stormcaller.storm-tracks', level]);
      pass(w, 3, [], () => { pilot.pos.y = y; pilot.vel.x = 10; pilot.pos.x += 10 / 60; });
      return drain(w).filter((e) => e.t === 'burst');
    };
    expect(tracks(4, 0).length).toBeGreaterThan(tracks(1, 0).length);
    const flying = tracks(1, 15);
    expect(flying.length).toBeGreaterThan(2);
    for (const b of flying) if (b.t === 'burst') expect(b.at.y).toBeLessThan(0.2);
  });
  it('a boss that hovers leaves tracks too, and standing in them hurts', () => {
    const { w, boss, pilot } = facing('storm-tracks', 14);
    boss.pos.y = 6;
    pass(w, 3, [], () => { boss.vel.z = 8; boss.pos.z += 8 / 60; });
    expect(lost(pilot)).toBeGreaterThan(0);
    expect(lost(pilot)).toBeLessThan(100);
  });
});
