// Can they get to you, whatever the arena looks like?
import { describe, expect, it } from 'vitest';
import { layoutArena } from '../../src/game/arena/layout';
import { SolidGrid, type SolidDef } from '../../src/game/collision/solids';
import { hurtSolid } from '../../src/game/core/damage';
import { Content } from '../../src/game/core/registry';
import { teleport } from '../../src/game/collision/capsule';
import { vec, type Vec } from '../../src/game/core/vec';
import { createWorld } from '../../src/game/core/world';
import { FAR, Field, survey, type Nav } from '../../src/game/enemies/nav';
import { box, deploy, floor, run, until, yard } from './scene';

const map = (solids: SolidDef[]): Nav => {
  const work = survey(new SolidGrid([floor(), ...solids]));
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value as Nav;
};
const ways = (nav: Nav, x: number, y: number, z: number): Field => {
  const f = new Field(nav);
  f.begin(nav.nearest(x, y, z, 2), null, FAR);
  f.advance(Infinity);
  return f;
};
const metres = (nav: Nav, f: Field, x: number, y: number, z: number): number => {
  const d = f.dist[nav.nearest(x, y, z, 2)];
  return d === FAR ? Infinity : d / 4;
};
const slope = (z0: number, z1: number, high: number, x = 0): SolidDef => {
  const run = z1 - z0, pitch = Math.atan2(high, Math.abs(run)), long = Math.hypot(run, high);
  // Thin, and sunk by its own thickness so its top joins both floors. It climbs towards -z when z1 < z0.
  return { c: vec(x, high / 2 - 0.1 / Math.cos(pitch), (z0 + z1) / 2), h: vec(1.5, 0.1, long / 2), yaw: 0, pitch: z1 < z0 ? pitch : -pitch, tag: 'ground' };
};

describe('the map', () => {
  it('goes round a wall, and through a gap in it', () => {
    const wall = map([box(0, 0, 60, 4, 1)]), f = ways(wall, 0, 0, 10);
    expect(metres(wall, f, 0, 0, -10)).toBeGreaterThan(55);
    const gap = map([box(-16, 0, 30, 4, 1), box(16, 0, 30, 4, 1)]), g = ways(gap, 0, 0, 10);
    expect(metres(gap, g, 0, 0, -10)).toBeLessThan(24);
  });
  it('knows a bridge from the ground beneath it', () => {
    const nav = map([{ c: vec(0, 4, 0), h: vec(3, 0.25, 15), tag: 'wall' }]);
    expect(nav.y[nav.node(0, 4.3, 0)]).toBeCloseTo(4.25);
    expect(nav.y[nav.node(0, 0.1, 0)]).toBeCloseTo(0);
    const under = ways(nav, 6, 0, 0);
    expect(metres(nav, under, -6, 0, 0)).toBeLessThan(14);
  });
  it('walks up a ramp but not up a block, and jumps down from either', () => {
    const deck = box(0, -15, 8, 3, 10), bare = map([deck]), up = ways(bare, 0, 3, -15);
    expect(metres(bare, up, 0, 0, 10)).toBeGreaterThan(30);               // only as far as the foot of it
    expect(metres(bare, ways(bare, 0, 0, 10), 0, 3, -15)).toBeLessThan(40);
    const ramped = map([deck, slope(-3, -10, 3)]), climb = ways(ramped, 0, 3, -15);
    expect(metres(ramped, climb, 0, 0, 5)).toBeLessThan(30);
  });
  it('comes from behind when it is asked to avoid where you look', () => {
    const nav = map([]), f = new Field(nav);
    f.begin(nav.nearest(0, 0, 0, 2), { x: 0, z: -1 }, FAR);
    f.advance(Infinity);
    // From straight ahead, a step on the way should lead off to the side.
    let n = nav.nearest(0, 0, -25, 2), widest = 0;
    for (let i = 0; i < 80 && f.via[n] >= 0; i++) { n = f.via[n]; widest = Math.max(widest, Math.abs(nav.x[n])); }
    expect(widest).toBeGreaterThan(6);
  });
  it('every infantry spawn in every arena can reach the pilot', () => {
    for (const def of Content.arenas.all) {
      const a = layoutArena(def), work = survey(new SolidGrid(a.solids));
      let step = work.next();
      while (!step.done) step = work.next();
      const nav = step.value as Nav, [p] = a.spawns.pilot, f = ways(nav, p.x, p.y, p.z);
      // A spawn with no floor under it is the arena's business, not the map's.
      const cut = a.spawns.infantry.filter((s) => nav.node(s.x, s.y, s.z) >= 0 && metres(nav, f, s.x, s.y, s.z) === Infinity).map((s) => `${s.x},${s.y},${s.z}`);
      expect(cut, def.id).toEqual([]);
    }
  });
});

describe('soldiers walking', () => {
  it('get round a long wall to where they can see you', () => {
    const { w } = yard([box(0, -14, 50, 5, 1)]), a = deploy(w, 'grunt', vec(0, 0, -24));
    expect(until(w, 15, () => a.troop.state === 'aim')).toBeLessThan(13);
  });
  it('use the hole after a wall breaks', () => {
    const { w } = yard([box(-27, -14, 48, 5, 1), box(27, -14, 48, 5, 1), box(0, -14, 6, 5, 1, { hp: 10 })]), a = deploy(w, 'shield', vec(0, 0, -30));
    run(w, 0.5);
    hurtSolid(w, 3, 50);
    expect(until(w, 10, () => a.pos.z > -13)).toBeLessThan(8);
    expect(Math.abs(a.pos.x)).toBeLessThan(5);
  });
  it('get up a knee-high ledge', () => {
    for (const high of [0.2, 0.45]) {
      const { w } = yard([box(0, 0, 100, high, 30)], { at: vec(0, high, 10) }), a = deploy(w, 'shield', vec(0, 0, -20));
      expect(until(w, 12, () => a.pos.z > -10), `${high} m`).toBeLessThan(6);
    }
  });
  it('do not all stand in the same place', () => {
    const { w, pilot } = yard([], { hp: 1e6 });
    const all = Array.from({ length: 12 }, (_, i) => deploy(w, 'grunt', vec(i * 0.2, 0, -30)));
    run(w, 6);
    expect(pilot.alive).toBe(true);
    for (const a of all) for (const b of all) if (a !== b) expect(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)).toBeGreaterThan(0.6);
  });
});

describe('in the real arenas', () => {
  const inside = (id: string, seed: number, you: Vec) => {
    const w = createWorld({ seed, arena: layoutArena(Content.arenas.get(id)), hp: 1e9, pilotAt: you });
    return { w, hold: () => { teleport(w.player.pilot, you); w.player.pilot.vel = vec(); } };
  };
  // Places where soldiers used to walk for ever: into the side of a ramp, and round and round off the top of one.
  it.each([
    ['shipyard.slipway', 'grunt', vec(-11, 0, -10.4), vec(40.6, 8, 39.9)],
    ['graveyard.canyon', 'rocket', vec(-12.9, 9, -25.5), vec(-68.5, 9, -32.5)],
    ['graveyard.hand', 'rocket', vec(-49.9, 0.7, 5.4), vec(-15.5, 5, 9.5)],
    ['refinery.overgrowth', 'rocket', vec(-19.9, 0, 30.4), vec(-6.5, 8, -9.5)],
    ['shipyard.slipway', 'climber', vec(15, 0, -33.6), vec(16.5, 5.9, -35.5)],
  ] as const)('%s: a %s gets up a ramp and finds you', (id, who, from, you) => {
    const { w, hold } = inside(id, 1, you), a = deploy(w, who, from);
    expect(until(w, 40, () => a.troop.sees, hold)).toBeLessThan(35);
  });
  it('someone arriving far away still finds the way to a player who stands still', () => {
    // A wall 60 m long between the two, so straight ahead is no answer.
    const { w } = yard([box(0, -30, 60, 6, 1)], { hp: 1e9 });
    deploy(w, 'grunt', vec(0, 0, -8));
    run(w, 4);
    const late = deploy(w, 'grunt', vec(0, 0, -45));
    expect(until(w, 40, () => late.pos.z > -29)).toBeLessThan(35);
  });
  it('nobody walks off Sky City, not even in the first second', () => {
    for (const def of Content.arenas.all.filter((a) => a.biome === 'skycity')) {
      const you = def.id === 'skycity.halo' ? vec(-19.5, 0, 31.5) : layoutArena(def).spawns.pilot[0], { w, hold } = inside(def.id, 2, you);
      const all = w.arena.spawns.infantry.filter((s) => Math.hypot(s.x - you.x, s.z - you.z) > 14)
        .flatMap((at, i) => (i < 24 ? [deploy(w, (['grunt', 'climber', 'shield'] as const)[i % 3], at)] : []));
      run(w, 25, hold);
      const low = Math.min(...w.arena.solids.map((s) => s.c.y + s.h.y));
      expect(all.filter((a) => a.pos.y < low - 3).map((a) => a.def), def.id).toEqual([]);
    }
  });
});
