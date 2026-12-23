// A fight as the player lives through it, with a stand-in who hops round the
// arena and kills at a steady rate. The real bots play it in src/game/headless.
import { canSteal } from '../../src/game/player/steal';
import { describe, expect, it } from 'vitest';
import { layoutArena } from '../../src/game/arena/layout';
import { teleport } from '../../src/game/collision/capsule';
import { destroy, hurtSolid } from '../../src/game/core/damage';
import type { SimEvent } from '../../src/game/core/events';
import { hashWorld } from '../../src/game/core/hash';
import { stat } from '../../src/game/core/stats';
import { Content } from '../../src/game/core/registry';
import { stepWorld } from '../../src/game/core/step';
import { CAPS } from '../../src/game/core/tuning';
import type { Actor, Kind } from '../../src/game/core/types';
import { dist, vec } from '../../src/game/core/vec';
import { BIOMES, type TitanId } from '../../src/game/core/vocab';
import { createWorld, drain, spawn, type World } from '../../src/game/core/world';
import { PACE, startFight } from '../../src/game/director';
import { inSight } from '../../src/game/director/places';
import { isElite } from '../../src/game/titan/spawn';
import { NO_INPUT } from '../../src/game/input';
import { newCareer, type RoomSpec } from '../../src/game/run/state';
import { open } from '../../src/game/run/unlocks';

const spec = (o: Partial<RoomSpec> = {}): RoomSpec => ({ room: 1, stage: 0, visited: ['shipyard'], elite: false, boss: null, budget: 1, hull: 1, titans: Content.titans.all.map((t) => t.id), ...o });
function enter(arena: string, o: Partial<RoomSpec> = {}, seed = 3): World {
  const w = createWorld({ seed, arena: layoutArena(Content.arenas.get(arena)) });
  w.player.pilot.safeUntil = Infinity;
  startFight(w, spec(o));
  return w;
}
const foes = (w: World, kind?: Kind): Actor[] => w.actors.filter((a) => a.alive && a.team === 'enemy' && (!kind || a.kind === kind));
const wait = (w: World, seconds: number, each: (events: SimEvent[]) => void = () => {}): void => {
  for (let i = 0; i < seconds * 60 && w.fight.stage === 'fight'; i++) { stepWorld(w, NO_INPUT); each(drain(w)); }
};
const roomFor = (biome: string): Partial<RoomSpec> => { const b = BIOMES.indexOf(biome as never); return { room: b * 4 + 1, stage: b, visited: BIOMES.slice(0, b + 1), budget: 1.15 + b * 0.25, hull: 1 + b * 0.2 }; };

/** Kills one soldier every `pace` seconds, the oldest first, and one titan every `titan`. Moves on every five seconds. */
function fight(w: World, pace: number, titan: number, each: (events: SimEvent[]) => void = () => {}): number {
  const { pilot } = w.player, places = w.arena.spawns.infantry.filter((p) => p.y < 1);
  let n = 0;
  wait(w, 240, (events) => {
    if (w.tick % 300 === 0) teleport(pilot, places[(n += 5) % places.length]);
    const men = foes(w).filter((a) => a.size === 'infantry'), titans = foes(w, 'titan');
    if (w.tick % Math.round(pace * 60) === 0 && men[0]) destroy(w, men[0], w.player.holder);
    if (w.tick % Math.round(titan * 60) === 0 && titans[0]) destroy(w, titans[0], w.player.holder);
    each(events);
  });
  return w.tick / 60;
}

const ordinary = Content.arenas.all.filter((a) => a.waves.length);

describe.each(ordinary.map((a) => a.id))('a fight in %s', (id) => {
  const biome = id.split('.')[0], room = roomFor(biome);

  it('ends with the doors open, after about 80 seconds for an ordinary player', () => {
    const w = enter(id, room), seconds = fight(w, 1.15 - BIOMES.indexOf(biome as never) * 0.17, 13);
    expect(w.fight.stage).toBe('clear');
    expect(seconds).toBeGreaterThan(50);
    expect(seconds).toBeLessThan(115);
    expect(foes(w)).toEqual([]);
  });

  it('always has another titan within reach, never goes past a cap, and lets nobody pop into view', () => {
    const w = enter(id, room, 11), { pilot } = w.player, known = new Set(w.actors.map((a) => a.id)), pods: { x: number; y: number; z: number }[] = [];
    let without = 0, longest = 0;
    const bad: string[] = [];
    fight(w, 0.9, 9, (events) => {
      for (const ev of events) if (ev.t === 'pod') pods.push(ev.at);
      const fight = w.fight, near = foes(w, 'titan').some((t) => dist(t.pos, pilot.pos) <= PACE.steal);
      if (fight.wave < fight.waves.length - 1) { without = near ? 0 : without + 1; longest = Math.max(longest, without / 60); }
      for (const a of foes(w)) {
        if (known.has(a.id)) continue;
        known.add(a.id);
        // The stand-in just jumped on top of somebody who was already on the way.
        if (w.tick % 300 < 10) continue;
        // A titan's own special may drop soldiers or drones. Only the director's arrivals are checked.
        if (pods.some((p) => Math.hypot(p.x - a.pos.x, p.z - a.pos.z) < 5)) continue;
        if (dist(a.pos, pilot.pos) < PACE.person - 6) bad.push(`${a.def} ${dist(a.pos, pilot.pos).toFixed(0)} m away`);
      }
      for (const kind of ['trooper', 'swarm', 'drone', 'titan'] as const) if (foes(w, kind).length > CAPS[kind]) bad.push(`too many ${kind}`);
      if (fight.intensity < 0 || fight.intensity > 1) bad.push('intensity');
    });
    expect(bad).toEqual([]);
    expect(longest).toBeLessThan(6);
  });
});

describe('the start', () => {
  it.each(ordinary.map((a) => a.id))('%s: a titan and some soldiers are waiting, none of them on top of you', (id) => {
    const w = enter(id);
    expect(foes(w, 'titan').length).toBeGreaterThanOrEqual(1);
    expect(foes(w).length).toBeGreaterThanOrEqual(3);
    for (const a of foes(w)) expect(dist(a.pos, w.player.pilot.pos)).toBeGreaterThan(20);
  });
  it('faces the pilot into the arena', () => {
    const w = enter('shipyard.drydock'), { yaw } = w.player.pilot;
    expect(-Math.sin(yaw)).toBeGreaterThan(0.9);
  });
});

describe('titans', () => {
  it.each(BIOMES)('%s sends at least three kinds even in a first run, with half of them still locked', (biome) => {
    const titans = open(Content.titans.all, newCareer()).map((t) => t.id as TitanId), met = new Set<string>();
    for (const { id } of ordinary.filter((a) => a.biome === biome).slice(0, 2)) fight(enter(id, { ...roomFor(biome), titans }), 0.8, 7, (events) => { for (const e of events) if (e.t === 'spawned' && Content.titans.has(e.def)) met.add(e.def); });
    expect(met.size).toBeGreaterThanOrEqual(3);
    for (const id of met) expect(titans).toContain(id);
  });
});

describe('pressure', () => {
  it('rises over the fight and lets go between waves', () => {
    const w = enter('shipyard.drydock'), crowd: number[] = [], quiet: number[] = [];
    let calm = 0;
    fight(w, 1.1, 13, () => {
      crowd.push(foes(w).reduce((n, a) => n + (a.size === 'infantry' ? Content.enemies.get(a.def).cost : 0), 0));
      if (w.tick < w.fight.calmUntil) calm++;
      quiet.push(w.fight.intensity);
    });
    // The last part is the player mopping up, so the climax is before that.
    const part = Math.floor(crowd.length / 5), peak = (n: number) => Math.max(...crowd.slice(part * n, part * (n + 1)));
    expect(Math.max(peak(2), peak(3))).toBeGreaterThan(peak(0));
    expect(calm / 60).toBeGreaterThan(3);
    expect(Math.max(...quiet)).toBeGreaterThan(0.6);
  });
  it('sends more in later rooms and harder modes', () => {
    const met = (budget: number): number => { const w = enter('refinery.tankfarm', { ...roomFor('refinery'), budget }), seen = new Set<number>(); fight(w, 0.5, 8, () => foes(w).forEach((a) => a.size === 'infantry' && seen.add(a.id))); return seen.size; };
    expect(met(2)).toBeGreaterThan(met(1) * 1.5);
  });
  it('uses only soldiers this biome has introduced', () => {
    const seen = new Set<string>(), w = enter('shipyard.stacks');
    fight(w, 0.8, 10, () => foes(w).forEach((a) => a.size === 'infantry' && seen.add(a.def)));
    for (const id of seen) expect(Content.enemies.get(id).from).toBe('anywhere');
    expect(seen.size).toBeGreaterThanOrEqual(2);
  });
  it('never sends the same titan twice in a row while others are free', () => {
    const w = enter('graveyard.dunes', { room: 13, budget: 1.5 }), order: string[] = [], seen = new Set<number>();
    fight(w, 0.7, 7, () => { for (const t of foes(w, 'titan')) if (!seen.has(t.id)) { seen.add(t.id); order.push(t.def); } });
    expect(order.length).toBeGreaterThan(4);
    expect(order.filter((t, i) => t === order[i - 1]).length).toBeLessThanOrEqual(1);
  });
});

describe('elite fights', () => {
  it('send exactly one elite, with a special and a tougher hull', () => {
    for (const seed of [1, 2, 3]) {
      const w = enter('shipyard.harbour', { elite: true }, seed), elites = new Map<number, Actor>();
      fight(w, 0.9, 12, () => { for (const t of foes(w, 'titan')) if (isElite(t)) elites.set(t.id, t); });
      expect(elites.size).toBe(1);
      const [e] = elites.values();
      expect(e.maxHp).toBeGreaterThan(Content.titans.get(e.def).hp * 1.2);
      expect(e.fitted[0].def.kind).toBe('elite');
    }
  });
  it('send none otherwise', () => {
    const w = enter('shipyard.harbour');
    fight(w, 0.9, 12, () => expect(foes(w, 'titan').some(isElite)).toBe(false));
  });
});

describe('the end', () => {
  it('is not held up by a soldier stuck out of sight', () => {
    const w = enter('shipyard.stacks'), f = w.fight;
    fight(w, 0.7, 8, () => { if (f.wave === f.waves.length - 1 && !f.purse && !f.owed) foes(w).slice(1).forEach((a) => destroy(w, a, w.player.holder)); });
    expect(f.stage).toBe('clear');
  });
  it('stops shots already in the air', () => {
    const w = enter('shipyard.drydock');
    fight(w, 0.7, 8);
    expect(w.shots.filter((s) => s.owner.team === 'enemy')).toEqual([]);
  });
});

describe('a boss fight', () => {
  it.each(BIOMES.map((b, i) => [b, ['icebreaker', 'distiller', 'stormcaller', 'colossus'][i]] as const))('%s: brings titans and reinforcements, and ends when the boss falls', (biome, id) => {
    const arena = Content.arenas.all.find((a) => a.biome === biome && !a.waves.length), w = enter(arena.id, { ...roomFor(biome), boss: { id: id as never, parts: [] } });
    const f = w.fight, boss = w.actors.find((a) => a.id === f.bossId);
    expect(boss.def).toBe(id);
    let titan = 0, men = 0;
    wait(w, 30, () => { titan ||= foes(w, 'titan').length; men ||= foes(w).filter((a) => a.size === 'infantry').length; });
    expect(titan).toBeGreaterThan(0);
    expect(men).toBeGreaterThan(0);
    destroy(w, boss, w.player.holder);
    wait(w, 2);
    expect(f.stage).toBe('clear');
    for (let i = 0; i < 600; i++) stepWorld(w, NO_INPUT);
    expect(foes(w)).toEqual([]);
  });
});

describe('the ground itself', () => {
  const alone = (arena: string): World => { const w = enter(arena); for (const a of foes(w)) a.alive = false; w.player.pilot.safeUntil = 0; return w; };
  const step = (w: World, seconds: number): void => { for (let i = 0; i < seconds * 60; i++) { stepWorld(w, NO_INPUT); foes(w).forEach((a) => { a.alive = false; }); } };

  it('acid burns and softens whoever stands in it, and leaves the rest alone', () => {
    const w = alone('refinery.basin'), { pilot } = w.player;
    step(w, 1);
    expect(pilot.hp).toBe(100);
    teleport(pilot, vec(9, 0, 9));
    step(w, 2);
    expect(pilot.hp).toBeLessThan(85);
    expect(pilot.status.has('melted')).toBe(true);
  });
  it('ice keeps a slide going, and only while you are on it', () => {
    const w = alone('shipyard.harbour'), { pilot, holder } = w.player;
    expect(stat(holder, 'slide.friction')).toBe(1);
    teleport(pilot, vec(-30, 0.1, 4));
    step(w, 0.5);
    expect(stat(holder, 'slide.friction')).toBeLessThan(0.2);
    teleport(pilot, vec(52, 0.1, 0));
    step(w, 0.5);
    expect(stat(holder, 'slide.friction')).toBe(1);
  });
  it('falling costs health, never your life, and puts you back where you stood', () => {
    const w = alone('skycity.halo'), { pilot } = w.player;
    step(w, 1);
    const stood = { ...pilot.pos };
    pilot.hp = 5;
    teleport(pilot, vec(0, 0, 22));
    step(w, 4);
    expect(pilot.alive).toBe(true);
    expect(pilot.hp).toBeCloseTo(1);
    expect(dist(pilot.pos, stood)).toBeLessThan(2);
  });
  it('puts you down on your feet even when you fell in the middle of a dash', () => {
    const w = enter('skycity.rooftops'), { player } = w, { pilot } = player;
    for (let i = 0; i < 60; i++) stepWorld(w, NO_INPUT);
    pilot.safeUntil = 0;
    pilot.pos.y = -60;
    player.dashUntil = w.tick + 40;
    stepWorld(w, NO_INPUT);
    expect(pilot.pos.y).toBeGreaterThan(-1);
    expect(player.dashUntil).toBe(0);
    expect(player.mode.k).toBe('foot');
    expect(Math.hypot(pilot.vel.x, pilot.vel.y, pilot.vel.z)).toBeLessThan(2);
  });
  it('an enemy knocked off the edge is gone', () => {
    const w = alone('skycity.halo'), t = spawn(w, { kind: 'trooper', def: 'grunt', team: 'enemy', at: vec(0, 0, 22), hp: 30 });
    for (let i = 0; i < 240; i++) stepWorld(w, NO_INPUT);
    expect(t.alive).toBe(false);
  });
  it('a stack comes down when the bottom is shot away', () => {
    const w = alone('shipyard.stacks'), g = w.solids.solids, top = g.find((s) => s.hp !== undefined && s.min.y > 5), under = g.filter((s) => s.hp !== undefined && s.max.y < 3 && Math.hypot(s.c.x - top.c.x, s.c.z - top.c.z) < 1);
    for (const s of under) hurtSolid(w, s.id, 1000);
    step(w, 1);
    expect(top.alive).toBe(false);
  });
  it('nobody is launched out of the arena', () => {
    const w = alone('graveyard.dunes'), { pilot } = w.player;
    teleport(pilot, vec(60, 20, 0));
    pilot.vel.x = 40; pilot.vel.y = 10;
    step(w, 1);
    expect(pilot.pos.x).toBeLessThan(w.arena.size.x / 2 + 1.5);
  });
});

it('the same seed gives the same fight', () => {
  const play = (): number => { const w = enter('refinery.pipeworks', {}, 21); fight(w, 0.8, 9); return hashWorld(w); };
  expect(play()).toBe(play());
});
it('nobody just appears: soldiers come out of a pod that was called two seconds before, and drones fly in from high up', () => {
  const w = enter('refinery.tankfarm', { room: 5 }, 9), before = new Set(w.actors.map((a) => a.id)), pods: { x: number; z: number; at: number }[] = [];
  let out = 0, flown = 0;
  fight(w, 0.7, 9, (events) => {
    for (const ev of events) {
      if (ev.t === 'pod') pods.push({ x: ev.at.x, z: ev.at.z, at: w.tick });
      if (ev.t !== 'spawned' || before.has(ev.who)) continue;
      if (ev.def === 'drone') { flown++; expect(ev.at.y).toBeGreaterThan(20); continue; }
      out++;
      expect(pods.some((p) => Math.hypot(p.x - ev.at.x, p.z - ev.at.z) < 5 && w.tick - p.at >= 100)).toBe(true);
    }
  });
  expect(out).toBeGreaterThan(20);
});
it('a titan fresh from its pod cannot be hacked before it has been stunned', () => {
  const w = enter('refinery.tankfarm', { room: 5 }, 9);
  let landed = 0;
  fight(w, 0.7, 9, (events) => {
    for (const ev of events) if (ev.t === 'spawned' && Content.titans.has(ev.def)) landed = ev.who;
    const t = w.actors.find((a) => a.id === landed);
    if (t?.alive && t.act.id === 'drop' && t.stagger < t.maxHp * 0.3) expect(canSteal(w, t)).toBe(false);
  });
  expect(landed).toBeGreaterThan(0);
});
