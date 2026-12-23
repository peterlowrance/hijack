// What the rest of the game leans on: who gets the credit, what lingers, what is
// announced, and what an arena is made of.
import { describe, expect, it } from 'vitest';
import { layoutArena } from '../../src/game/arena/layout';
import { cast } from '../../src/game/collision/cast';
import { moveCapsule } from '../../src/game/collision/capsule';
import { strike } from '../../src/game/core/damage';
import { boon, elite, glue, part, per } from '../../src/game/core/define';
import type { SimEvent } from '../../src/game/core/events';
import { hashWorld } from '../../src/game/core/hash';
import { landed, leaveTitan, takeTitan } from '../../src/game/core/holder';
import { Content, register } from '../../src/game/core/registry';
import { applyStatus } from '../../src/game/core/status';
import { give, meterOf, tell } from '../../src/game/core/triggers';
import { TUNING } from '../../src/game/core/tuning';
import type { Actor, UpgradeDef } from '../../src/game/core/types';
import { fireWeapon, stepLegs } from '../../src/game/core/use';
import { dist, vec } from '../../src/game/core/vec';
import { Verbs } from '../../src/game/core/verbs';
import { createWorld, drain, spawn, type World } from '../../src/game/core/world';
import { startFight } from '../../src/game/director';
import { add, lost, row, run, scene, settle } from './scene';

const up = (id: string, d: Partial<UpgradeDef>): UpgradeDef => ({ ...glue({ name: '', text: '', values: {} }), ...d, id });
const verbs = (w: World, body: Actor, source: string | null = null) => new Verbs(w, body.holder, { cause: null, action: 'titan', element: null, source });
const saw = <T extends SimEvent['t']>(w: World, t: T) => drain(w).filter((e) => e.t === t) as Extract<SimEvent, { t: T }>[];

describe('a railgun', () => {
  const line = (deflects = false) => {
    const { w, me } = scene(), rail = add(w, 'titan', vec(), 900), def = Content.enemies.get('shield');
    takeTitan(w, rail);
    me.chain = 0;
    const guard = spawn(w, { kind: 'trooper', def: 'shield', team: 'enemy', at: vec(0, 0, -20), hp: 5000, yaw: Math.PI, volumes: def.volumes }), behind = add(w, 'trooper', vec(0, 0, -21.5), 5000);
    if (deflects) verbs(w, guard).deflect({ seconds: 1, land() {} });
    drain(w);
    fireWeapon(w, rail, 'railgun', Content.titans.get('railgun').weapon, { aim: vec(0, -0.2, -1), charge: 1 });
    settle(w);
    return { w, guard, behind };
  };
  it('goes through a shield, its holder and whoever is behind, as one shot', () => {
    const { w, guard, behind } = line();
    expect([lost(guard), lost(behind)]).toEqual([260, 260]);
    const events = drain(w);
    expect(events.filter((e) => e.t === 'tracer' && dist(e.from, e.to) > 1)).toHaveLength(1);
    expect(events.filter((e) => e.t === 'blocked')).toHaveLength(0);
  });
  it('is still turned away by a body that deflects', () => {
    const { w, guard, behind } = line(true);
    expect([lost(guard), lost(behind)]).toEqual([0, 0]);
    expect(saw(w, 'blocked')).toHaveLength(1);
  });
});

describe('a steal chain ended by landing', () => {
  it(`can be won back for ${TUNING.chainRestore} seconds, and not after`, () => {
    for (const [wait, chain] of [[TUNING.chainRestore - 0.1, 4], [TUNING.chainRestore + 0.1, 1]]) {
      const { w, me } = scene('cold-feet'), t = add(w, 'titan', vec(40), 900);
      me.chain = 3;
      landed(w, vec(-50));
      expect(me.chain).toBe(0);
      w.tick += wait * 60;
      applyStatus(w, me, t, 'frozen');
      takeTitan(w, t);
      expect(me.chain).toBe(chain);
    }
  });
});

describe('who and what gets the credit', () => {
  it('fire lit by your gun staggers a titan instead of wrecking it, like the shots do', () => {
    const { w, me } = scene('gun.fire'), t = add(w, 'titan', vec(10), 800);
    strike(w, me, t, 1, { action: 'gun' }); settle(w);
    const before = lost(t), stagger = t.stagger;
    drain(w);
    run(w, 1);
    const burns = saw(w, 'hit');
    expect(burns.length).toBeGreaterThan(0);
    for (const b of burns) expect(b).toMatchObject({ dot: true, action: 'gun', source: 'gun.fire' });
    const burnt = burns.reduce((n, b) => n + b.amount, 0);
    expect(t.stagger - stagger).toBeCloseTo(burnt);
    expect(lost(t) - before).toBeCloseTo(burnt * TUNING.pilotVsHull);
  });
  it('legs soften a titan on foot, and hit its hull in full from inside another', () => {
    for (const inside of [false, true]) {
      const { w, me } = scene(), t = add(w, 'titan', vec(20), 800), mine = add(w, 'titan', vec(), 900);
      give(me, { ...part({ boss: 'icebreaker', slot: 'legs', name: '', text: '', values: {}, move: (c) => c.do.hit(t, 40) }), id: 'kick' } as UpgradeDef);
      if (inside) { takeTitan(w, mine); me.chain = 0; }
      stepLegs(w); settle(w);
      expect(lost(t)).toBe(inside ? 40 : 40 * TUNING.pilotVsHull);
    }
  });
  it('several blows in one tick are each felt for what they were', () => {
    const { w, me } = scene(), foe = add(w, 'trooper', vec(5), 500), felt: unknown[] = [];
    foe.fitted.push({ def: up('nerves', { on: { hurt(_, ev) { felt.push([ev.dealt, ev.weak, ev.action, ev.from === me]); } } }), level: 1, v: {}, mods: {}, state: null });
    strike(w, me, foe, 10, { action: 'gun', weak: true });
    strike(w, me, foe, 7, { action: 'stomp' });
    settle(w);
    expect(felt).toEqual([[20, true, 'gun', true], [7, false, 'stomp', true]]);
  });
  it('a death says what did it and how: shot, flattened, or thrown', () => {
    const { w, me, pilot } = scene(), [a, b, c] = row(w, 3, 10);
    strike(w, me, a, 50, { action: 'gun', source: 'nailgun' });
    strike(w, me, b, 50, { action: 'stomp' });
    verbs(w, pilot, 'grenade').burst(c.pos, 1, 50);
    settle(w);
    expect(saw(w, 'died').map((e) => [e.target, e.action, e.how, e.source])).toEqual([[a.id, 'gun', 'shot', 'nailgun'], [b.id, 'stomp', 'stomp', null], [c.id, 'titan', 'blast', 'grenade']]);
  });
});

describe('cold that has not frozen anyone', () => {
  it('adds up while it keeps coming, and wears off when it stops', () => {
    const chilled = (wait: number) => {
      const { w, me } = scene(), [mob] = row(w, 1);
      applyStatus(w, me, mob, 'frozen', { buildup: 0.6 });
      run(w, wait);
      applyStatus(w, me, mob, 'frozen', { buildup: 0.6 });
      return mob.status.has('frozen');
    };
    expect(chilled(1.5)).toBe(true);
    expect(chilled(5)).toBe(false);
  });
});

describe('verbs', () => {
  it('lightning can be told how much of a hit it is', () => {
    const { w, pilot } = scene(), mobs = row(w, 3), procs: number[] = [];
    give(pilot.holder, up('ears', { on: { hit(_, ev) { procs.push(ev.proc); } } }));
    for (const proc of [undefined, 0.3, 0]) verbs(w, pilot).arc(mobs[0], { jumps: 1, range: 9, amount: 5, proc });
    settle(w);
    expect(procs).toEqual([1, 0.3]);
  });
  it('a drifting zone moves on its own, can be steered, and acts where it is', () => {
    const { w, pilot } = scene(), mob = add(w, 'trooper', vec(20), 1000);
    const zone = verbs(w, pilot).zone(vec(), { radius: 2, seconds: 5, every: 0.25, drift: vec(10), inside: (them) => { for (const t of them) verbs(w, pilot).hit(t, 1); } });
    run(w, 1);
    expect(zone.at.x).toBeCloseTo(10, 0);
    expect(lost(mob)).toBe(0);
    run(w, 1);
    expect(lost(mob)).toBeGreaterThan(0);
    zone.drift = vec(0, 0, -10);
    run(w, 1);
    expect(dist(zone.at, vec(20, 0, -10))).toBeLessThan(0.5);
  });
  it('a mark goes where its body goes, does nothing, and is over in time', () => {
    const { w, pilot } = scene(), [mob] = row(w, 1);
    verbs(w, pilot, 'bow').mark(mob, 3, 1);
    mob.pos.x += 2;
    run(w, 0.5);
    expect(w.marks).toMatchObject([{ radius: 3, look: 'bow', at: { x: mob.pos.x }, owner: { isPlayer: true } }]);
    run(w, 0.6);
    expect([lost(mob), w.marks.length]).toEqual([0, 0]);
  });
  it('splitting a shot does not also split what each half throws out where it lands', () => {
    const { w, pilot, me } = scene(), act = verbs(w, pilot);
    give(me, up('twins', { change: { shot(_, shot) { shot.count *= 3; } } }));
    let bits = 0;
    act.shoot(vec(0, 5), vec(0, -1), { speed: 30, land: () => { for (let i = 0; i < 4; i++) act.shoot(vec(0, 1), vec(0, 1), { speed: 5, seconds: 0.2, land: () => { bits++; } }); } });
    run(w, 1);
    expect(bits).toBe(3 * 4);
  });
  it('finds the floor and how far it can see', () => {
    const { w } = scene();
    w.solids.add([{ c: vec(0, 3, 0), h: vec(2, 0.5, 2), tag: 'wall' }]);
    give(w.player.holder, up('looker', { on: { arenaStart(c) {
      expect(c.find.floor(vec(0, 10, 0)).y).toBeCloseTo(3.5);
      expect(c.find.floor(vec(0, 2, 0)).y).toBeCloseTo(0);
      expect(c.find.floor(vec(0, 10, 0), 4)).toBe(null);
      expect(c.find.reach(vec(-10, 3, 0), vec(1), 50)).toBeCloseTo(8);
      expect(c.find.reach(vec(-10, 8, 0), vec(1), 50)).toBe(50);
    } } }));
    tell(w, w.player.holder, 'arenaStart', {});
    settle(w);
    expect.assertions(5);
  });
});

describe('a handler', () => {
  it('knows the time, in its timers too, and can show how full it is', () => {
    const { w, me, pilot } = scene(), at: number[] = [];
    const own = give(me, up('clock', { state: () => ({ ready: 0 }), meter: (c) => (c.now < c.state.ready ? c.now / c.state.ready : 1), on: { hit(c) {
      if (c.now < c.state.ready) return;
      c.state.ready = c.now + 1;
      at.push(c.now);
      c.do.after(0.5, () => at.push(c.now));
    } } }));
    const [mob] = row(w, 1, 1e5);
    for (let i = 0; i < 90; i++) { strike(w, me, mob, 1, { action: 'gun' }); run(w, 1 / 60); }
    expect(at.map((t) => +(t - at[0]).toFixed(2))).toEqual([0, 0.5, 1]);
    expect(meterOf(w, me, own)).toBeGreaterThan(0.5);
    expect(meterOf(w, pilot.holder, give(me, up('plain', {})))).toBe(null);
  });
});

describe('an arena', () => {
  it('has solid edges with nothing to draw, except in Sky City, where the edge is a drop', () => {
    for (const def of Content.arenas.all) {
      const plan = layoutArena(def), w = createWorld({ seed: 1, arena: plan }), open = def.biome === 'skycity';
      expect(plan.solids.length - plan.looks.length, def.id).toBe(open ? 0 : 4);
      if (open) continue;
      const b = w.player.pilot;
      Object.assign(b.pos, { x: plan.size.x / 2 - 1, y: 6, z: 0 });
      for (let i = 0; i < 60; i++) { b.vel = vec(30); moveCapsule(w.solids, b); }
      expect(b.pos.x, def.id).toBeLessThan(plan.size.x / 2);
    }
  });
  it('keeps its fight in the world, where a replay is compared by it', () => {
    const w = createWorld({ seed: 1, arena: layoutArena(Content.arenas.all[0]) }), before = hashWorld(w);
    expect(w.fight).toBe(null);
    const spec = { arena: w.arena.id, stage: 0, visited: ['graveyard'], budget: 1, hull: 1, elite: false, titans: ['minigun'], boss: null };
    expect(startFight(w, spec as never)).toBe(w.fight);
    const started = hashWorld(w);
    expect(started).not.toBe(before);
    w.fight.purse++;
    expect(hashWorld(w)).not.toBe(started);
  });
});

it('an elite file has to be named after its titan', () => {
  const load = (id: string) => () => register({ [`../content/elites/${id}.ts`]: { default: elite({ name: '', text: '', values: {} }) } });
  expect(load('minigun.big')).not.toThrow();
  expect(load('bigger.big')).toThrow(/must start with one of minigun/);
});

it('every shot rules out bodies far from its line without missing one that is on it', () => {
  const { w } = scene(), def = Content.bosses.get('colossus'), boss = spawn(w, { kind: 'boss', def: 'colossus', team: 'enemy', at: vec(), hp: 1, volumes: def.volumes, yaw: 0.7 });
  for (const v of def.volumes) {
    const c = Math.cos(0.7), s = Math.sin(0.7), at = vec(v.a.x * c + v.a.z * s, v.a.y, v.a.z * c - v.a.x * s);
    for (const from of [vec(at.x, 60, at.z), vec(80, at.y, at.z), vec(at.x, at.y, -80)]) expect(cast(w, from, at, { team: 'player' }).some((h) => (h.target ?? h.shield) === boss)).toBe(true);
  }
});
