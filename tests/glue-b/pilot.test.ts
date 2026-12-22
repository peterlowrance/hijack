import { describe, expect, it } from 'vitest';
import { SolidGrid } from '../../src/game/collision/solids';
import { strike } from '../../src/game/core/damage';
import { newWeapon, stepWeapon } from '../../src/game/core/firing';
import { Content } from '../../src/game/core/registry';
import { applyStatus } from '../../src/game/core/status';
import { fireWeapon } from '../../src/game/core/use';
import { vec } from '../../src/game/core/vec';
import { drain } from '../../src/game/core/world';
import { add, lost, scene, settle } from '../game/scene';
import { flow, say } from './scene';

const nail = () => Content.weapons.get('nailgun');

describe.each([{ level: 1, bombs: 3, damage: 50 }, { level: 3, bombs: 7, damage: 80 }])('Piñata, level $level', ({ level, bombs, damage }) => {
  it(`throws ${bombs} firebombs round the wreck`, () => {
    const { w, me } = scene(['pinata', level]);
    const onRing = add(w, 'trooper', vec(8), 500);
    say(w, me, 'crash', { at: vec(), radius: 8, struck: [] });
    expect(lost(onRing)).toBe(0);
    flow(w, 1);
    expect(drain(w).filter((e) => e.t === 'burst')).toHaveLength(bombs);
    expect(lost(onRing)).toBeGreaterThanOrEqual(damage);
    expect(onRing.status.has('burning')).toBe(true);
  });
});

describe.each([{ level: 1, damage: 45 }, { level: 3, damage: 85 }])('Thrown Magazine, level $level', ({ level, damage }) => {
  /** Two enemies in a row ahead with a wall behind them, and one behind the shooter. */
  const fire = (lastInMag: boolean) => {
    const { w, pilot } = scene(['thrown-magazine', level]);
    w.solids = new SolidGrid([-9, 16].map((x) => ({ c: vec(x, 5), h: vec(1, 8, 30), tag: 'wall' })));
    const mobs = [6, 10, -5].map((x) => add(w, 'trooper', vec(x), 500));
    fireWeapon(w, pilot, 'x', { trigger: 'auto', rate: 1, damage: 1, proc: 1, fire: () => {} }, { aim: vec(1, 0.02), lastInMag });
    settle(w);
    flow(w, 2);
    return mobs.map(lost);
  };
  it(`cuts through everyone in its way for ${damage}, comes back off the wall, and hits nobody twice`, () => {
    expect(fire(true)).toEqual([damage, damage, damage]);
  });
  it('waits for the last shot', () => {
    expect(fire(false)).toEqual([0, 0, 0]);
  });
});

describe.each([{ level: 1, share: 0.5 }, { level: 3, share: 0.2 }])('Rush Job, level $level', ({ level, share }) => {
  const reloadTicks = (hasted: boolean) => {
    const { w, me, pilot } = scene(['rush-job', level]);
    if (hasted) applyStatus(w, me, pilot, 'hasted');
    const gun = newWeapon('nailgun', 1);
    stepWeapon(w, pilot, gun, nail(), true);
    settle(w);
    flow(w, 1);                                       // the time it takes to notice and press R
    stepWeapon(w, pilot, gun, nail(), false, { reload: true });
    return gun.reloadUntil - w.tick;
  };
  it('shortens the reload only while you are hasted', () => {
    expect(reloadTicks(false)).toBe(Math.round(nail().reload * 60));
    expect(reloadTicks(true)).toBe(Math.round(nail().reload * share * 60));
  });
});

describe.each([{ level: 1, heal: 6 }, { level: 3, heal: 14 }])('Popsicle, level $level', ({ level, heal }) => {
  const kill = (frozen: boolean) => {
    const { w, me, pilot } = scene(['popsicle', level]);
    pilot.hp = 50;
    const mob = add(w, 'trooper', vec(20), 10);
    if (frozen) applyStatus(w, me, mob, 'frozen');
    strike(w, me, mob, 50);
    settle(w);
    return pilot.hp;
  };
  it(`heals ${heal} for killing a frozen enemy, nothing otherwise`, () => {
    expect(kill(true)).toBe(50 + heal);
    expect(kill(false)).toBe(50);
  });
});

describe.each([{ level: 1, uses: 1, heal: 25 }, { level: 3, uses: 3, heal: 45 }])('Panic Button, level $level', ({ level, uses, heal }) => {
  it(`blasts and heals ${uses} time(s) when you drop below half health`, () => {
    const { w, pilot } = scene(['panic-button', level]);
    const foe = add(w, 'trooper', vec(5), 5000);
    const hurtTo = (from: number, amount: number) => {
      pilot.hp = from;
      strike(w, foe.holder, pilot, amount);
      settle(w);
      return pilot.hp;
    };
    expect(hurtTo(100, 40)).toBe(60);
    expect(lost(foe)).toBe(0);
    for (let i = 0; i < uses; i++) expect(hurtTo(60, 20)).toBe(40 + heal);
    expect(foe.vel.x).toBeGreaterThan(0);
    expect(lost(foe)).toBeGreaterThan(0);
    expect(hurtTo(60, 20)).toBe(40);
  });
});
