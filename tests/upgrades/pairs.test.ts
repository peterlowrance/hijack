// Upgrades that only make sense next to another one, tried with the real cards that open them.
import { describe, expect, it } from 'vitest';
import { strike } from '../../src/game/core/damage';
import { takeTitan } from '../../src/game/core/holder';
import { Content } from '../../src/game/core/registry';
import { applyStatus } from '../../src/game/core/status';
import { meterOf, tell } from '../../src/game/core/triggers';
import { vec } from '../../src/game/core/vec';
import { fits } from '../../src/game/run/offers';
import type { RunState } from '../../src/game/run/state';
import { add, run, scene, settle } from '../game/scene';

const having = (...ids: string[]): RunState => ({ upgrades: ids.map((id) => ({ id, level: 1 })) }) as RunState;

describe('Campfire', () => {
  it.each(['gun', 'stomp', 'eject', 'steal', 'titan'] as const)('heals from flames lit with %s', (action) => {
    const { w, me, pilot } = scene('campfire');
    pilot.hp = 50;
    applyStatus(w, me, add(w, 'trooper', vec(4)), 'burning', {}, { cause: null, action, source: `${action}.fire` });
    run(w, 0.6);
    expect(pilot.hp).toBe(51);
  });
  it('heals from an enemy Pilot Light set on fire', () => {
    const { w, me, pilot } = scene('gun.fire', 'campfire');
    pilot.hp = 50;
    strike(w, me, add(w, 'trooper', vec(4)), 1, { action: 'gun' });
    settle(w);
    run(w, 0.6);
    expect(pilot.hp).toBe(51);
  });
  it('is for people on foot, not for titans', () => {
    const { w, me, pilot } = scene('campfire');
    takeTitan(w, add(w, 'titan', vec(), 900));
    pilot.hp = 50;
    applyStatus(w, me, add(w, 'trooper', vec(4)), 'burning');
    run(w, 0.6);
    expect(pilot.hp).toBe(50);
  });
});

describe('Avalanche', () => {
  it('is offered to every build that can freeze, because every one of them works with it', () => {
    const card = Content.upgrades.get('avalanche');
    for (const d of Content.upgrades.all) if (d.gives?.includes('frozen') && d !== card) expect(fits(having(d.id), card), d.id).toBe(true);
  });
  it('spreads from an enemy Deep Freeze froze and a bullet killed', () => {
    const { w, me } = scene('titan.frost', 'avalanche');
    const [ice, near] = [add(w, 'trooper', vec(10)), add(w, 'trooper', vec(12))];
    for (const damage of [1, 999]) { strike(w, me, ice, damage, { action: 'titan' }); settle(w); }
    expect(near.status.has('frozen')).toBe(true);
  });
});

describe('Chisel', () => {
  it('melts only as many layers as its card says, however long you keep hitting', () => {
    for (const level of [1, 2, 3]) {
      const { w, me } = scene(['chisel', level]), mob = add(w, 'trooper', vec(5), 1e5);
      for (let i = 0; i < 60; i++) { strike(w, me, mob, 1, { action: 'gun' }); settle(w); }
      expect(mob.status.get('melted').stacks).toBe(level);
    }
  });
});

describe('Scrap Plating', () => {
  it('shows how many plates are on, and nothing once they are gone', () => {
    const { w, me } = scene('scrap-plating'), [up] = me.owned;
    takeTitan(w, add(w, 'titan', vec(), 900));
    settle(w);
    tell(w, me, 'stomp', { at: vec(), radius: 8, struck: [add(w, 'trooper', vec(4)), add(w, 'trooper', vec(5))] });
    settle(w);
    expect(meterOf(w, me, up)).toBeCloseTo(2 / 5);
    run(w, 9);
    expect(meterOf(w, me, up)).toBe(0);
  });
});
