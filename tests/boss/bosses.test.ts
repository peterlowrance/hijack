// The three biome bosses: they use what they carry, warn before it hurts, lose
// what you break, and leave something worth climbing for.
import { describe, expect, it } from 'vitest';
import { thinkBoss } from '../../src/game/boss';
import type { WeakPoint } from '../../src/game/boss/rig';
import { BROKEN_SECONDS, centreOf } from '../../src/game/boss/weak';
import { strike } from '../../src/game/core/damage';
import type { SimEvent } from '../../src/game/core/events';
import { hashWorld } from '../../src/game/core/hash';
import { Content } from '../../src/game/core/registry';
import { stepWorld } from '../../src/game/core/step';
import type { Actor, PartDef } from '../../src/game/core/types';
import { castUlt } from '../../src/game/core/use';
import { dist, vec } from '../../src/game/core/vec';
import { createWorld, drain, spawn, type World } from '../../src/game/core/world';
import { Btn, NO_INPUT } from '../../src/game/input';
import { middle } from '../../src/game/collision/capsule';
import { blocked } from '../../src/game/director/places';
import { duel, fight, player, step, threeParts } from './fight';

const BIOME = ['icebreaker', 'distiller', 'stormcaller'] as const;
const immortal = (a: Actor): void => { a.maxHp = a.hp = 1e7; };
/** A clean hit on something that glows. */
const shoot = (w: World, boss: Actor, p: WeakPoint, amount: number): void =>
  strike(w, w.player.holder, boss, amount, { action: 'gun', weak: true, at: centreOf(boss, p.at[0]) });
const point = (boss: Actor, id: string): WeakPoint => boss.boss.weak.find((p) => p.part === id);
/** Everything that happened, stamped with when. */
function watch(w: World, seconds: number): { at: number; e: SimEvent }[] {
  const seen: { at: number; e: SimEvent }[] = [];
  for (let i = 0; i < seconds * 60; i++) { stepWorld(w, NO_INPUT); for (const e of drain(w)) seen.push({ at: w.tick, e }); }
  return seen;
}

describe('waking up', () => {
  it('only the boss of the fight comes to life; a bare one is a dummy', () => {
    const w = createWorld({ seed: 1 }), def = Content.bosses.get('icebreaker');
    const a = spawn(w, { kind: 'boss', def: def.id, team: 'enemy', at: vec(0, 0, -10), hp: def.hp, volumes: def.volumes });
    thinkBoss(w);
    expect(a.boss.awake).toBe(false);
    const real = fight('icebreaker', threeParts('icebreaker'), 1, ['machinegun']);
    step(real.w, 0.1);
    expect(real.boss.boss.awake).toBe(true);
    expect(real.boss.boss.parts).toHaveLength(3);
  });
  it('nothing hurts you while it makes its entrance', () => {
    for (const id of [...BIOME, 'colossus'] as const) {
      const { w, boss } = fight(id, threeParts(id), 1, ['machinegun']), { pilot } = w.player;
      const seen = new Set<string>(), said: string[] = [];
      while (boss.boss.arrival || !boss.boss.awake) {
        if (w.tick + 1 < boss.boss.arrival.ready) strike(w, w.player.holder, boss, 500);
        stepWorld(w, NO_INPUT);
        for (const e of drain(w)) { seen.add(e.t); if (e.t === 'arrival') said.push(e.stage); }
        expect(w.tick / 60, id).toBeLessThan(12);
      }
      expect(pilot.hp, id).toBe(pilot.maxHp);
      expect(boss.hp, id).toBe(boss.maxHp);
      expect(['warn', 'fired', 'hit'].filter((t) => seen.has(t)), id).toEqual([]);
      // Something to look at before it is there, except for the one you see coming from the horizon.
      expect(said.indexOf('burst'), id).toBe(id === 'colossus' ? 0 : said.lastIndexOf('omen') + 1);
      expect(said.filter((s) => s !== 'omen'), id).toEqual(['burst', 'land', 'name', 'part', 'part', 'part', 'ready']);
    }
  });
  it('comes down on solid ground close enough to look up at, wherever the player has run to', () => {
    for (const id of [...BIOME, 'colossus'] as const) for (const run of [{ moveX: 0, moveZ: 0 }, { moveX: 1, moveZ: 0 }, { moveX: 0, moveZ: 1 }, { moveX: -1, moveZ: 0.5 }]) {
      const { w, boss } = fight(id, threeParts(id), 1, ['machinegun']), yaw = w.player.pilot.yaw;
      let apart = 0;
      while (boss.boss.arrival || !boss.boss.awake) {
        stepWorld(w, { ...NO_INPUT, ...run, yaw });
        if (w.tick === boss.boss.arrival?.land) apart = Math.hypot(boss.pos.x - w.player.pilot.pos.x, boss.pos.z - w.player.pilot.pos.z);
      }
      expect(apart, id).toBeLessThan(id === 'colossus' ? 62 : 45);
      expect(w.solids.ray({ ...boss.pos, y: boss.pos.y + 1 }, vec(0, -1, 0), 9)?.normal.y, id).toBeGreaterThan(0.7);
      expect(blocked(w.solids, { ...boss.pos, y: boss.boss.safe.y }, 2, 11), id).toBe(false);
    }
  });
});

describe('attacks', () => {
  it('every arm in the game is fired by the boss that rolls it, always after a warning', () => {
    for (const id of BIOME) for (const p of Content.parts.all.filter((q) => q.boss === id && q.slot === 'arm')) {
      const { w, boss, pilot } = duel(id, { parts: [p.id] });
      immortal(pilot);
      let seen: ReturnType<typeof watch> = [];
      for (let n = 0; n < 6 && !seen.some(({ e }) => e.t === 'fired' && e.weapon === p.id); n++) seen = [...seen, ...watch(w, 8)];
      const shot = seen.find(({ e }) => e.t === 'fired' && e.weapon === p.id);
      expect(shot, `${p.id} never fired`).toBeTruthy();
      const warned = seen.filter(({ at, e }) => e.t === 'warn' && e.who === boss.id && at <= shot.at).at(-1);
      expect((shot.at - warned.at) / 60, p.id).toBeGreaterThanOrEqual(p.ai.warn - 0.05);
    }
  }, 60000);
  it('its own weapon, its legs and its ult all turn up within a minute', () => {
    for (const id of BIOME) {
      const { w, boss, pilot } = duel(id);
      immortal(pilot);
      const used = new Set<string>();
      for (let i = 0; i < 60 * 60; i++) { stepWorld(w, player(w, boss)); boss.hp = boss.maxHp; used.add(boss.boss.move.k); w.events.length = 0; }
      expect([...used], id).toEqual(expect.arrayContaining(['weapon', 'arm', 'ult']));
      expect(used.has('leap') || used.has('charge'), id).toBe(true);
    }
  }, 60000);
  it('the ult warns with the size it really has', () => {
    const { w, boss, pilot } = duel('icebreaker', { parts: [], pilotAt: vec(0, 0, 2) });
    immortal(pilot);
    boss.boss.ultReadyAt = 0;
    const warn = watch(w, 6).find(({ e }) => e.t === 'warn' && e.radius === 14);
    expect(warn.e).toMatchObject({ who: boss.id, seconds: expect.closeTo(1.2, 1) });
  });
  it('someone who never moves is dead within a minute, whatever it rolled', () => {
    for (const id of BIOME) {
      const { w, pilot } = duel(id, { parts: [] });
      for (let i = 0; i < 3600 && pilot.alive; i++) stepWorld(w, NO_INPUT);
      expect(pilot.alive, id).toBe(false);
    }
  });
  it('people are never killed by one shot of an arm made for titans', () => {
    for (const id of BIOME) for (const p of Content.parts.all.filter((q) => q.boss === id && q.slot === 'arm')) {
      const { w, pilot } = duel(id, { parts: [p.id] });
      pilot.maxHp = pilot.hp = 1000;
      let worst = 0;
      for (const { e } of watch(w, 20)) if (e.t === 'hit' && e.target === pilot.id && e.action !== 'stomp') worst = Math.max(worst, e.amount);
      expect(worst, p.id).toBeLessThan(75);
    }
  }, 60000);
});

describe('weak points', () => {
  it('each part it rolled glows, and nothing else does', () => {
    for (const id of BIOME) {
      const { boss } = duel(id), glowing = boss.volumes.filter((v) => v.weak);
      expect(boss.boss.weak.map((p) => p.part).sort(), id).toEqual(threeParts(id).sort());
      expect(glowing.length, id).toBe(4);
      expect(duel(id, { parts: [] }).boss.volumes.some((v) => v.weak), id).toBe(false);
    }
  });
  it('breaking an arm cancels it and silences it for a while, then it comes back tougher', () => {
    const { w, boss, pilot } = duel('icebreaker'), arm = boss.boss.parts.find((p) => p.slot === 'arm').id, p = point(boss, arm), before = p.maxHp;
    immortal(pilot);
    step(w, 3);
    shoot(w, boss, p, p.hp);
    step(w, 0.1);
    expect(p.brokenUntil).toBeGreaterThan(w.tick);
    expect(boss.act.id).toBe('flinch');
    expect(boss.volumes.filter((v) => v.weak)).toHaveLength(3);
    const silent = watch(w, BROKEN_SECONDS - 0.5);
    expect(silent.some(({ e }) => e.t === 'fired' && e.weapon === arm)).toBe(false);
    expect(silent.some(({ e }) => e.t === 'fired')).toBe(true);
    step(w, 1);
    expect(p.brokenUntil).toBe(0);
    expect(p.maxHp).toBeGreaterThan(before);
  });
  it('a broken core no longer changes its ult', () => {
    const { w, boss, pilot } = duel('icebreaker', { parts: ['icebreaker.encore'] }), ult = Content.bosses.get('icebreaker').ult;
    immortal(pilot);
    const strikes = (): number => { castUlt(w, boss, ult, () => {}); boss.boss.ultReadyAt = Infinity; return watch(w, 4).filter(({ e }) => e.t === 'ult').length; };
    step(w, 3);
    boss.boss.ultReadyAt = Infinity;
    expect(strikes()).toBe(2);
    shoot(w, boss, point(boss, 'icebreaker.encore'), 1e4);
    boss.maxHp = boss.hp = 1e6;
    step(w, 1.5);
    expect(strikes()).toBe(1);
  });
  it('an ult dies with the core that powers it, even if the legs go in the same blast', () => {
    const { w, boss, pilot } = duel('icebreaker', { pilotAt: vec(0, 0, 2) });
    immortal(pilot);
    boss.boss.ultReadyAt = 0;
    for (let i = 0; i < 600 && boss.ultAt === null; i++) step(w, 1 / 60);
    expect(boss.boss.move.k).toBe('ult');
    immortal(boss);
    for (const slot of ['core', 'legs']) { const p = boss.boss.weak.find((q) => q.slot === slot); shoot(w, boss, p, p.hp); }
    expect(watch(w, 3).some(({ e }) => e.t === 'ult')).toBe(false);
  });
  it('Stormcaller stays in the air until you break something, then falls and climbs back', () => {
    const { w, boss, pilot } = duel('stormcaller', { parts: threeParts('stormcaller').filter((p) => Content.parts.get(p).slot !== 'legs') });
    immortal(pilot);
    step(w, 5);
    expect(boss.pos.y).toBeGreaterThan(4);
    const [p] = boss.boss.weak;
    shoot(w, boss, p, p.hp);
    step(w, 2);
    expect(boss.grounded).toBe(true);
    step(w, BROKEN_SECONDS + 2);
    expect(boss.pos.y).toBeGreaterThan(4);
  });
});

describe('phases', () => {
  it('it roars and shrugs off damage for a moment as it gets angrier', () => {
    const { w, boss, pilot } = duel('distiller');
    immortal(pilot);
    step(w, 3);
    strike(w, w.player.holder, boss, boss.maxHp * 0.4);
    step(w, 0.1);
    expect(boss.boss.phase).toBe(1);
    expect(boss.act.id).toBe('roar');
    const hp = boss.hp;
    strike(w, w.player.holder, boss, 500);
    step(w, 0.1);
    expect(boss.hp).toBe(hp);
    step(w, 1);
    strike(w, w.player.holder, boss, 500);
    step(w, 0.1);
    expect(boss.hp).toBe(hp - 500);
  });
});

describe('the wreck', () => {
  it('lies still with its parts within reach of someone standing on it, and gives you one', () => {
    for (const id of BIOME) {
      const { w, boss, pilot } = duel(id);
      immortal(pilot);
      step(w, 4);
      strike(w, w.player.holder, boss, 1e6);
      step(w, 4);
      const { wreck } = boss.boss;
      expect(wreck.map((p) => p.part).sort(), id).toEqual(threeParts(id).sort());
      for (const p of wreck) {
        const floor = w.solids.ray(p.at, vec(0, -1, 0), 4);
        expect(floor, p.part).toBeTruthy();
        pilot.pos = vec(p.at.x, p.at.y - floor.dist + 0.05, p.at.z);
        expect(dist(middle(pilot), p.at), p.part).toBeLessThan(2);
      }
      const last = wreck[2].part;
      pilot.vel = vec();
      stepWorld(w, { ...NO_INPUT, held: Btn.use, pressed: Btn.use });
      step(w, 1.5, { ...NO_INPUT, held: Btn.use });
      expect(w.player.holder.owned.map((o) => o.def.id), id).toContain(last);
      expect(boss.boss.wreck).toEqual([]);
    }
  });
  it('no step on it is higher than a jump', () => {
    const { w, boss, pilot } = duel('icebreaker');
    immortal(pilot);
    step(w, 3);
    strike(w, w.player.holder, boss, 1e6);
    step(w, 4);
    const tops = w.solids.solids.slice(1).map((s) => s.max.y - boss.pos.y).sort((a, b) => a - b);
    let from = 0;
    for (const top of tops) { expect(top - from).toBeLessThan(1.9); from = top; }
  });
});

describe('staying in the arena', () => {
  it('a boss shoved off the edge or into a hole gets back to solid ground', () => {
    for (const id of BIOME) {
      const { w, boss } = fight(id, threeParts(id), 2, ['machinegun']);
      immortal(w.player.pilot);
      step(w, 4);
      boss.pos = vec(w.arena.size.x / 2 + 6, boss.pos.y, 0);
      boss.vel = vec(10, 2, 0);
      step(w, 6);
      expect(boss.alive, id).toBe(true);
      expect(Math.abs(boss.pos.x), id).toBeLessThan(w.arena.size.x / 2);
      expect(boss.pos.y, id).toBeGreaterThan(-3);
    }
  }, 60000);
});

describe('a whole fight', () => {
  it('the same seed gives the same fight', () => {
    const run = (): number => {
      const { w, boss } = fight('stormcaller', threeParts('stormcaller'), 5, ['machinegun']);
      immortal(w.player.pilot);
      for (let i = 0; i < 1200; i++) { stepWorld(w, player(w, boss)); w.events.length = 0; }
      return hashWorld(w);
    };
    expect(run()).toBe(run());
  }, 60000);
  it('every part works on the boss that carries it: nothing breaks', () => {
    for (const p of Content.parts.all as PartDef[]) {
      const { w, boss, pilot } = duel(p.boss, { parts: [p.id] });
      immortal(pilot); immortal(boss);
      boss.boss.ultReadyAt = 200;
      for (let i = 0; i < 900; i++) { stepWorld(w, player(w, boss)); w.events.length = 0; }
      expect(Number.isFinite(boss.pos.x + boss.pos.y + boss.pos.z + pilot.hp), p.id).toBe(true);
    }
  }, 120000);
});
