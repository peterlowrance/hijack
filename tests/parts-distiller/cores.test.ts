import { describe, expect, it } from 'vitest';
import { strike } from '../../src/game/core/damage';
import { give } from '../../src/game/core/triggers';
import { stat } from '../../src/game/core/stats';
import { vec } from '../../src/game/core/vec';
import { drain } from '../../src/game/core/world';
import { Content } from '../../src/game/core/registry';
import type { UltDef } from '../../src/game/core/types';
import { add, driving, facing, lost, partOf, play, ult } from './kit';

const bursts = (w: Parameters<typeof drain>[0]) => drain(w).flatMap((e) => (e.t === 'burst' ? [e] : []));

describe('Boiling Core', () => {
  it('gives everyone a geyser before anyone gets a second, and throws soldiers up', () => {
    const { w, titan } = driving('boiling-core'), mobs = [-24, -12, 0, 12, 24].map((x) => add(w, 'trooper', vec(x, 0, -14), 1000)), far = add(w, 'trooper', vec(0, 0, -60), 1000);
    ult(w, titan);
    let top = 0;
    play(w, 4, { each: () => { top = Math.max(top, ...mobs.map((m) => m.pos.y)); } });
    for (const m of mobs) expect(lost(m)).toBeGreaterThanOrEqual(50);
    expect(top).toBeGreaterThan(3);
    expect(lost(far)).toBe(0);
    expect(bursts(w)).toHaveLength(6);
  });
  it('chases the pilot for the boss: keep running and none of them land', () => {
    const run = facing('boiling-core', 15), stay = facing('boiling-core', 15);
    ult(run.w, run.boss); play(run.w, 4, { moveX: 1 });
    expect(lost(run.pilot)).toBe(0);
    ult(stay.w, stay.boss); play(stay.w, 1.3);
    expect(lost(stay.pilot)).toBe(50);
  });
  it('goes twice with an ult that strikes twice', () => {
    const { w, me, titan } = driving('boiling-core');
    give(me, Content.parts.get('icebreaker.encore'));
    add(w, 'boss', vec(0, 0, -20), 90000);
    ult(w, titan); play(w, 6);
    expect(bursts(w)).toHaveLength(12);
  });
});

describe('Acid Flood', () => {
  it('stays after the titan is gone, eats soldiers and softens titans', () => {
    const { w, titan } = driving('floodgate'), mob = add(w, 'trooper', vec(8, 0, 0), 60), prey = add(w, 'titan', vec(0, 0, -11), 5000);
    ult(w, titan); play(w, 0.5);
    titan.alive = false;
    play(w, 5.5);
    expect(mob.alive).toBe(false);
    expect(stat(prey.holder, 'taken')).toBeCloseTo(1.25 ** 3);
    play(w, 4);
    expect(w.zones).toHaveLength(0);
  });
  it('only splashes a pilot who runs straight out of it, and eats one who stays', () => {
    const { w, boss, pilot } = facing('floodgate', 10);
    ult(w, boss); play(w, 0.45, { moveZ: -1 });
    expect(lost(pilot)).toBe(0);
    play(w, 2, { moveZ: -1 });
    expect(lost(pilot)).toBeLessThan(15);
    const stuck = facing('floodgate', 10);
    ult(stuck.w, stuck.boss); play(stuck.w, 3);
    expect(lost(stuck.pilot)).toBeGreaterThan(50);
  });
});

describe('Pressure Cooker', () => {
  const WIDE: UltDef = { radius: 10, strike(u) { u.do.burst(u.at, u.radius, 1); } };
  const go = (hurt: number) => {
    const { w, me, titan } = driving('pressure-cooker'), foe = add(w, 'titan', vec(0, 0, -9), 9000);
    if (hurt) { strike(w, foe.holder, titan, hurt); play(w, 0.02); }
    drain(w);
    ult(w, titan, WIDE); play(w, 1);
    const [own, ball] = bursts(w);
    return { w, me, foe, own, ball };
  };
  it('turns damage you took into a wider ult and a bigger fireball', () => {
    const fresh = go(0), beaten = go(500);
    expect(fresh.own.radius).toBe(10);
    expect(beaten.own.radius).toBeCloseTo(15);
    expect(fresh.ball.radius).toBeCloseTo(10);
    expect(beaten.ball.radius).toBeCloseTo(20);
    expect(lost(beaten.foe)).toBeGreaterThan(210);
    expect(beaten.foe.status.has('burning')).toBe(true);
  });
  it('spends the pressure, and carries it from one titan to the next', () => {
    const { me } = go(500);
    expect(me.owned[0].state.pressure).toBe(0);
    const { w, me: you, titan } = driving('pressure-cooker'), foe = add(w, 'titan', vec(30), 900);
    strike(w, foe.holder, titan, 225); play(w, 0.02);
    you.body = w.player.pilot;
    play(w, 0.02);
    expect(you.owned[0].state.pressure).toBeCloseTo(0.5);
  });
  it('whistles before the fireball: a pilot who runs from the boss gets out', () => {
    const { w, boss, pilot } = facing('pressure-cooker', 8);
    ult(w, boss); play(w, 1.2, { moveZ: -1 });
    expect(lost(pilot)).toBe(0);
    const stay = facing('pressure-cooker', 8);
    strike(stay.w, stay.me, stay.boss, 4000); play(stay.w, 0.02);
    ult(stay.w, stay.boss); play(stay.w, 1);
    expect(lost(stay.pilot)).toBeGreaterThan(60);
    expect(stay.pilot.alive).toBe(true);
  });
});

it('all three cores at once stay inside the limits', () => {
  const { w, me, titan } = driving('boiling-core', 5);
  for (const id of ['floodgate', 'pressure-cooker']) give(me, partOf(id), 5);
  give(me, Content.parts.get('icebreaker.encore'), 3);
  for (let i = 0; i < 40; i++) add(w, 'trooper', vec((i % 8) * 4 - 14, 0, -6 - Math.floor(i / 8) * 4), 5000);
  ult(w, titan);
  let zones = 0;
  play(w, 8, { each: () => { zones = Math.max(zones, w.zones.length); } });
  expect(zones).toBeLessThan(40);
  expect(w.muted).toBe(0);
});
