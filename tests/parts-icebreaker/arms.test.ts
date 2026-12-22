import { describe, expect, it } from 'vitest';
import { leaveTitan } from '../../src/game/core/holder';
import { len, vec } from '../../src/game/core/vec';
import { add, driving, facing, fireArm, look, lost, pass } from './kit';

describe('Harpoon Arm', () => {
  it('hooks a second titan behind the first at level 2', () => {
    const { w, titan } = driving('harpoon', 2), foes = [-20, -30].map((z) => add(w, 'titan', vec(0, 0, z), 900));
    fireArm(w, titan); pass(w, 2);
    for (const f of foes) { expect(lost(f)).toBeGreaterThan(0); expect(len(f.pos)).toBeLessThan(12); }
  });
});

describe('Broadside', () => {
  const volley = (level: number) => {
    const { w, titan } = driving('broadside', level);
    // A wide line of soldiers 20 m ahead.
    const mobs = Array.from({ length: 25 }, (_, i) => add(w, 'trooper', vec((i - 12) * 1.5, 0, -20), 1000));
    look(titan, vec(0, 1, -20)); fireArm(w, titan); pass(w, 3);
    return mobs.filter((m) => lost(m) > 0).length;
  };
  it('hits a whole row of soldiers, and more of it with every level', () => {
    expect(volley(1)).toBeGreaterThanOrEqual(4);
    expect(volley(3)).toBeGreaterThan(volley(1));
  });
  it('is far stronger point blank against something big', () => {
    const hurt = (z: number) => {
      const { w, titan } = driving('broadside'), foe = add(w, 'titan', vec(0, 0, z), 900);
      fireArm(w, titan); pass(w, 3);
      return lost(foe);
    };
    expect(hurt(-6)).toBeGreaterThan(hurt(-30) * 2);
  });
  it('leaves a gap a pilot can stand in when the boss fires it', () => {
    const straight = facing('broadside', 20);
    fireArm(straight.w, straight.boss); pass(straight.w, 3);
    expect(lost(straight.pilot)).toBe(60);
    const aside = facing('broadside', 20);
    aside.pilot.pos.x = 1.6;
    fireArm(aside.w, aside.boss); pass(aside.w, 3);
    expect(lost(aside.pilot)).toBe(0);
  });
});

describe('Anchor Swing', () => {
  it('strikes everyone around it exactly once and throws them outwards', () => {
    for (const level of [1, 4]) {
      const { w, titan } = driving('anchor', level), far = level === 1 ? 11 : 17;
      const mobs = Array.from({ length: 40 }, (_, i) => add(w, 'trooper', vec(Math.sin(i / 40 * Math.PI * 2) * far, 0, Math.cos(i / 40 * Math.PI * 2) * far), 1000));
      const safe = add(w, 'trooper', vec(0, 0, -far - 3), 1000);
      fireArm(w, titan); pass(w, 1);
      const once = level === 1 ? 80 : 155;
      expect(mobs.map(lost)).toEqual(mobs.map(() => once));
      expect(lost(safe)).toBe(0);
      for (const m of mobs) expect(m.vel.x * m.pos.x + m.vel.z * m.pos.z).toBeGreaterThan(0);
    }
  });
  it('passes under a pilot who jumps, and stops at a wall', () => {
    const jumped = facing('anchor', 9);
    jumped.pilot.pos.y = 1.9;
    fireArm(jumped.w, jumped.boss); pass(jumped.w, 1);
    expect(lost(jumped.pilot)).toBe(0);
    const stood = facing('anchor', 9);
    fireArm(stood.w, stood.boss); pass(stood.w, 1);
    expect(lost(stood.pilot)).toBe(80);
    const hidden = facing('anchor', 9);
    hidden.w.solids.add([{ c: vec(0, 3, -2), h: vec(6, 3, 0.5), tag: 'wall' }]);
    fireArm(hidden.w, hidden.boss); pass(hidden.w, 1);
    expect(lost(hidden.pilot)).toBe(0);
  });
  it('stops when the driver leaves', () => {
    const { w, titan } = driving('anchor'), behind = add(w, 'trooper', vec(0, 0, 9), 1000);
    fireArm(w, titan); pass(w, 0.1);
    leaveTitan(w, titan); pass(w, 1);
    expect(lost(behind)).toBe(0);
  });
});

describe('Blizzard Cannon', () => {
  it('freezes soldiers almost at once and a titan only if kept on it', () => {
    const { w, titan } = driving('blizzard');
    const mob = add(w, 'trooper', vec(1, 0, -12), 1000), foe = add(w, 'titan', vec(-1, 0, -14), 900), aside = add(w, 'trooper', vec(14, 0, -5), 1000);
    fireArm(w, titan); pass(w, 0.3);
    expect([mob, foe, aside].map((a) => a.status.has('frozen'))).toEqual([true, false, false]);
    pass(w, 1.2);
    expect(foe.status.has('frozen')).toBe(true);
  });
  it('follows the aim, so one blizzard can sweep a room', () => {
    const { w, titan } = driving('blizzard'), side = add(w, 'trooper', vec(-12, 0, 0), 1000);
    fireArm(w, titan); pass(w, 0.4);
    look(titan, side.pos); pass(w, 0.6);
    expect(side.status.has('frozen')).toBe(true);
  });
  it('lets a pilot who steps out in time go free', () => {
    const { w, boss, pilot } = facing('blizzard', 14);
    fireArm(w, boss); pass(w, 0.1);
    pilot.pos.x = 12; pass(w, 2);
    expect(pilot.status.has('frozen')).toBe(false);
    expect(lost(pilot)).toBeLessThan(17);
  });
});
