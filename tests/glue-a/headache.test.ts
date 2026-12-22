import { expect, it } from 'vitest';
import { strike } from '../../src/game/core/damage';
import { vec } from '../../src/game/core/vec';
import { add, scene, settle } from '../game/scene';

it('Headache stuns a titan with less damage, and for longer', () => {
  const hit = (...build: Parameters<typeof scene>) => {
    const { w, me } = scene(...build), t = add(w, 'titan', vec(0, 0, -9), 1000);
    strike(w, me, t, 260, { action: 'gun' }); settle(w);
    return (t.kneelUntil - w.tick) / 60;
  };
  expect(hit()).toBeLessThanOrEqual(0);
  expect(hit(['headache', 1])).toBeCloseTo(7.5);
});
