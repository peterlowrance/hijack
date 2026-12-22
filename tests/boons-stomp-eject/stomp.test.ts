import { describe, expect, it } from 'vitest';
import { settle, strike } from '../../src/game/core/damage';
import { applyStatus } from '../../src/game/core/status';
import { tell } from '../../src/game/core/triggers';
import { dist, vec } from '../../src/game/core/vec';
import { drain } from '../../src/game/core/world';
import { add, driving, lost, pass, stomp } from './kit';

describe('Lightning Ring (stomp.shock)', () => {
  const at = (level: number) => {
    const s = driving('stomp.shock', level);
    const mobs = [3, 9, 14, 20].map((x) => add(s.w, 'trooper', vec(x, 0, 0)));
    stomp(s);
    return { ...s, mobs };
  };
  it('travels outwards, hitting and shocking each enemy once', () => {
    const { w, mobs } = at(1);
    pass(w, 0.11);
    expect(mobs.map(lost)).toEqual([35, 0, 0, 0]);
    pass(w, 0.5);
    expect(mobs.map(lost)).toEqual([35, 35, 0, 0]);
    expect(mobs.map((m) => m.status.has('shocked'))).toEqual([true, true, false, false]);
  });
  it('reaches further and hits harder at level 3', () => {
    const { w, mobs } = at(3);
    pass(w, 0.5);
    expect(mobs.map(lost)).toEqual([65, 65, 65, 0]);
  });
});

describe('Fault Line (stomp.fire)', () => {
  const at = (level: number) => {
    const s = driving('stomp.fire', level);
    // Ahead is -z. One stands behind, one far down the line.
    const ahead = add(s.w, 'trooper', vec(0, 0, -8)), far = add(s.w, 'trooper', vec(0, 0, -20)), behind = add(s.w, 'trooper', vec(0, 0, 8));
    stomp(s);
    pass(s.w, 1);
    return { ahead, far, behind };
  };
  it('burns a line where you look, and nowhere else', () => {
    const { ahead, far, behind } = at(1);
    expect(ahead.status.get('burning').stacks).toBe(2);
    expect(lost(ahead)).toBeGreaterThanOrEqual(40);
    expect([lost(far), lost(behind)]).toEqual([0, 0]);
  });
  it('marches further at level 3', () => {
    const { far, behind } = at(3);
    expect(far.status.has('burning')).toBe(true);
    expect(lost(behind)).toBe(0);
  });
  it('follows the aim', () => {
    const s = driving('stomp.fire');
    s.titan.intent.yaw = Math.PI;
    const behind = add(s.w, 'trooper', vec(0, 0, 8));
    stomp(s);
    pass(s.w, 1);
    expect(behind.status.has('burning')).toBe(true);
  });
});

describe('Cold Snap (stomp.frost)', () => {
  const at = (level: number) => {
    const s = driving('stomp.frost', level);
    const ice = add(s.w, 'trooper', vec(4, 0, 0)), near = add(s.w, 'trooper', vec(8, 0, 0)), far = add(s.w, 'trooper', vec(10.5, 0, 0));
    applyStatus(s.w, s.me, ice, 'frozen');
    return { ...s, ice, near, far };
  };
  it('shatters the frozen and sprays ice on those beside it', () => {
    const s = at(1);
    stomp(s);
    expect(s.ice.status.has('frozen')).toBe(false);
    expect([lost(s.ice), lost(s.near), lost(s.far)]).toEqual([120, 60, 0]);
  });
  it('sprays wider and harder at level 3', () => {
    const s = at(3);
    stomp(s);
    expect([lost(s.ice), lost(s.near), lost(s.far)]).toEqual([200 /* all it had */, 110, 110]);
  });
  it('does nothing to the unfrozen', () => {
    const s = driving('stomp.frost');
    const mob = add(s.w, 'trooper', vec(4, 0, 0));
    stomp(s);
    expect(lost(mob)).toBe(0);
  });
  it('a frozen enemy the stomp kills still sprays, and shatters only once', () => {
    const s = at(1);
    // As the titan module will: the stomp's own blow first, then the fact.
    strike(s.w, s.me, s.ice, 500, { action: 'stomp' });
    tell(s.w, s.me, 'stomp', { at: vec(), radius: 5, struck: [s.ice] });
    drain(s.w);
    settle(s.w);
    expect(s.ice.alive).toBe(false);
    expect(drain(s.w).filter((e) => e.t === 'shatter')).toHaveLength(0);
    expect(lost(s.near)).toBe(60);
  });
});

describe('Gather Round (stomp.magnet)', () => {
  const at = (level: number) => {
    const s = driving('stomp.magnet', level);
    const mob = add(s.w, 'trooper', vec(9, 0, 0)), far = add(s.w, 'trooper', vec(0, 0, 14));
    stomp(s);
    return { ...s, mob, far };
  };
  it('drags soldiers in, then slams them', () => {
    const { w, titan, mob, far } = at(1);
    expect(lost(mob)).toBe(0);
    pass(w, 0.6);
    expect(dist(mob.pos, titan.pos)).toBeLessThan(2);
    expect(lost(mob)).toBe(0);
    pass(w, 0.2);
    expect(lost(mob)).toBe(60);
    expect(dist(far.pos, titan.pos)).toBe(14);
    expect(mob.status.has('pulled')).toBe(true);
  });
  it('pulls from further at level 3', () => {
    const { w, far } = at(3);
    pass(w, 1);
    expect(lost(far)).toBe(110);
  });
});

describe('Quick Step (stomp.overdrive)', () => {
  const after = (level: number) => {
    const s = driving('stomp.overdrive', level);
    s.titan.titan.dashReadyAt = s.w.tick + 600;
    stomp(s);
    return s;
  };
  it('refills the dash and speeds the titan up', () => {
    const { w, titan } = after(1);
    expect(titan.titan.dashReadyAt).toBeLessThanOrEqual(w.tick);
    expect(titan.status.get('hasted').stacks).toBe(1);
    pass(w, 4.1);
    expect(titan.status.has('hasted')).toBe(false);
  });
  it('gives three boosts that last longer at level 3', () => {
    const { w, titan } = after(3);
    expect(titan.status.get('hasted').stacks).toBe(3);
    pass(w, 5);
    expect(titan.status.has('hasted')).toBe(true);
  });
});
