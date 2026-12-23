// Arenas that change before their last wave. Every file in content/changes is checked by itself, in every version it has.
import { describe, expect, it } from 'vitest';
import { layoutArena } from '../../src/game/arena/layout';
import { teleport } from '../../src/game/collision/capsule';
import { SolidGrid } from '../../src/game/collision/solids';
import { change as define } from '../../src/game/core/define';
import { destroy } from '../../src/game/core/damage';
import type { SimEvent } from '../../src/game/core/events';
import { hashWorld } from '../../src/game/core/hash';
import { takeTitan } from '../../src/game/core/holder';
import { Content } from '../../src/game/core/registry';
import { stepWorld } from '../../src/game/core/step';
import type { Actor, ArenaLayout, ChangeDef } from '../../src/game/core/types';
import { copy, dist, vec, type Vec } from '../../src/game/core/vec';
import { BIOMES } from '../../src/game/core/vocab';
import { createWorld, drain, spawn, type World } from '../../src/game/core/world';
import { startFight } from '../../src/game/director';
import { arenaAfter, changeNow, newChange, planChange, type Change, type ChangePlan } from '../../src/game/director/change';
import { HAZARD } from '../../src/game/director/hazards';
import { covers, levelOf } from '../../src/game/director/liquid';
import { blocked, standing } from '../../src/game/director/places';
import { survey } from '../../src/game/enemies/nav';
import { play } from '../../src/game/headless/play';
import { Btn, NO_INPUT, type InputFrame } from '../../src/game/input';
import { changeIn, isBossRoom, PER_BIOME, ROOMS, roomSpec } from '../../src/game/run/rooms';
import { setMode } from '../../src/game/player/mode';
import { newSave } from '../../src/game/run/save';
import { Session } from '../../src/game/run/session';
import type { RoomSpec } from '../../src/game/run/state';
import { boxOf, solidAfter } from '../../src/game/sprint/pieces';
import { isElite, spawnTitan } from '../../src/game/titan/spawn';
import { navOf } from '../../src/game/titan/nav';
import { HudReader } from '../../src/ui/hud/data';
import { PILOT as ON_FOOT, PIT, Reach, trapped, type Node } from './reach';

const spec = (o: Partial<RoomSpec> = {}): RoomSpec => ({ room: 1, stage: 0, visited: ['shipyard'], elite: false, boss: null, budget: 1, hull: 1, titans: Content.titans.all.map((t) => t.id), change: 1, ...o });
function enter(arena: string, seed: number): World {
  const w = createWorld({ seed: 3, arena: layoutArena(Content.arenas.get(arena)) }), stage = BIOMES.indexOf(w.arena.biome);
  startFight(w, spec({ change: seed, room: stage * PER_BIOME + 1, stage, visited: BIOMES.slice(0, stage + 1) }));
  return w;
}
const foes = (w: World): Actor[] => w.actors.filter((a) => a.alive && a.team === 'enemy');
const alone = (w: World): void => { for (const a of foes(w)) a.alive = false; };
const run = (w: World, seconds: number, each: (events: SimEvent[]) => void = () => {}, input: Partial<InputFrame> = {}): void => {
  for (let i = 0; i < seconds * 60; i++) { stepWorld(w, { ...NO_INPUT, yaw: w.player.pilot.yaw, ...input }); each(drain(w)); }
};
/** Runs until it is over, with nobody else about. */
function through(w: World, each: (c: Change) => void = () => {}): Change {
  const { change } = w.fight;
  changeNow(w);
  for (let i = 0; i < 60 * 25 && change.stage !== 'done'; i++) { run(w, 1 / 60); each(change); }
  expect(change.stage).toBe('done');
  return change;
}

/** Every version a def has, by the first seed that gives it. */
function versions(def: ChangeDef, a: ArenaLayout): { seed: number; plan: ChangePlan; after: ArenaLayout }[] {
  const seen = new Map<string, number>();
  for (let seed = 1; seed <= 16; seed++) { const key = JSON.stringify(planChange(def, a, seed)); if (!seen.has(key)) seen.set(key, seed); }
  return [...seen.values()].slice(0, 6).map((seed) => { const plan = planChange(def, a, seed); return { seed, plan, after: arenaAfter(a, plan) }; });
}

describe.each(Content.changes.all.flatMap((def) => { const a = layoutArena(Content.arenas.get(def.id)); return versions(def, a).map((v) => ({ id: def.id, def, a, ...v })); }))('$id, version $seed', ({ id, def, a, seed, plan, after }) => {
  const g = new SolidGrid(after.solids), { liquid } = plan, flooded = (p: Vec): boolean => !!liquid && covers(liquid, p.x, p.z) && p.y < liquid.to - 0.1;
  const old = (kind: 'infantry' | 'titan'): Vec[] => a.spawns[kind].filter((p) => !flooded(p) && standing(g, p, kind === 'titan' ? 1.7 : 0.45, kind === 'titan' ? 6 : 1.8, 0.5)), titans = [...old('titan'), ...plan.spawns.titan];

  it('is said in a few words and over in a few seconds', () => {
    expect(def.shout.split(' ').length).toBeLessThanOrEqual(7);
    expect(def.advice.split(' ').length).toBeLessThanOrEqual(9);
    expect(def.warn).toBeGreaterThanOrEqual(2.5);
    expect(def.warn).toBeLessThanOrEqual(4);
    expect(Math.max(...plan.pieces.map((p) => p.wait + p.seconds), liquid ? (liquid.wait ?? 0) + liquid.seconds : 0)).toBeLessThanOrEqual(8);
    expect(planChange(def, a, seed)).toEqual(plan);
    expect(new Set(plan.pieces.map((p) => p.id)).size).toBe(plan.pieces.length);
    for (const p of plan.pieces) if (solidAfter(p)) expect(p.to.roll, p.id).toBe(0);
  });

  it('gets in nobody\'s way before it happens', () => {
    const { solids } = enter(id, seed);
    for (const p of [...a.spawns.pilot, ...a.spawns.infantry, ...a.doors.map((d) => d.at)]) expect(standing(solids, p, 0.45, 1.8, 0.3), `${p.x},${p.z}`).not.toBeNull();
    for (const p of a.spawns.titan) expect(standing(solids, p, 1.6, 6, 0.3), `titan ${p.x},${p.z}`).not.toBeNull();
  });

  it('sends nobody into a box, into liquid or over a drop', () => {
    const bad: string[] = [], say = (what: string, p: Vec) => bad.push(`${what} ${p.x},${p.y},${p.z}`);
    for (const p of plan.spawns.infantry) if (flooded(p) || !standing(g, p, 0.45, 1.8, 0.3)) say('infantry', p);
    for (const p of plan.spawns.titan) if ((flooded(p) && liquid.look === 'acid') || !standing(g, p, 1.7, 6, 0.3)) say('titan', p);
    for (const p of plan.spawns.titan) if (g.ray(vec(p.x, p.y + 6, p.z), vec(0, 1, 0), 24)) say('no sky over titan', p);
    for (const p of plan.spawns.air) if (blocked(g, vec(p.x, p.y - 0.5, p.z), 1, 2)) say('air', p);
    expect(bad).toEqual([]);
    expect(plan.spawns.titan.length, 'a new place for the elite titan').toBeGreaterThanOrEqual(1);
    expect(old('infantry').length + plan.spawns.infantry.length).toBeGreaterThanOrEqual(8);
  });

  it('says where the new part begins, in a few words, at a place with room to stand', () => {
    expect(plan.ways.length).toBeGreaterThan(0);
    for (const { at, name } of plan.ways) {
      expect(name.split(' ').length, name).toBeLessThanOrEqual(3);
      expect([0, 1, 2, 3, 4].some((k) => standing(g, vec(at.x + (k ? 3 * Math.sin(k * 1.57) : 0), at.y + 0.6, at.z + (k ? 3 * Math.cos(k * 1.57) : 0)), 0.4, 1.8, 1.6)), `${name} ${at.x},${at.y},${at.z}`).toBe(true);
    }
  });

  it('keeps two titans in reach from everywhere, and a way to each of them', () => {
    const r = new Reach(after, ON_FOOT, PIT);
    for (const p of [...old('infantry'), ...plan.spawns.infantry, ...a.doors.map((d) => d.at)]) {
      expect(titans.filter((t) => { const d = Math.hypot(t.x - p.x, t.z - p.z); return d >= 13 && d <= 46; }).length, `from ${p.x},${p.z}`).toBeGreaterThanOrEqual(2);
    }
    const [from] = a.doors, here = r.from(from.at);
    expect(titans.filter((t) => r.reaches(here, t)).length).toBeGreaterThanOrEqual(2);
  }, 60_000);

  it('traps nobody: from every firm place there is a way to a door', () => {
    expect(trapped(after, 4).map((n) => `${n.x},${n.y.toFixed(1)},${n.z}`)).toEqual([]);
  }, 120_000);

  if (liquid && liquid.to > liquid.from) it('never leaves you in the wet: something to jump on within 8 m, and one network of dry places with gaps of at most 9 m', () => {
    const { wet, lost, islands } = dryness(after, plan);
    expect(wet).toBeGreaterThan(0);
    expect(lost).toEqual([]);
    expect(islands).toEqual([]);
  }, 60_000);

  it('hurts nobody who stands in the middle of it, and nobody ends up stuck', () => {
    const w = enter(id, seed), { pilot } = w.player, { pieces } = w.fight.change, marks: { who: Actor; at: Vec }[] = [];
    alone(w);
    drain(w);
    // The player under the first thing that lands, and a titan and a soldier under each of the others.
    const under = pieces.filter((p) => p.end).map((p) => { const { c } = boxOf(p.def, p.def.to); return standing(w.solids, c, 0.45, 1.8, 30); }).filter((p) => p);
    if (under[0]) teleport(pilot, under[0]);
    under.slice(1, 4).forEach((at) => { marks.push({ who: spawnTitan(w, 'minigun', at, {}), at }); marks.push({ who: spawn(w, { kind: 'trooper', def: 'grunt', team: 'enemy', at: vec(at.x + 1, at.y, at.z), hp: 50 }), at: vec(at.x + 1, at.y, at.z) }); });
    for (const { who } of marks) who.kneelUntil = Infinity;
    const c = through(w, (now) => {
      for (const { who, at } of marks) if (now.movesAt === null || w.tick < now.movesAt) teleport(who, at);
      if (under[0] && (now.movesAt === null || w.tick < now.movesAt)) teleport(pilot, under[0]);
    });
    for (const p of c.pieces) if (p.end) { expect(p.solid, p.def.id).not.toBeNull(); expect(w.tick).toBeLessThan(c.movesAt + 60 * 11); }
    expect(pilot.alive).toBe(true);
    expect(pilot.hp).toBeGreaterThanOrEqual(liquid?.look === 'acid' ? HAZARD.leaves : pilot.maxHp);
    run(w, 0.5);
    for (const a of [pilot, ...marks.map((m) => m.who)]) if (a.alive) expect(blocked(w.solids, a.pos, a.radius * 0.95, a.height), a.def).toBe(false);
  }, 60_000);

  it('is played to the end by the average bot in about the usual time', () => {
    const time = (change: boolean): number[] => [1, 2, 3].map((n) => {
      const r = play({ kind: 'fight', arena: id, bot: 'average', seed: n * 10 + seed, mode: 0, veteran: false, change });
      expect(r.broken).toEqual([]);
      return r.won ? r.rows[0].fight : NaN;
    }).filter((s) => !Number.isNaN(s));
    const usual = time(false), now = time(true), mean = (xs: number[]): number => xs.reduce((x, y) => x + y, 0) / xs.length;
    expect(now.length, 'fights won').toBeGreaterThanOrEqual(2);
    expect(mean(now)).toBeLessThan((mean(usual) || 90) * 1.35 + 20);
  }, 120_000);
});

/** How far it is from the wet to something dry, and which low dry places are cut off from the rest. */
function dryness(a: ArenaLayout, { liquid }: ChangePlan): { wet: number; lost: string[]; islands: string[] } {
  const r = new Reach(a, ON_FOOT, PIT), all: Node[] = [], x = Math.floor(a.size.x / 2), z = Math.floor(a.size.z / 2), name = (n: Node): string => `${n.x},${n.y.toFixed(1)},${n.z}`;
  for (let i = -x; i <= x; i++) for (let k = -z; k <= z; k++) all.push(...r.column(i, k));
  const wet = all.filter((n) => covers(liquid, n.x, n.z) && n.y < liquid.to - 0.1), dry = all.filter((n) => !covers(liquid, n.x, n.z) || n.y >= liquid.to - 0.1);
  const cells = new Map<string, Node[]>(), cell = (n: number): number => Math.floor(n / 9);
  for (const n of dry) { const key = `${cell(n.x)},${cell(n.z)}`; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(n); }
  const around = (n: Node, far: number, up: number): Node[] => {
    const out: Node[] = [];
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const o of cells.get(`${cell(n.x) + i},${cell(n.z) + k}`) ?? []) if (Math.hypot(o.x - n.x, o.z - n.z) <= far && o.y - n.y <= up && (up < 90 || n.y - o.y <= 3.5)) out.push(o);
    return out;
  };
  const lost = wet.filter((n) => !around(n, 8, ON_FOOT.up).length).map(name);
  // Groups of dry places you can hop between, either way.
  const group = new Map<Node, number>(), sizes: number[] = [];
  for (const s of dry) {
    if (group.has(s)) continue;
    const todo = [s], id = sizes.length;
    group.set(s, id);
    for (let n = 0; n < todo.length; n++) for (const o of around(todo[n], 9, ON_FOOT.up)) if (!group.has(o) && todo[n].y - o.y <= ON_FOOT.up) { group.set(o, id); todo.push(o); }
    sizes.push(todo.length);
  }
  const main = sizes.indexOf(Math.max(...sizes));
  return { wet: wet.length, lost, islands: dry.filter((n) => group.get(n) !== main && n.y <= liquid.to + ON_FOOT.up).map(name) };
}

describe('the checks above', () => {
  const box = (at: Vec, size: Vec) => ({ c: vec(at.x, at.y - size.y / 2, at.z), h: vec(size.x / 2, size.y / 2, size.z / 2), tag: 'ground' as const });
  const place = (...solids: ReturnType<typeof box>[]): ArenaLayout => ({ id: 'lab', biome: 'shipyard', size: vec(60, 40, 60), solids, looks: solids.map(() => 'block'), props: [], doors: [{ at: vec(26, 0, 0), yaw: 0 }], spawns: { pilot: [], infantry: [], titan: [], air: [] } });
  const floor = box(vec(), vec(60, 2, 60)), wet = { liquid: { look: 'water', from: -1, to: 1, seconds: 1 } } as ChangePlan;
  it('notice water with too little to jump on', () => {
    const few = dryness(place(floor, box(vec(-20, 2, 0), vec(6, 2, 6)), box(vec(20, 2, 0), vec(6, 2, 6))), wet);
    expect(few.lost.length).toBeGreaterThan(100);
    expect(few.islands.length).toBeGreaterThan(0);
    const many = [-24, -12, 0, 12, 24].flatMap((x) => [-24, -12, 0, 12, 24].map((z) => box(vec(x, 2, z), vec(5, 2, 5))));
    expect(dryness(place(floor, ...many), wet)).toMatchObject({ lost: [], islands: [] });
  });
  it('notice a hole nobody gets out of', () => {
    const rim = [box(vec(18, 0, 0), vec(24, 40, 60)), box(vec(-18, 0, 0), vec(24, 40, 60)), box(vec(0, 0, 18), vec(12, 40, 24)), box(vec(0, 0, -18), vec(12, 40, 24))];
    expect(trapped(place(...rim, box(vec(0, -3, 0), vec(12, 2, 12))), 4)).toEqual([]);
    expect(trapped(place(...rim, box(vec(0, -36, 0), vec(12, 2, 12))), 4).length).toBeGreaterThan(0);
  });
});

describe('the pause before the last wave', () => {
  /** Kills whoever comes, and writes down what happens. */
  function fight(seed: number): { w: World; log: { t: string; at: number; ev: SimEvent }[] } {
    const w = enter('shipyard.stacks', seed), log: { t: string; at: number; ev: SimEvent }[] = [], c = w.fight.change;
    w.player.pilot.safeUntil = Infinity;
    for (let i = 0; i < 60 * 200 && w.fight.stage === 'fight'; i++) {
      // One of each at a time, so that the waves go by.
      if (w.tick % 40 === 0) { const [a] = foes(w).filter((x) => x.size === 'infantry'); if (a) destroy(w, a, w.player.holder); }
      if (w.tick % 500 === 0 && !(c.stage === 'warn' || c.stage === 'moves')) { const t = foes(w).find((x) => x.titan); if (t) destroy(w, t, w.player.holder); }
      run(w, 1 / 60, (events) => { for (const ev of events) if (ev.t === 'change' || ev.t === 'pod' || ev.t === 'spawned') log.push({ t: ev.t === 'change' ? ev.stage : ev.t, at: w.tick, ev }); });
    }
    return { w, log };
  }
  const { w, log } = fight(1), when = (t: string): number => log.find((x) => x.t === t)?.at ?? NaN, c = w.fight.change;

  it('comes in order: siren, change, then the last wave', () => {
    expect(w.fight.stage).toBe('clear');
    expect(when('moves') - when('warn')).toBe(c.def.warn * 60);
    expect(when('done')).toBeGreaterThan(when('moves'));
    expect(w.fight.waveAt).toBeGreaterThanOrEqual(when('done'));
    expect(w.fight.waveAt - when('done')).toBeLessThan(12);
    expect(log.filter((x) => x.t === 'warn')).toHaveLength(1);
  });
  it('lets nobody new arrive meanwhile', () => {
    expect(log.filter((x) => (x.t === 'pod' || x.t === 'spawned') && x.at >= when('warn') && x.at <= when('done'))).toEqual([]);
  });
  it('is followed at once by one elite titan in the new part', () => {
    const after = log.filter((x) => x.at > when('done')), pod = after.find((x) => x.t === 'pod' && x.ev.t === 'pod' && x.ev.titan).ev as Extract<SimEvent, { t: 'pod' }>;
    expect(c.plan.spawns.titan.some((t) => dist(t, pod.at) < 0.1)).toBe(true);
    expect(after.find((x) => x.ev === pod).at - when('done')).toBeLessThan(120);
    expect(c.owes).toBe(false);
    const w2 = enter('shipyard.stacks', 1);
    w2.player.pilot.safeUntil = Infinity;
    alone(w2); through(w2);
    let elite = 0;
    run(w2, 6, (events) => { for (const ev of events) if (ev.t === 'spawned') { const a = w2.actors.find((x) => x.id === ev.who); if (a?.titan && isElite(a)) elite++; } });
    expect(elite).toBe(1);
  });
  it('is the same every time', () => {
    expect(hashWorld(fight(1).w)).toBe(hashWorld(w));
  }, 60_000);
  it('never happens without being asked for, nor in a fight with a lesson in it', () => {
    for (const o of [{ change: undefined }, { opening: true }]) {
      const bare = createWorld({ seed: 1, arena: layoutArena(Content.arenas.get('shipyard.stacks')) });
      expect(startFight(bare, spec(o)).change).toBeNull();
    }
  });
});

describe('what a change can be made of', () => {
  const at = vec(-30, 0, -14);
  /** Something small in an arena that has no change of its own to get in the way. */
  function lab(build: ChangeDef['build'], arena = 'shipyard.stacks'): World {
    const w = createWorld({ seed: 1, arena: layoutArena(Content.arenas.get(arena)) }), f = startFight(w, spec({ change: undefined })), def = { ...define({ name: '', shout: '', advice: '', warn: 0.5, build(b, rng) { b.look(at); build(b, rng); } }), id: 'lab' };
    Object.assign(f, { change: newChange(w, def, 1) });
    alone(w);
    run(w, 0.2);
    alone(w);
    return w;
  }
  /** Metres covered in two seconds of running east. */
  const covered = (w: World): number => { const { pilot } = w.player, from = copy(pilot.pos); run(w, 2, () => alone(w), { yaw: -Math.PI / 2, moveZ: 1 }); return pilot.pos.x - from.x; };
  const start = vec(-24, 0, 0);

  it('water slows whoever wades in it and nobody above it; titans do not notice', () => {
    const w = lab((b) => b.liquid({ look: 'water', from: -1, to: 0.9, seconds: 1 })), { pilot } = w.player;
    pilot.safeUntil = Infinity;
    through(w);
    expect(levelOf(w.fight.change.liquid, w.tick)).toBeCloseTo(0.9);
    teleport(pilot, vec(-24, 0, -13)); run(w, 0.3, () => alone(w));
    const wet = covered(w);
    const dry = lab(() => {}); dry.player.pilot.safeUntil = Infinity;
    teleport(dry.player.pilot, vec(-24, 0, -13)); run(dry, 0.3);
    const usual = covered(dry);
    expect(wet / usual).toBeGreaterThan(0.45);
    expect(wet / usual).toBeLessThan(0.7);
    teleport(pilot, vec(0, 9, -20)); run(w, 0.3, () => alone(w));
    expect(pilot.holder.buffs).toHaveLength(0);
    const t = spawnTitan(w, 'minigun', vec(-22, 0, 10), {});
    run(w, 0.3);
    expect(t.holder.buffs).toHaveLength(0);
  });

  it('acid burns but never takes the last of your health, and soldiers want to walk round it', () => {
    const w = lab((b) => b.liquid({ look: 'acid', from: -1, to: 0.6, seconds: 1, area: { x: 0, z: 0, w: 60, d: 104 } })), { pilot } = w.player;
    teleport(pilot, start);
    through(w);
    let least = pilot.hp;
    run(w, 20, () => { alone(w); least = Math.min(least, pilot.hp); });
    expect(least).toBeLessThan(pilot.maxHp * 0.3);
    expect(least).toBeGreaterThan(0);
    expect(pilot.alive).toBe(true);
    const flooded = survey(w.solids, (_, p) => p.x > -30 && p.x < 30 && p.y < 0.5);
    let done = flooded.next(); while (!done.done) done = flooded.next();
    expect(done.value.count).toBeGreaterThan(0);
  });

  it('a pool that has been flooded is no deadlier than the flood, and wading through that is slow', () => {
    const w = enter('refinery.tankfarm', 1), { pilot } = w.player;
    alone(w); through(w);
    teleport(pilot, vec(17, -0.4, -5));
    let least = pilot.hp;
    run(w, 8, () => { alone(w); least = Math.min(least, pilot.hp); });
    expect(least).toBeLessThan(pilot.maxHp * 0.6);
    expect(least).toBeGreaterThan(0);
    expect(pilot.alive).toBe(true);
    expect(pilot.holder.buffs.some((b) => b.stat === 'move.speed' && b.mul === HAZARD.wade)).toBe(true);
  });

  it('whoever stands on something that slides away is thrown clear of it, not into it', () => {
    const w = enter('shipyard.slipway', 1), { pilot } = w.player, c = w.fight.change;
    alone(w); changeNow(w);
    let high = 0;
    for (let i = 0; i < 60 * 12 && c.stage !== 'done'; i++) {
      if (c.movesAt === null || w.tick < c.movesAt) teleport(pilot, vec(-20, 14, -23));
      run(w, 1 / 60);
      if (c.stage === 'moves' && w.tick < c.movesAt + 60) high = Math.max(high, pilot.pos.y);
    }
    expect(high).toBeGreaterThan(16);
    expect(pilot.pos.z).toBeGreaterThan(-20);
    expect(pilot.hp).toBe(pilot.maxHp);
  });

  it('nothing turns solid over a dead player, who may get up again', () => {
    const w = lab((b) => b.piece({ id: 'wall', look: 'block', size: vec(6, 6, 6), wait: 0, seconds: 0.5, curve: 'slide', solid: 'after', from: { at: vec(-24, -20, 10), yaw: 0, pitch: 0, roll: 0 }, to: { at: vec(-24, 0, 10), yaw: 0, pitch: 0, roll: 0 } })), { pilot } = w.player;
    changeNow(w);
    for (let i = 0; i < 60 * 8; i++) { if (w.fight.change.movesAt === null || w.tick <= w.fight.change.movesAt) { teleport(pilot, vec(-24, 0, 10)); pilot.alive = false; } run(w, 1 / 60, () => alone(w)); }
    expect(w.fight.change.pieces[0].solid).not.toBeNull();
    expect(blocked(w.solids, pilot.pos, pilot.radius * 0.95, pilot.height)).toBe(false);
  });

  it('a titan whose floor goes comes back near by, a little worse, with you in it', () => {
    const w = enter('skycity.expressway', 1), { pilot } = w.player, c = w.fight.change, box = w.solids.solids[c.plan.goes.find((g) => g.piece !== null && c.pieces[g.piece].end === null).solid];
    alone(w); run(w, 0.2); alone(w);
    const at = vec(box.c.x, box.max.y, box.c.z), t = spawnTitan(w, 'minigun', at, {});
    takeTitan(w, t); setMode(w, { k: 'titan', titan: t, code: null });
    changeNow(w);
    for (let i = 0; i < 60 * 14; i++) { run(w, 1 / 60, () => { for (const a of foes(w)) a.alive = false; }); }
    expect(t.alive).toBe(true);
    expect(pilot.seat).toBe(t);
    expect(t.grounded).toBe(true);
    expect(t.hp).toBeLessThan(t.maxHp);
    expect(t.hp).toBeGreaterThan(t.maxHp * 0.6);
    expect(dist(t.pos, at)).toBeLessThan(45);
  });

  it('a vent shows first and then throws you up, and gives you your jumps back', () => {
    const w = lab((b) => b.vent(at, 3, 12)), { pilot } = w.player, seen: string[] = [];
    through(w);
    let high = 0;
    run(w, 6, (events) => {
      alone(w);
      if (pilot.grounded) teleport(pilot, at);
      for (const ev of events) if (ev.t === 'vent') { seen.push(ev.stage); if (ev.stage === 'hisses') expect(w.marks.some((m) => m.look === 'vent')).toBe(true); }
      high = Math.max(high, pilot.pos.y);
    });
    expect(seen.slice(0, 2)).toEqual(['hisses', 'blows']);
    expect(high).toBeGreaterThan(10);
    expect(high).toBeLessThan(15);
  });

  it('half the weight is twice the jump, until the fight is won', () => {
    const w = lab((b) => b.gravity(0.5)), { pilot } = w.player;
    const jump = (): number => { teleport(pilot, start); run(w, 0.3, () => alone(w)); let high = 0; run(w, 1 / 60, () => {}, { pressed: Btn.jump, held: Btn.jump }); run(w, 1.5, () => { alone(w); high = Math.max(high, pilot.pos.y); }, { held: Btn.jump }); return high; };
    const before = jump();
    let floats = 0;
    // Nobody has to try it to know: it lifts whoever stands there.
    through(w);
    run(w, 1, () => { alone(w); floats = Math.max(floats, pilot.pos.y); });
    expect(floats).toBeGreaterThan(0.8);
    expect(jump() / before).toBeGreaterThan(1.8);
  });

  it('floor that drops takes whoever stands on it along, and the player comes back on what is left', () => {
    const w = lab((b) => b.drop('floor', vec()), 'skycity.expressway'), { pilot } = w.player, box = w.solids.solids[w.fight.change.plan.goes[0].solid], hp = pilot.maxHp;
    teleport(pilot, vec(box.c.x, box.max.y, box.c.z));
    pilot.hp = hp;
    let fell = false;
    through(w, () => { alone(w); fell ||= pilot.pos.y < box.max.y - 5; });
    run(w, 6, () => { alone(w); fell ||= pilot.pos.y < box.max.y - 5; });
    expect(box.alive).toBe(false);
    expect(fell).toBe(true);
    expect(pilot.alive).toBe(true);
    expect(pilot.grounded).toBe(true);
    expect(pilot.hp).toBeGreaterThan(hp * 0.5);
  });

  it('titans get a new map of the place while they go on using the old one', () => {
    const w = lab((b) => b.piece({ id: 'wall', look: 'block', size: vec(20, 8, 6), wait: 0, seconds: 0.5, curve: 'slide', solid: 'after', from: { at: vec(-24, -20, 10), yaw: 0, pitch: 0, roll: 0 }, to: { at: vec(-24, 0, 10), yaw: 0, pitch: 0, roll: 0 } }));
    spawnTitan(w, 'minigun', vec(44, 0, 28), {}).kneelUntil = Infinity;
    run(w, 1);
    const was = navOf(w);
    expect(was.height(-24, 10, 0)).toBeCloseTo(0);
    through(w, () => expect(navOf(w).ready).toBe(true));
    run(w, 1.5);
    expect(navOf(w)).not.toBe(was);
    expect(navOf(w).ready).toBe(true);
    expect(navOf(w).height(-24, 10, 0)).not.toBeCloseTo(0);
  });

  it('a mistake in a file says what is wrong and where', () => {
    const a = layoutArena(Content.arenas.get('shipyard.stacks')), plan = (build: ChangeDef['build']) => () => planChange({ ...define({ name: '', shout: '', advice: '', warn: 3, build }), id: 'x' }, a, 1);
    expect(plan((b) => { b.look(at); b.gone('gate', vec(1, 2, 3)); })).toThrow(/changes\/x: no "gate" within 1 m near 1, 2, 3/);
    expect(plan((b) => { b.look(at); b.loosen('container', at, { id: 'a', wait: 0, seconds: 1, curve: 'fall', solid: 'after', to: {} }); })).toThrow(/can be broken/);
    expect(plan(() => {})).toThrow(/look/);
  });
});

describe('what the player is told', () => {
  /** Along -z, 90 degrees wide and high, from where the player's eyes are. */
  const facing = ({ x, y, z }: Vec): number[] => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, -x, -y - 1.65, z - 0.2, z];
  const glance = (w: World, turn = false) => { const m = facing(w.player.pilot.pos); if (turn) for (const i of [0, 2, 3, 8, 10, 11, 12, 14, 15]) m[i] *= -1; return { yaw: turn ? Math.PI : 0, pitch: 0, view: m, aspect: 1, alpha: 1, doorsOpen: false, gate: false }; };
  it('an arrow to the place until it has been seen to move, and it does not come back', () => {
    const w = enter('shipyard.stacks', 1), hud = new HudReader(), { plan } = w.fight.change, see = (turn = false) => { hud.hear(w, drain(w)); return hud.read(w, glance(w, turn)); };
    alone(w);
    // South of it, looking north or south.
    teleport(w.player.pilot, vec(plan.look.x, 0, plan.look.z + 40));
    drain(w);
    expect(see().look).toBeNull();
    changeNow(w);
    while (w.fight.change.stage !== 'warn') stepWorld(w, NO_INPUT);
    teleport(w.player.pilot, vec(plan.look.x, 0, plan.look.z + 40));
    expect(see(true).look).toMatchObject({ edge: true });
    expect(see(true).room.held).toBe(true);
    // It stays over the place for as long as nothing happens there.
    while (w.tick < w.fight.change.movesAt) { stepWorld(w, NO_INPUT); expect(see().look).toMatchObject({ edge: false }); }
    for (let i = 0; i < 45; i++) { stepWorld(w, NO_INPUT); see(); }
    expect(see().look).toBeNull();
    expect(see(true).look).toBeNull();
  });
});

describe('the way to the new part', () => {
  it('is shown by a green arrow until the player has been there', () => {
    const w = enter('shipyard.stacks', 1), hud = new HudReader(), { pilot } = w.player, [{ at, name }] = w.fight.change.plan.ways;
    const view = { yaw: 0, pitch: 0, view: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, 0, 0], aspect: 1, alpha: 1, doorsOpen: false, gate: false }, way = () => { hud.hear(w, drain(w)); return hud.read(w, view).markers.find((m) => m.kind === 'way'); };
    alone(w);
    expect(way()).toBeUndefined();
    through(w); alone(w);
    teleport(pilot, vec(at.x + 12, 0, at.z)); run(w, 0.1); alone(w);
    expect(way()?.name).toBe(name);
    teleport(pilot, at);
    expect(way()).toBeUndefined();
    teleport(pilot, vec(at.x + 12, 0, at.z));
    expect(way()).toBeUndefined();
  });
});

describe('which rooms', () => {
  it('the 2nd fight of a place in 4 runs of 10, the 3rd in 4, and none in the other 2', () => {
    const n = [0, 0, 0];
    for (let seed = 1; seed <= 1000; seed++) for (const place of [0, 1, 2, 3]) n[changeIn({ seed }, place * PER_BIOME) ?? 0]++;
    for (const [i, share] of [0.2, 0.4, 0.4].entries()) expect(Math.abs(n[i] / 4000 - share), `${i}`).toBeLessThan(0.03);
  });
  it('never the first fight of a place nor a boss\'s, at most once in each, and the same for the same seed', () => {
    const game = new Session(newSave());
    for (let seed = 1; seed <= 40; seed++) {
      game.begin({ seed, opening: false });
      const at = (always = false): number[] => Array.from({ length: ROOMS }, (_, room) => (roomSpec({ ...game.run, room }, game.save.career, always).change === undefined ? -1 : room)).filter((r) => r >= 0), rooms = at();
      expect(rooms).toEqual(at());
      for (const r of rooms) { expect(r % PER_BIOME).toBeGreaterThan(0); expect(isBossRoom(r)).toBe(false); }
      expect(new Set(rooms.map((r) => Math.floor(r / PER_BIOME))).size).toBe(rooms.length);
      expect(at(true)).toHaveLength(ROOMS - ROOMS / PER_BIOME);
    }
  });
});
