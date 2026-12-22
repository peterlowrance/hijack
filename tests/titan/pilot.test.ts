import { describe, expect, it } from 'vitest';
import { takeTitan } from '../../src/game/core/holder';
import { layoutArena } from '../../src/game/arena/layout';
import { teleport } from '../../src/game/collision/capsule';
import { createWorld } from '../../src/game/core/world';
import { hashWorld } from '../../src/game/core/hash';
import { Content } from '../../src/game/core/registry';
import { stepWorld } from '../../src/game/core/step';
import { Verbs } from '../../src/game/core/verbs';
import { strike } from '../../src/game/core/damage';
import type { InputFrame } from '../../src/game/input';
import { NO_INPUT } from '../../src/game/input';
import { vec } from '../../src/game/core/vec';
import { spawnTitan } from '../../src/game/titan';
import { box, dock, flat, flatGap, ground, run, stolen } from './scene';

type Moves = (i: number) => Partial<InputFrame>;
const still: Moves = () => ({}), strafe: Moves = (i) => ({ moveX: Math.floor(i / 70) % 2 ? 1 : -1 });
/** Seconds until one titan kills a pilot who never shoots back, hides or heals. */
function survives(moves: Moves, seed: number, limit = 90): number {
  const w = dock(seed);
  spawnTitan(w, 'minigun', vec(-10, 0, -8));
  let t = 0;
  while (t < limit && w.player.pilot.hp > 0 && w.player.mode.k !== 'dead') { stepWorld(w, { ...NO_INPUT, ...moves(Math.round(t * 60)) }); w.events.length = 0; t += 1 / 60; }
  return t;
}
const mean = (n: number[]): number => n.reduce((a, b) => a + b) / n.length;
const seeds = [1, 2, 3, 4, 5, 6];

describe('fair on foot', () => {
  it('standing still is deadly, moving buys at least twice the time', () => {
    const lazy = mean(seeds.map((s) => survives(still, s))), quick = mean(seeds.map((s) => survives(strafe, s)));
    expect(lazy).toBeLessThan(15);
    expect(lazy).toBeGreaterThan(5);
    expect(quick).toBeGreaterThan(lazy * 2);
  });
  it('never fires, stomps or uses its power without warning first', () => {
    for (const def of Content.titans.all) {
      const w = dock(3);
      w.player.pilot.maxHp = w.player.pilot.hp = 1e6;
      const t = spawnTitan(w, def.id, vec(-10, 0, -8));
      let warned = -1, last = -9999, attacks = 0;
      for (let i = 0; i < 60 * 40; i++) {
        stepWorld(w, { ...NO_INPUT, ...strafe(i) });
        for (const e of w.events) {
          if (e.t === 'warn' && e.who === t.id) { warned = w.tick; expect(e.seconds, def.id).toBeGreaterThanOrEqual(0.45); }
          const hostile = (e.t === 'fired' && e.by === t.id) || (e.t === 'stomp' && e.who === t.id);
          if (!hostile) continue;
          // The first shot of a burst comes after a warning that was given since the last one.
          if (w.tick - last > 75 && e.t === 'fired') { attacks++; expect(warned, def.id).toBeGreaterThan(last); expect(w.tick - warned, def.id).toBeGreaterThan(25); }
          last = w.tick;
        }
        w.events.length = 0;
      }
      expect(attacks, def.id).toBeGreaterThan(3);
    }
  });
  it('stops to vent, still and harmless, often enough to be grappled', () => {
    const w = dock(2);
    w.player.pilot.maxHp = w.player.pilot.hp = 1e6;
    const t = spawnTitan(w, 'minigun', vec(-10, 0, -8));
    let vents = 0, longest = 0, now = 0, harm = 0;
    for (let i = 0; i < 60 * 60; i++) {
      stepWorld(w, { ...NO_INPUT, ...strafe(i) });
      if (t.titan.mind.phase !== 'vent') { now = 0; } else {
        if (!now) vents++;
        longest = Math.max(longest, ++now);
        if (w.events.some((e) => (e.t === 'fired' && e.by === t.id) || (e.t === 'move' && e.who === t.id && e.what === 'dash'))) harm++;
      }
      w.events.length = 0;
    }
    expect(vents).toBeGreaterThanOrEqual(4);
    expect(longest).toBeGreaterThan(110);
    expect(harm).toBe(0);
  });
  it('stomps a pilot at its feet, who can still run clear', () => {
    const test = (moves: Moves): { stomps: number; hurt: number } => {
      const w = flat(vec(3, 0, 0)), t = spawnTitan(w, 'minigun', vec());
      let raised = 0, hurt = 0, stomps = 0;
      for (let i = 0; i < 60 * 8 && !stomps; i++) {
        const before = w.player.pilot.hp;
        if (!raised) { w.player.pilot.pos.x = t.pos.x + 3; w.player.pilot.pos.z = t.pos.z; }
        stepWorld(w, { ...NO_INPUT, ...(raised ? moves(i) : {}) });
        if (w.events.some((e) => e.t === 'warn' && e.radius > 0)) raised = i;
        if (w.events.some((e) => e.t === 'stomp' && e.who === t.id)) { stomps++; hurt = before - w.player.pilot.hp; }
        w.events.length = 0;
      }
      return { stomps, hurt };
    };
    expect(test(still)).toMatchObject({ stomps: 1 });
    expect(test(still).hurt).toBeGreaterThan(20);
    expect(test(() => ({ moveX: 1 }))).toEqual({ stomps: 1, hurt: 0 });
  });
  it('a bulwark drops its shield while it vents, and has it back when you take it', () => {
    const w = dock(2), t = spawnTitan(w, 'bulwark', vec(-10, 0, -8)), up = (): boolean => t.volumes.some((v) => v.part === 'shield');
    w.player.pilot.maxHp = w.player.pilot.hp = 1e6;
    const seen = new Set<string>();
    run(w, 40, (i) => { seen.add(`${t.titan.mind.phase} ${up()}`); return strafe(i); });
    expect(seen).toContain('burst true');
    expect(seen).toContain('vent false');
    Object.assign(t.titan.mind, { phase: 'vent', until: w.tick + 60 });
    run(w, 0.1);
    takeTitan(w, t);
    run(w, 0.1);
    expect(up()).toBe(true);
  });
  it('only two attack at once', () => {
    const w = dock(4);
    w.player.pilot.maxHp = w.player.pilot.hp = 1e6;
    const all = [vec(-10, 0, -8), vec(38, 0, -10), vec(-40, 0, 20), vec(30, 0, 25)].map((at) => spawnTitan(w, 'minigun', at));
    let most = 0;
    run(w, 30, () => { most = Math.max(most, all.filter((t) => t.intent.fire).length); });
    expect(most).toBe(2);
  });
});

describe('wits', () => {
  it('finds the way round a wall to reach you', () => {
    const w = flat(vec(0, 0, 30), [ground(60, 60), box(0, 0, 80, 14, 6)]), t = spawnTitan(w, 'minigun', vec(0, 0, -20));
    w.player.pilot.maxHp = w.player.pilot.hp = 1e6;
    run(w, 25);
    expect(t.pos.z).toBeGreaterThan(-6);
    expect(run(w, 10).some((e) => e.t === 'fired' && e.by === t.id)).toBe(true);
  });
  // Beside a quay under a walkway, against the side of a ramp, and wedged between a container and a wall.
  it.each([
    ['shipyard.harbour', 'minigun', vec(-21.4, 0, 40.8), vec(-33.9, 0, 36.7)],
    ['graveyard.canyon', 'bomber', vec(44.6, 0, 14.6), vec(-56.5, 9, 30.5)],
    ['graveyard.dunes', 'minigun', vec(-12.3, 0, -8.2), vec(5.5, 4.6, 14.5)],
    ['shipyard.slipway', 'tesla', vec(-41.4, 0, 17), vec(-38.5, 0, -37.5)],
  ])('%s: a %s gets out of a tight corner', (id, def, from, you) => {
    const w = createWorld({ seed: 1, arena: layoutArena(Content.arenas.get(id)), hp: 1e9, pilotAt: you }), t = spawnTitan(w, def, from);
    let far = 0;
    run(w, 25, () => { teleport(w.player.pilot, you); w.player.pilot.vel = vec(); far = Math.max(far, Math.hypot(t.pos.x - from.x, t.pos.z - from.z)); });
    expect(far).toBeGreaterThan(12);
  });
  it('comes down off a roof it has leapt on to', () => {
    const w = flat(vec(0, 0, 14), [ground(60, 60), box(0, 0, 50, 10, 10)]), t = spawnTitan(w, 'bomber', vec(0, 10, 0));
    w.player.pilot.maxHp = w.player.pilot.hp = 1e6;
    run(w, 14);
    expect(t.pos.y).toBeLessThan(1);
  });
  it('dashes out of some big shots, not all of them, and never out of a vent', () => {
    let dodged = 0, vented = 0;
    for (let seed = 1; seed <= 30; seed++) {
      for (const vent of [false, true]) {
        const w = dock(seed), t = spawnTitan(w, 'minigun', vec(-10, 0, -8));
        w.player.pilot.maxHp = w.player.pilot.hp = 1e6;
        run(w, 1.4);
        if (vent) Object.assign(t.titan.mind, { phase: 'vent', since: w.tick, until: w.tick + 120 });
        const from = vec(t.pos.x, 3, t.pos.z + 28);
        new Verbs(w, w.player.holder, { cause: null, action: 'gun', element: null, source: 'test' }).shoot(from, vec(0, 0, -1), { speed: 40, radius: 0.6, land() {} });
        if (run(w, 0.9).some((e) => e.t === 'move' && e.who === t.id && e.what === 'dash')) vent ? vented++ : dodged++;
      }
    }
    expect(dodged).toBeGreaterThan(5);
    expect(dodged).toBeLessThan(26);
    expect(vented).toBe(0);
  });
  it('one with no hull left stops shooting and comes to you', () => {
    const w = dock(1), t = spawnTitan(w, 'minigun', vec(-10, 0, -8)), far = flatGap(t, w.player.pilot);
    w.player.pilot.maxHp = w.player.pilot.hp = 1e6;
    run(w, 1);
    strike(w, w.player.holder, t, 1e5, { action: 'eject' });
    expect(run(w, 4).filter((e) => e.t === 'fired' && e.by === t.id)).toEqual([]);
    expect(flatGap(t, w.player.pilot)).toBeLessThan(far - 3);
  });
  it('nobody shoots at a pilot hanging on a hatch, and the titan itself thrashes', () => {
    const w = dock(6), t = spawnTitan(w, 'minigun', vec(-10, 0, -8)), other = spawnTitan(w, 'minigun', vec(20, 0, 20));
    run(w, 3);
    const { pilot } = w.player;
    pilot.maxHp = pilot.hp = 1e6;
    w.player.mode = { k: 'latched', titan: t, rip: 0, need: 9999, sure: false };
    run(w, 0.3);
    const yaw = new Set<number>(), events = run(w, 3, () => { yaw.add(Math.round(t.yaw * 10)); });
    expect(w.player.mode.k).toBe('latched');
    expect(events.filter((e) => e.t === 'fired' && (e.by === t.id || e.by === other.id))).toEqual([]);
    expect(yaw.size).toBeGreaterThan(4);
  });
});

describe('every arena', () => {
  it('titans keep moving, keep their footing and keep attacking', () => {
    const { titans, arenas, upgrades } = Content, elites = upgrades.all.filter((u) => u.kind === 'elite');
    arenas.all.forEach((a, n) => {
      const w = createWorld({ seed: 4, arena: layoutArena(a) }), { pilot } = w.player;
      const all = w.arena.spawns.titan.slice(0, 4).map((at, i) =>
        spawnTitan(w, titans.all[(n + i * 3) % titans.all.length].id, at, i === 0 && elites.length ? { elite: elites[n % elites.length] } : {}));
      const blocked = all.map(() => 0);
      let attacks = 0;
      for (let i = 0; i < 60 * 30; i++) {
        pilot.hp = pilot.maxHp;
        if (i % 480 === 0) { w.player.mode = { k: 'foot' }; teleport(pilot, w.arena.spawns.infantry[(i / 480) % w.arena.spawns.infantry.length]); }
        stepWorld(w, { ...NO_INPUT, ...strafe(i) });
        all.forEach((t, k) => {
          blocked[k] = Math.hypot(t.intent.moveX, t.intent.moveZ) > 0.4 && Math.hypot(t.vel.x, t.vel.z) < 0.5 ? blocked[k] + 1 : 0;
          expect(blocked[k], `${t.def} is stuck in ${a.id} at ${t.pos.x.toFixed(0)}, ${t.pos.z.toFixed(0)}`).toBeLessThan(300);
          expect(t.pos.y, `${t.def} fell out of ${a.id}`).toBeGreaterThan(-5);
        });
        attacks += w.events.filter((e) => e.t === 'warn' && all.some((t) => t.id === e.who)).length;
        w.events.length = 0;
      }
      expect(attacks, a.id).toBeGreaterThan(3);
    });
  }, 60000);
});

describe('changing hands', () => {
  it('a stolen titan obeys the keys, hits at full strength, and its old pilot is gone', () => {
    const w = flat(), t = stolen(w), foe = spawnTitan(w, 'minigun', vec(0, 0, -20));
    w.player.mode = { k: 'titan', titan: t, code: null };
    const hits = run(w, 1, () => ({ held: 1, pitch: -0.05 })).filter((e) => e.t === 'hit' && e.target === foe.id);
    expect(hits.length).toBeGreaterThan(5);
    expect(hits[0].t === 'hit' && hits[0].amount).toBeGreaterThanOrEqual(18);
    const at = t.pos.x;
    run(w, 1, () => ({ moveX: 1 }));
    expect(t.pos.x).toBeGreaterThan(at + 3);
  });
  it('the same seed plays out the same way', () => {
    const play = (seed: number): number => {
      const w = dock(seed);
      for (const at of [vec(-10, 0, -8), vec(38, 0, -10)]) spawnTitan(w, 'minigun', at);
      run(w, 15, strafe);
      return hashWorld(w);
    };
    expect(play(9)).toBe(play(9));
    expect(play(9)).not.toBe(play(10));
  });
});

it('five titans think and walk well inside a frame', () => {
  const w = dock(8);
  w.player.pilot.maxHp = w.player.pilot.hp = 1e6;
  for (const at of [vec(-10, 0, -8), vec(38, 0, -10), vec(-40, 0, 20), vec(30, 0, 25), vec(0, 0, 25)]) spawnTitan(w, 'minigun', at);
  run(w, 5, strafe);
  const spent: number[] = [];
  const begun = performance.now(), ticks = 3000;
  for (let i = 0; i < ticks; i++) { const t = performance.now(); stepWorld(w, { ...NO_INPUT, ...strafe(i) }); w.events.length = 0; spent.push(performance.now() - t); }
  const each = (performance.now() - begun) / ticks;
  spent.sort((a, b) => b - a);
  console.log(`whole tick with five titans: ${each.toFixed(3)} ms on average, ${spent.slice(0, 5).map((n) => n.toFixed(1)).join(', ')} ms at worst`);
  expect(each).toBeLessThan(1);
});
