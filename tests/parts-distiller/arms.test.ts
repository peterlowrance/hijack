import { describe, expect, it } from 'vitest';
import { stat } from '../../src/game/core/stats';
import { vec } from '../../src/game/core/vec';
import { drain } from '../../src/game/core/world';
import { add, Btn, driving, facing, fireArm, look, lost, play } from './kit';

describe('Acid Mortar', () => {
  it('comes down on the crosshair and leaves a pool that melts armour', () => {
    const { w, titan } = driving('acid-mortar'), prey = add(w, 'titan', vec(0, 0, -30), 5000), bystander = add(w, 'trooper', vec(14, 0, -30), 500);
    look(titan, vec(0, 3, -30));
    fireArm(w, titan);
    play(w, 2, { pitch: titan.intent.pitch });
    expect(prey.status.get('melted')?.stacks).toBe(3);
    expect(stat(prey.holder, 'taken')).toBeCloseTo(1.25 ** 3);
    expect(lost(prey)).toBeGreaterThan(105);
    expect(lost(bystander)).toBe(0);
  });
  it('hits the ground where you look, and marks it first', () => {
    const { w, titan } = driving('acid-mortar');
    look(titan, vec(6, 0, -24));
    fireArm(w, titan);
    expect(w.marks).toHaveLength(1);
    const marked = { ...w.marks[0].at };
    expect(Math.hypot(marked.x - 6, marked.z + 24)).toBeLessThan(1.5);
    play(w, 1.6);
    const pool = w.zones.at(-1).at;
    expect(Math.hypot(pool.x - marked.x, pool.z - marked.z)).toBeLessThan(1.5);
    expect(pool.y).toBeCloseTo(0, 1);
  });
  it('gives you time to walk out from under the boss, and hurts if you do not', () => {
    const stay = facing('acid-mortar', 30);
    fireArm(stay.w, stay.boss); play(stay.w, 2.5);
    expect(lost(stay.pilot)).toBeGreaterThan(40);
    expect(stay.pilot.alive).toBe(true);
    const run = facing('acid-mortar', 30);
    fireArm(run.w, run.boss); play(run.w, 2.5, { moveX: 1 });
    expect(lost(run.pilot)).toBe(0);
  });
  it('levels add shells, and a fast trigger cannot flood the zone list', () => {
    const { w, titan } = driving('acid-mortar', 3);
    look(titan, vec(0, 0, -25));
    fireArm(w, titan);
    expect(w.shots).toHaveLength(3);
    for (let i = 0; i < 12; i++) { fireArm(w, titan); play(w, 0.4, { pitch: titan.intent.pitch }); }
    expect(w.zones.filter((z) => z.until - w.tick > 0 && z.every === 30).length).toBeLessThanOrEqual(9);
    play(w, 8);
    look(titan, vec(0, 0, -25));
    fireArm(w, titan); play(w, 1.5, { pitch: titan.intent.pitch });
    expect(w.zones.filter((z) => z.every === 30)).toHaveLength(3);
  });
});

describe('Strangler Roots', () => {
  it('drags a line of soldiers to your feet, where a stomp gets them all', () => {
    const { w, titan } = driving('strangler');
    const line = [-9, -15, -21, -27].map((z) => add(w, 'trooper', vec(0, 0, z), 95)), beside = add(w, 'trooper', vec(9, 0, -15), 95);
    fireArm(w, titan);
    play(w, 1.4);
    for (const t of line) expect(Math.hypot(t.pos.x - titan.pos.x, t.pos.z - titan.pos.z), `${t.pos.z}`).toBeLessThan(7);
    expect(lost(beside)).toBe(0);
    play(w, 0.5, { press: Btn.jump });
    expect(line.filter((t) => t.alive)).toHaveLength(0);
  });
  it('is stopped by a wall and follows the ground up a kerb', () => {
    const { w, titan } = driving('strangler'), up = add(w, 'trooper', vec(0, 1, -10), 1000), behind = add(w, 'trooper', vec(0, 0, -22), 1000);
    w.solids.add([{ c: vec(0, 0.5, -10), h: vec(5, 0.5, 3), tag: 'ground' }, { c: vec(0, 5, -17), h: vec(20, 5, 1), tag: 'wall' }]);
    fireArm(w, titan); play(w, 1);
    expect(lost(up)).toBeGreaterThan(0);
    expect(lost(behind)).toBe(0);
  });
  it('reels the pilot in for the boss, unless they jump it', () => {
    const caught = facing('strangler', 20);
    fireArm(caught.w, caught.boss); play(caught.w, 1.3);
    expect(caught.pilot.pos.z).toBeLessThan(-9);
    expect(lost(caught.pilot)).toBeGreaterThan(0);
    const side = facing('strangler', 20);
    fireArm(side.w, side.boss); play(side.w, 1.3, { press: Btn.dash, moveX: 1 });
    expect(lost(side.pilot)).toBe(0);
    const up = facing('strangler', 20);
    up.pilot.pos.y = 4; fireArm(up.w, up.boss); play(up.w, 0.45);
    expect(lost(up.pilot)).toBe(0);
  });
  it('levels add rows and keep one down the middle', () => {
    const { w, titan } = driving('strangler', 2), prey = [-3.5, 0, 3.5].map((x) => add(w, 'trooper', vec(x, 0, -16), 1000));
    fireArm(w, titan); play(w, 1);
    for (const t of prey) expect(lost(t)).toBeGreaterThan(0);
  });
});

describe('Boiler Launcher', () => {
  it('blows up on the first enemy and burns the crowd, then the small ones go off around it', () => {
    const { w, titan } = driving('boiler-launcher'), near = [0, 3, -3].map((x) => add(w, 'trooper', vec(x, 0, -22), 1000)), ring = add(w, 'trooper', vec(9.5, 0, -22), 1000);
    look(titan, vec(0, 1, -22));
    fireArm(w, titan);
    play(w, 1.1, { pitch: titan.intent.pitch });
    for (const t of near) expect(t.status.has('burning')).toBe(true);
    play(w, 1.6);
    expect(drain(w).filter((e) => e.t === 'burst')).toHaveLength(5);
    expect(w.shots).toHaveLength(0);
    expect(lost(ring)).toBeGreaterThan(0);
  });
  it('goes off by itself if it never meets anyone', () => {
    const { w, titan } = driving('boiler-launcher');
    fireArm(w, titan);
    play(w, 5);
    expect(drain(w).filter((e) => e.t === 'burst').length).toBeGreaterThanOrEqual(5);
  });
  it('hurts a pilot badly but does not kill from full health', () => {
    const { w, boss, pilot } = facing('boiler-launcher', 24);
    fireArm(w, boss); play(w, 3);
    expect(lost(pilot)).toBeGreaterThan(35);
    expect(pilot.alive).toBe(true);
  });
});

describe('Pressure Valve', () => {
  it('throws soldiers away from you and hurts titans more', () => {
    const { w, titan } = driving('pressure-valve'), mob = add(w, 'trooper', vec(0, 0, -9), 1000), prey = add(w, 'titan', vec(5, 0, -13), 2000), behind = add(w, 'trooper', vec(0, 0, 9), 1000);
    play(w, 0.05, { press: Btn.melee });
    play(w, 1);
    expect(mob.pos.z).toBeLessThan(-12);
    expect(lost(prey)).toBeGreaterThan(lost(mob));
    expect(lost(behind)).toBe(0);
  });
  it('sends a rocket back, and stops doing so when the steam is gone', () => {
    const { w, titan } = driving('pressure-valve'), foe = add(w, 'titan', vec(0, 0, -30), 5000);
    const rocket = (): void => {
      w.shots.push({ id: w.nextId++, look: 'x', element: null, pos: vec(0, 4, -20), prev: vec(0, 4, -20), vel: vec(0, 0, 40), until: w.tick + 200, owner: foe.holder, radius: 0.2, gravity: 0, homing: 0, pierce: 0, bounces: 0, weight: 0, struck: new Set(), land(t) { if (t) t.hp -= 100; } });
    };
    foe.hp = foe.maxHp; rocket(); fireArm(w, titan);
    play(w, 0.75);
    const mine = drain(w).filter((e) => e.t === 'blocked' && e.deflected);
    expect(mine).toHaveLength(1);
    expect(lost(titan)).toBe(0);
    play(w, 1); rocket(); play(w, 0.6);
    expect(lost(titan)).toBeGreaterThanOrEqual(100);
  });
  it('ends when you leave the titan', () => {
    const { w, titan } = driving('pressure-valve'), mob = add(w, 'trooper', vec(0, 0, -9), 1000);
    fireArm(w, titan); titan.alive = false; play(w, 1);
    expect(lost(mob)).toBe(0);
  });
  it('is close range only for the boss', () => {
    const near = facing('pressure-valve', 11), far = facing('pressure-valve', 26);
    for (const s of [near, far]) { fireArm(s.w, s.boss); play(s.w, 1); }
    expect(lost(near.pilot)).toBeGreaterThan(0);
    expect(near.pilot.alive).toBe(true);
    expect(near.pilot.pos.z).toBeGreaterThan(3);
    expect(lost(far.pilot)).toBe(0);
  });
});
