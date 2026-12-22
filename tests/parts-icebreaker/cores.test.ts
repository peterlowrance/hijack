import { describe, expect, it } from 'vitest';
import { destroy } from '../../src/game/core/damage';
import { leaveTitan } from '../../src/game/core/holder';
import { vec } from '../../src/game/core/vec';
import { drain } from '../../src/game/core/world';
import { add, driving, facing, lost, pass, ult } from './kit';

describe('Second Heart', () => {
  it('adds a strike with each level', () => {
    for (const level of [1, 2, 3]) {
      const { w, titan } = driving('encore', level);
      ult(w, titan); pass(w, 4);
      expect(drain(w).filter((e) => e.t === 'ult')).toHaveLength(level + 1);
    }
  });
});

describe('Permafrost Core', () => {
  it('freezes soldiers until they die and a titan for the seconds on the card, after you have left', () => {
    const { w, me, titan } = driving('permafrost');
    const near = add(w, 'trooper', vec(4), 1000), far = add(w, 'trooper', vec(0, 0, 22), 1000), out = add(w, 'trooper', vec(0, 0, 30), 1000);
    const foe = add(w, 'titan', vec(15), 900);
    ult(w, titan, () => { leaveTitan(w, titan); destroy(w, titan, me); });
    pass(w, 0.25);
    expect([near, far].map((a) => a.status.has('frozen')), 'it rolls outwards').toEqual([true, false]);
    pass(w, 0.8);
    expect([near, far, foe, out].map((a) => a.status.has('frozen'))).toEqual([true, true, true, false]);
    pass(w, 2);
    expect(foe.status.has('frozen')).toBe(true);
    pass(w, 1.5);
    expect(foe.status.has('frozen')).toBe(false);
    pass(w, 30);
    expect(near.status.has('frozen')).toBe(true);
  });
  it('goes under a pilot in the air, and only briefly holds one on the ground', () => {
    const up = facing('permafrost', 15), down = facing('permafrost', 15);
    up.pilot.pos.y = 1.5;
    for (const s of [up, down]) { ult(s.w, s.boss); pass(s.w, 1); }
    expect(up.pilot.status.has('frozen')).toBe(false);
    expect(down.pilot.status.has('frozen')).toBe(true);
    pass(down.w, 0.7);
    expect(down.pilot.status.has('frozen')).toBe(false);
  });
});

describe('Ghost Ship', () => {
  it('sails where you look after ejecting, ramming everyone in its way once', () => {
    const { w, me, pilot, titan } = driving('ghost-ship');
    const west = add(w, 'trooper', vec(-40), 1000), foe = add(w, 'titan', vec(-60), 900), north = add(w, 'trooper', vec(0, 0, -20), 1000);
    ult(w, titan, () => { leaveTitan(w, titan); destroy(w, titan, me); });
    pass(w, 0.2);
    pilot.intent.yaw = Math.PI / 2;
    pass(w, 1);
    expect(lost(foe)).toBe(0);
    pass(w, 3);
    expect(lost(west)).toBe(90);
    expect(lost(foe)).toBe(270);
    expect(lost(north)).toBe(0);
  });
  it('ploughs through cover, and can be sidestepped', () => {
    const s = facing('ghost-ship', 30);
    const [wall] = s.w.solids.add([{ c: vec(0, 2, -15), h: vec(4, 2, 0.5), tag: 'cover', hp: 50 }]);
    s.pilot.pos.x = 7;
    s.boss.intent.yaw = Math.PI;
    ult(s.w, s.boss); pass(s.w, 4);
    expect(s.w.solids.solids[wall].alive).toBe(false);
    expect(lost(s.pilot)).toBe(0);
    const hit = facing('ghost-ship', 30);
    ult(hit.w, hit.boss); pass(hit.w, 4);
    expect(lost(hit.pilot)).toBe(90);
  });
});
