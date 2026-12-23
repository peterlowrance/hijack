import { expect, it } from 'vitest';
import { layoutArena } from '../../src/game/arena/layout';
import { Content } from '../../src/game/core/registry';
import { NO_INPUT } from '../../src/game/input';
import { newSave } from '../../src/game/run/save';
import { Session } from '../../src/game/run/session';

it('a run begins in the air, wherever it begins, and you land unhurt where you would have stood', () => {
  for (const a of Content.arenas.all.filter((x) => x.waves.length || x.biome !== 'graveyard')) {
    const g = new Session(newSave()), { pilot: at } = layoutArena(a).spawns;
    g.begin({ seed: 5, dropIn: true, opening: true, from: { arena: a.id } });
    const { pilot } = g.world.player, high = pilot.pos.y;
    expect(pilot.grounded, a.id).toBe(false);
    let n = 0;
    while (!pilot.grounded && n++ < 180) g.step(NO_INPUT);
    expect(high - pilot.pos.y, a.id).toBeGreaterThan(6);
    expect(n, a.id).toBeLessThan(110);
    expect(Math.hypot(pilot.pos.x - at[0].x, pilot.pos.z - at[0].z), a.id).toBeLessThan(0.5);
    expect(pilot.pos.y, a.id).toBeCloseTo(at[0].y, 0);
    expect(pilot.hp).toBe(pilot.maxHp);
  }
});

it('nobody attacks until you have landed and done something, whatever you press on the way down', () => {
  const g = new Session(newSave());
  g.begin({ seed: 5, dropIn: true, from: { arena: 'shipyard.drydock' } });
  const { pilot } = g.world.player, safe = pilot.safeUntil, forward = { ...NO_INPUT, moveZ: 1 };
  for (let i = 0; i < 20; i++) g.step(forward);
  expect([pilot.grounded, pilot.safeUntil]).toEqual([false, safe]);
  while (!pilot.grounded) g.step(NO_INPUT);
  g.step(forward);
  expect(pilot.safeUntil).toBeLessThan(safe);
});
