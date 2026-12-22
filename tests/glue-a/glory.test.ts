// The upgrades that answer a glory kill, and only that.
import { describe, expect, it } from 'vitest';
import { strike } from '../../src/game/core/damage';
import { newWeapon } from '../../src/game/core/firing';
import { stat } from '../../src/game/core/stats';
import { vec } from '../../src/game/core/vec';
import { add, lost, scene, settle } from '../game/scene';

describe.each([1, 3])('level %i', (level) => {
  const pick = <T>(first: T, third: T): T => (level === 1 ? first : third);
  /** Finishes somebody four metres away, or just shoots them. */
  const act = (id: string, glory: boolean) => {
    const s = scene([id, level]), foe = add(s.w, 'trooper', vec(4), 10), beside = add(s.w, 'trooper', vec(8), 1000), far = add(s.w, 'trooper', vec(40), 1000);
    s.pilot.hp = 20;
    s.w.player.guns = [newWeapon('shotgun', 0), newWeapon('nailgun', 3)];
    strike(s.w, s.me, foe, 999, glory ? { action: 'melee', source: 'glory' } : { action: 'gun' });
    settle(s.w);
    return { ...s, beside, far };
  };
  it('Curtain Call blows up everyone near them', () => {
    const { beside, far } = act('curtain-call', true);
    expect([lost(beside), lost(far)]).toEqual([pick(45, 105), 0]);
    expect(lost(act('curtain-call', false).beside)).toBe(0);
  });
  it('Speed Loader fills both guns and speeds them up', () => {
    const { w, me } = act('speed-loader', true);
    expect(w.player.guns.map((g) => g.ammo)).toEqual([6, 45]);
    expect(stat(me, 'gun.fireRate')).toBeCloseTo(pick(1.25, 1.55));
    expect(act('speed-loader', false).w.player.guns.map((g) => g.ammo)).toEqual([0, 3]);
  });
  it('Cold Reception freezes the soldiers around them', () => {
    const { beside, far } = act('cold-reception', true);
    expect([beside.status.has('frozen'), far.status.has('frozen')]).toEqual([true, false]);
    expect(act('cold-reception', false).beside.status.size).toBe(0);
  });
  it('Warm-up Act makes titans easier to stun for a while', () => {
    expect(stat(act('warm-up-act', true).me, 'stun.power')).toBeCloseTo(pick(1.6, 2.4));
    expect(stat(act('warm-up-act', false).me, 'stun.power')).toBe(1);
  });
  it('Grim Reacher reaches farther and heals more', () => {
    const { me, pilot } = act('grim-reacher', true);
    expect(stat(me, 'glory.reach')).toBeCloseTo(pick(1.6, 2.2));
    expect(pilot.hp).toBe(20 + pick(8, 20));
    expect(act('grim-reacher', false).pilot.hp).toBe(20);
  });
});
