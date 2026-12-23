// He makes you look up. What matters: you see him go, you can always reach him, and he never flies anywhere silly.
import { describe, expect, it } from 'vitest';
import { layoutArena } from '../../src/game/arena/layout';
import { strike } from '../../src/game/core/damage';
import { Content } from '../../src/game/core/registry';
import { applyStatus } from '../../src/game/core/status';
import type { Actor } from '../../src/game/core/types';
import { add, copy, vec } from '../../src/game/core/vec';
import { createWorld, drain, type World } from '../../src/game/core/world';
import { insideSolid } from '../../src/game/enemies/horde';
import { PILOT } from '../../src/game/player/tuning';
import { play } from '../player/pad';
import { board, box, circling, deploy, run, tick, until, yard } from './scene';

const lost = (a: Actor): number => a.maxHp - a.hp;
const flat = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
const aloft = (w: World, a: Actor): number => until(w, 20, () => a.troop.state === 'hang');
const hook = (w: World, a: Actor): void => { w.player.mode = { k: 'hooked', to: a, since: w.tick, blocked: 0 }; };

describe('jetpack trooper', () => {
  it('kneels first, goes up slowly, hangs there, comes down and gets his breath back', () => {
    const { w } = yard([], { hp: 1e5 }), a = deploy(w, 'jetpack', vec(0, 0, -18)), since: Record<string, number> = {};
    let fastest = 0, highest = 0;
    until(w, 25, () => a.troop.state === 'rest' && w.tick - a.troop.since > 90, (at) => {
      since[a.troop.state] ??= at.tick;
      if (a.troop.jet.lit) { fastest = Math.max(fastest, Math.hypot(a.vel.x, a.vel.y, a.vel.z)); highest = Math.max(highest, a.pos.y); }
    });
    expect(Object.keys(since).filter((s) => ['kneel', 'rise', 'hang', 'down', 'rest'].includes(s))).toEqual(['kneel', 'rise', 'hang', 'down', 'rest']);
    expect(since.rise - since.kneel).toBeGreaterThanOrEqual(45);
    expect(since.hang - since.rise).toBeGreaterThan(40);
    expect(since.down - since.hang).toBeGreaterThan(100);
    expect(since.down - since.hang).toBeLessThan(300);
    expect(fastest).toBeLessThan(8.5);
    expect(highest).toBeGreaterThan(4);
    // Nothing comes from him while he stands there panting.
    drain(w);
    run(w, 0.25);
    expect(drain(w).filter((e) => e.t === 'fired' || e.t === 'warn')).toEqual([]);
    expect(a.grounded).toBe(true);
  });

  it('goes up on to a roof when there is one, and never lands on somebody', () => {
    const { w } = yard([box(16, -20, 16, 7, 20)], { hp: 1e5 }), all = [-4, 0, 4].map((x) => deploy(w, 'jetpack', vec(x, 0, -18)));
    let roofs = 0, landings = 0;
    for (let i = 0; i < 60 * 40; i++) {
      tick(w);
      for (const a of all) if (a.troop.state === 'rest' && a.troop.since === w.tick) {
        landings++;
        if (a.pos.y > 6) roofs++;
        for (const o of all) if (o !== a && Math.abs(o.pos.y - a.pos.y) < 1) expect(flat(o.pos, a.pos)).toBeGreaterThan(0.8);
      }
    }
    expect(landings).toBeGreaterThan(8);
    expect(roofs).toBeGreaterThan(2);
  });

  it('stays on the ground under a low roof, and shoots from there', () => {
    const { w, pilot } = yard([box(0, 0, 100, 1, 100, { y: 3.2 })], { hp: 1e5 }), a = deploy(w, 'jetpack', vec(0, 0, -18));
    run(w, 15, () => expect(a.troop.jet.lit).toBe(false));
    expect(lost(pilot)).toBeGreaterThan(0);
  });

  it('misses whoever keeps moving', () => {
    const hurt = (drive?: (w: World) => void): number => {
      const { w, pilot } = yard([], { hp: 1e5 });
      for (const x of [-6, 0, 6]) deploy(w, 'jetpack', vec(x, 0, -18));
      run(w, 40, drive);
      return lost(pilot);
    };
    const still = hurt();
    expect(still).toBeGreaterThan(20);
    expect(hurt(circling(6, 10))).toBeLessThan(still * 0.5);
  });

  it('is stopped by your grapple: he hangs still, holds his fire, and comes down once you let go', () => {
    const { w } = yard([], { hp: 1e5 }), a = deploy(w, 'jetpack', vec(0, 0, -18));
    aloft(w, a);
    hook(w, a);
    run(w, 0.4);
    expect(a.troop.state).toBe('caught');
    const at = copy(a.pos);
    drain(w);
    run(w, 0.6);
    expect(Math.hypot(a.pos.x - at.x, a.pos.y - at.y, a.pos.z - at.z)).toBeLessThan(0.3);
    expect(drain(w).filter((e) => e.t === 'fired' || e.t === 'warn')).toEqual([]);
    w.player.mode = { k: 'foot' };
    // Long enough for a fist or a shotgun.
    run(w, 0.6);
    expect(a.troop.state).toBe('caught');
    expect(until(w, 5, () => a.troop.state === 'rest')).toBeLessThan(4);
  });

  it('has you beside him for over half a second at the end of a pull, long enough to do something about him', () => {
    const p = play(), a = deploy(p.w, 'jetpack', vec(3, 0, -20)), aim = () => p.look(add(a.pos, vec(0, 1), 1));
    p.me.hp = p.me.maxHp = 1e5;
    p.until(() => a.troop.state === 'hang', 20, aim);
    p.tap('alt').tick(1, aim);
    p.until(() => p.p.mode.k === 'foot', 2, aim);
    let beside = 0;
    p.tick(60, () => { aim(); if (Math.hypot(a.pos.x - p.me.pos.x, a.pos.y - p.me.pos.y, a.pos.z - p.me.pos.z) < PILOT.punchReach + 0.6) beside++; });
    expect(beside).toBeGreaterThan(32);
  });

  it('comes down at once when he is hurt, and sinks slowly when he is worn down', () => {
    const { w } = yard([], { hp: 1e5 }), a = deploy(w, 'jetpack', vec(0, 0, -18));
    aloft(w, a);
    strike(w, w.player.holder, a, 8, { action: 'gun' });
    run(w, 0.6);
    expect(a.troop.state).toBe('down');
    until(w, 20, () => a.troop.state === 'hang');
    strike(w, w.player.holder, a, 25, { action: 'gun' });
    run(w, 0.2);
    expect(a.troop.state).toBe('dazed');
    const high = a.pos.y;
    run(w, 0.5);
    expect(a.pos.y).toBeGreaterThan(high - 2.2);
    expect(a.pos.y).toBeLessThan(high);
  });

  it('falls out of the sky when he is frozen or blown away', () => {
    for (const how of ['ice', 'blast']) {
      const { w } = yard([], { hp: 1e5 }), a = deploy(w, 'jetpack', vec(0, 0, -18));
      aloft(w, a);
      if (how === 'ice') applyStatus(w, w.player.holder, a, 'frozen');
      else a.vel = vec(14, 2, 0);
      run(w, 0.2);
      expect(a.troop.jet.lit, how).toBe(false);
      until(w, 3, () => a.grounded || !a.alive);
      expect(a.pos.y, how).toBeLessThan(0.1);
    }
  });

  it('gets away from the feet of a titan instead of standing there', () => {
    const { w } = yard([], { hp: 1e5 }), a = deploy(w, 'jetpack', vec(0, 0, -6));
    board(w, vec(), 1e5);
    run(w, 4);
    expect(flat(a.pos, w.player.holder.body.pos)).toBeGreaterThan(8);
  });

  it('flies in every arena, always in reach of somebody standing there, and never off the edge or into a wall', () => {
    for (const def of Content.arenas.all) {
      const arena = layoutArena(def), w = createWorld({ seed: 5, arena, hp: 1e6 }), { pilot } = w.player, { titan, infantry } = arena.spawns;
      const all = [0, 3, 6, 9].map((i) => deploy(w, 'jetpack', add(infantry[i % infantry.length], vec(0, 1), 0.1)));
      let flights = 0;
      for (let i = 0; i < 60 * 24; i++) {
        if (i % 720 === 0) { pilot.pos = copy(titan[i / 720]); pilot.grounded = true; }
        tick(w);
        for (const a of all) {
          expect(a.alive && a.pos.y > -30, `${def.id}: fell while in "${a.troop.state}"`).toBe(true);
          const { jet, state, since } = a.troop;
          if (since === w.tick && state === 'rise') flights++;
          if (since === w.tick && state === 'hang') {
            const near = Math.hypot(a.pos.x - pilot.pos.x, a.pos.y - pilot.pos.y, a.pos.z - pilot.pos.z);
            // You moved after he left: he cannot have known.
            if (i % 720 > 300) expect(near, `${def.id}: out of reach`).toBeLessThan(PILOT.hookRange);
          }
          if (since === w.tick && state === 'rest') expect(flat(a.pos, jet.land), `${def.id}: missed his landing`).toBeLessThan(0.9);
          if (!jet.lit || i % 5) continue;
          const { x, y, z } = a.pos, round = w.solids.query(vec(x - 1, y, z - 1), vec(x + 1, y + 2, z + 1));
          expect(insideSolid(round, x, y + 1, z, 0), `${def.id}: inside a wall`).toBe(false);
        }
      }
      expect(flights, `${def.id}: hardly flew`).toBeGreaterThan(3);
    }
  });
});
