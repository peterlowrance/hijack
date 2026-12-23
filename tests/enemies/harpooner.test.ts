import { describe, expect, it } from 'vitest';
import { strike } from '../../src/game/core/damage';
import { leaveTitan } from '../../src/game/core/holder';
import { stat } from '../../src/game/core/stats';
import type { Actor } from '../../src/game/core/types';
import { vec } from '../../src/game/core/vec';
import { drain, type World } from '../../src/game/core/world';
import { drag, harpoonedBy } from '../../src/game/enemies/cable';
import { board, box, circling, deploy, run, tick, until, yard } from './scene';

const pace = (w: World): number => stat(w.player.holder, 'move.speed'), dashes = (w: World): number => stat(w.player.holder, 'dash.charges');
/** A titan standing in the yard, and a harpooner with his cable in it. */
function caught(solids: Parameters<typeof yard>[0] = [], at = vec(0, 0, -24)): { w: World; t: Actor; a: Actor } {
  const { w } = yard(solids, { hp: 1e5 }), t = board(w, vec(), 5000), a = deploy(w, 'harpooner', at);
  expect(until(w, 12, () => harpoonedBy(w, t.id) === a)).toBeLessThan(12);
  run(w, 0.1);
  return { w, t, a };
}

describe('harpooner', () => {
  it('warns for more than a second, then a titan on his cable is slow and cannot dash', () => {
    const { w } = yard([], { hp: 1e5 }), t = board(w, vec(), 5000);
    deploy(w, 'harpooner', vec(0, 0, -24));
    let warned = 0;
    until(w, 12, () => { for (const e of drain(w)) if (e.t === 'warn') warned = w.tick; return harpoonedBy(w, t.id) !== null; });
    expect(w.tick - warned).toBeGreaterThan(75);
    run(w, 0.1);
    expect(pace(w)).toBeCloseTo(0.55);
    expect(dashes(w)).toBe(0);
  });
  it('lets go by himself after a few seconds, and needs a while before the next', () => {
    const { w, t } = caught(), held = until(w, 8, () => !harpoonedBy(w, t.id));
    expect(held).toBeGreaterThan(3);
    expect(held).toBeLessThan(5);
    run(w, 0.1);
    expect([pace(w), dashes(w)]).toEqual([1, 1]);
    expect(until(w, 12, () => !!harpoonedBy(w, t.id))).toBeGreaterThan(4);
  });
  it('lets go when he is hurt, and for good when he is dead', () => {
    const { w, t, a } = caught();
    strike(w, w.player.holder, a, 10, { action: 'titan' });
    run(w, 0.15);
    expect(harpoonedBy(w, t.id)).toBeNull();
    expect(pace(w)).toBe(1);
    strike(w, w.player.holder, a, 999, { action: 'titan' });
    run(w, 12);
    expect(harpoonedBy(w, t.id)).toBeNull();
  });
  it('loses you when you get far away', () => {
    const { w, t } = caught();
    t.pos.z = 30;
    run(w, 0.15);
    expect(pace(w)).toBe(1);
  });
  it('loses you behind something solid, but not for a blink', () => {
    const { w, t } = caught([box(20, -10, 14, 14, 2)]);
    t.pos.x = 28;
    run(w, 0.2);
    t.pos.x = 0;
    run(w, 0.2);
    expect(harpoonedBy(w, t.id)).not.toBeNull();
    // Now it stays between them.
    t.pos.x = 28; t.pos.z = 4;
    run(w, 0.8);
    expect(harpoonedBy(w, t.id)).toBeNull();
  });
  it('two of them take turns, and two cables would hold no harder than one', () => {
    const { w } = yard([], { hp: 1e5 }), t = board(w, vec(), 5000), men = [deploy(w, 'harpooner', vec(-9, 0, -22)), deploy(w, 'harpooner', vec(9, 0, -22))];
    let both = 0, held = 0, slowest = 1;
    for (let i = 0; i < 60 * 60; i++) {
      tick(w);
      const on = men.filter((a) => a.troop.state === 'haul').length;
      if (on) held++;
      if (on > 1) both++;
      slowest = Math.min(slowest, pace(w));
    }
    expect(held).toBeGreaterThan(10 * 60);
    expect(both).toBeLessThan(held / 3);
    drag(w, t); drag(w, t);
    expect(Math.min(slowest, pace(w))).toBeCloseTo(0.55);
  });
  it('stays with the titan when you leave it', () => {
    const { w, t } = caught();
    leaveTitan(w, t);
    run(w, 0.15);
    expect([pace(w), dashes(w)]).toEqual([1, 1]);
  });
  it('misses a titan that changes direction while he is about to fire', () => {
    const { w } = yard([], { hp: 1e5 }), t = board(w, vec(), 5000), a = deploy(w, 'harpooner', vec(0, 0, -28));
    let hits = 0, shots = 0, was = '';
    for (let i = 0; i < 60 * 60; i++) {
      // Stands still, and steps aside at a walk as the harpoon leaves.
      const away = a.troop.state === 'fire' ? 1 : -1;
      tick(w, () => { const x = Math.max(0, Math.min(12, t.pos.x + (away * 9) / 60)); t.vel = vec((x - t.pos.x) * 60, 0, 0); t.pos.x = x; });
      if (a.troop.state !== was) { if (a.troop.state === 'fire') shots++; if (a.troop.state === 'haul') hits++; was = a.troop.state; }
    }
    expect(shots).toBeGreaterThan(4);
    expect(hits).toBeLessThan(shots / 3);
  });
  it('is a nuisance on foot: little damage, a short tug, and nobody is ever held', () => {
    const { w, pilot } = yard([], { hp: 100 }), a = deploy(w, 'harpooner', vec(0, 0, -15));
    let tugged = 0;
    for (let i = 0; i < 30 * 60; i++) {
      tick(w, () => { tugged = Math.min(tugged, pilot.vel.z); pilot.vel = vec(); });
      expect(pilot.tow).toBeNull();
      expect(harpoonedBy(w, pilot.id)).toBeNull();
      expect(pace(w)).toBe(1);
    }
    expect(tugged).toBeLessThan(-4);
    expect(pilot.hp).toBeGreaterThan(40);
    expect(a.alive).toBe(true);
  });
  it('hits a runner who keeps changing direction less than half the time', () => {
    const { w, pilot } = yard([], { hp: 1000 });
    deploy(w, 'harpooner', vec(0, 0, -15));
    run(w, 40, (now) => circling(5, 9)(now));
    expect(1000 - pilot.hp).toBeLessThan(8 * 4);
  });
});
