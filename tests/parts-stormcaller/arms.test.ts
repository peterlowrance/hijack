import { describe, expect, it } from 'vitest';
import { vec } from '../../src/game/core/vec';
import { drain } from '../../src/game/core/world';
import { add, driving, facing, fireArm, look, lost, pass } from './kit';

const wall = (x: number, y: number, z: number, hx: number, hy: number, hz: number) => [{ c: vec(x, y, z), h: vec(hx, hy, hz), tag: 'wall' as const }];

describe('Chain Lightning Cannon', () => {
  const crowd = (level: number) => {
    const { w, titan } = driving('chain-cannon', level);
    const mobs = Array.from({ length: 12 }, (_, i) => add(w, 'trooper', vec(i * 6, 0, -20), 1000));
    look(titan, vec(0, 1, -20)); fireArm(w, titan); pass(w, 1);
    return mobs.filter((m) => lost(m) > 0 && m.status.has('shocked')).length;
  };
  it('jumps through a crowd, further with every level', () => {
    expect([crowd(1), crowd(2), crowd(4)]).toEqual([5, 7, 11]);
  });
  it('hits a titan three times as hard as a person, and never kills a healthy pilot', () => {
    const mine = driving('chain-cannon'), foe = add(mine.w, 'titan', vec(0, 0, -25), 900);
    fireArm(mine.w, mine.titan); pass(mine.w, 1);
    expect(lost(foe)).toBe(120);
    const { w, boss, pilot } = facing('chain-cannon', 25);
    fireArm(w, boss); pass(w, 1);
    expect(lost(pilot)).toBe(40);
  });
  it('a miss crackles, then zaps a pilot who stays near it but not one who ran or hid', () => {
    const miss = (move: (p: { x: number; z: number }) => void, solids = false) => {
      const { w, boss, pilot } = facing('chain-cannon', 25);
      if (solids) w.solids.add(wall(0, 3, -1.2, 6, 3, 0.3));
      look(boss, vec(solids ? 0 : 3, solids ? 1 : 0, solids ? -1.4 : 0));
      fireArm(w, boss); pass(w, 0.45);
      move(pilot.pos); pass(w, 0.6);
      return lost(pilot);
    };
    expect(miss(() => {})).toBe(30);
    expect(miss((p) => { p.x = -8; })).toBe(0);
    expect(miss(() => {}, true)).toBe(0);
  });
});

describe('Marching Thunder', () => {
  it('marks the ground, then strikes along the whole line, longer with every level', () => {
    const line = (level: number) => {
      const { w, titan } = driving('skyfall', level);
      const mobs = Array.from({ length: 24 }, (_, i) => add(w, 'trooper', vec(0, 0, -6 - i * 4), 1000));
      fireArm(w, titan);
      pass(w, 0.3);
      expect(mobs.map(lost).every((n) => n === 0)).toBe(true);
      expect(w.marks.length).toBeGreaterThan(1);
      pass(w, 3);
      return mobs.filter((m) => lost(m) > 0).length;
    };
    const one = line(1);
    expect(one).toBeGreaterThanOrEqual(9);
    expect(line(3)).toBeGreaterThan(one);
  });
  it('misses a pilot who steps aside or stands under a roof', () => {
    const under = (x: number, roof: boolean) => {
      const { w, boss, pilot } = facing('skyfall', 18);
      if (roof) w.solids.add(wall(0, 8, 0, 12, 0.3, 6));
      fireArm(w, boss); pass(w, 0.4);
      pilot.pos.x = x; pass(w, 2);
      return lost(pilot);
    };
    expect(under(0, false)).toBeGreaterThan(0);
    expect(under(0, false)).toBeLessThan(100);
    expect(under(5, false)).toBe(0);
    expect(under(0, true)).toBe(0);
  });
  it('strikes drones above a mark', () => {
    const { w, titan } = driving('skyfall'), drone = add(w, 'drone', vec(0, 9, -11.1), 1000);
    fireArm(w, titan); pass(w, 2);
    expect(lost(drone)).toBeGreaterThan(0);
  });
  it('strikes the ground below a ledge, and nothing at all over a drop', () => {
    const { w, titan } = driving('skyfall');
    titan.pos.z = -95;                                          // the floor ends at z = -100
    fireArm(w, titan); pass(w, 2);
    expect(drain(w).filter((e) => e.t === 'burst').length).toBe(0);
  });
});

describe('Magnet Bomb', () => {
  it('gathers soldiers into one pile, then blows it up', () => {
    const { w, titan } = driving('magnet-bomb');
    const mobs = [-9, -5, 5, 9].map((x) => add(w, 'trooper', vec(x, 0, -20), 50)), far = add(w, 'trooper', vec(30, 0, -20), 50);
    look(titan, vec(0, 0, -20)); fireArm(w, titan);
    // Soldiers have feet: once the magnet lets go they stop.
    const brake = () => { for (const m of mobs) if (!m.tow) m.vel.x = m.vel.z = 0; };
    pass(w, 1.7, mobs, brake);
    expect(mobs.every((m) => m.alive && Math.hypot(m.pos.x, m.pos.z + 20) < 3)).toBe(true);
    pass(w, 1.2, mobs, brake);
    expect(mobs.some((m) => m.alive)).toBe(false);
    expect(lost(far)).toBe(0);
  });
  it('drags a pilot in but leaves time to dash out', () => {
    const go = (escapes: boolean) => {
      const { w, boss, pilot } = facing('magnet-bomb', 25);
      pilot.pos.x = 8; pilot.pos.z = 0;
      look(boss, vec(0, 0, 0)); fireArm(w, boss);
      let free = 0;
      pass(w, 3, [pilot], () => {
        if (w.shots.length || pilot.tow || !pilot.status.has('pulled')) { if (!pilot.tow) pilot.vel.x = 0; return; }
        free++;
        // Reacts after a fifth of a second, then just runs.
        pilot.vel.x = escapes && free > 12 ? 20 : 0;
      });
      return lost(pilot);
    };
    expect(go(false)).toBe(60);
    expect(go(true)).toBe(0);
  });
});

describe('Gale Cannon', () => {
  it('throws soldiers away and up, and reaches further with levels', () => {
    const { w, titan } = driving('gale'), near = add(w, 'trooper', vec(2, 0, -15), 1000), far = add(w, 'trooper', vec(0, 0, -30), 1000);
    fireArm(w, titan); pass(w, 0.1);
    expect(near.vel.z).toBeLessThan(-15);
    expect(near.vel.y).toBeGreaterThan(8);
    expect(lost(far)).toBe(0);
    const more = driving('gale', 3), hit = add(more.w, 'trooper', vec(0, 0, -30), 1000);
    fireArm(more.w, more.titan); pass(more.w, 0.1);
    expect(lost(hit)).toBeGreaterThan(0);
  });
  it('sends a rocket back where it is aimed', () => {
    const { w, titan } = driving('gale'), foe = add(w, 'titan', vec(0, 0, -40), 900);
    look(titan, vec(0, 4, -40));
    fireArm(w, titan);
    w.shots.push({ id: w.nextId++, look: 'rocket', element: null, pos: vec(0, 4, -12), prev: vec(0, 4, -12), vel: vec(0, 0, 40), until: w.tick + 300, owner: foe.holder, radius: 0.3, gravity: 0, homing: 0, pierce: 0, bounces: 0, weight: 0, struck: new Set(), land() { throw new Error('the rocket got through'); } });
    pass(w, 2);
    expect(titan.hp).toBe(900);
    expect(lost(foe)).toBe(240);
  });
  it('throws a titan into the air when fired at the ground, and leaves it standing otherwise', () => {
    const up = (pitch: number) => {
      const { w, titan } = driving('gale');
      titan.intent.pitch = pitch; fireArm(w, titan); pass(w, 0.35, [titan]);
      return titan.pos.y;
    };
    expect(up(-1.2)).toBeGreaterThan(3);
    expect(up(0)).toBeCloseTo(0, 2);
  });
});
