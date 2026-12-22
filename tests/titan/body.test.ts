import { describe, expect, it } from 'vitest';
import { Content } from '../../src/game/core/registry';
import { give, own } from '../../src/game/core/triggers';
import { glue } from '../../src/game/core/define';
import { strike } from '../../src/game/core/damage';
import { applyStatus } from '../../src/game/core/status';
import { vec } from '../../src/game/core/vec';
import { spawn } from '../../src/game/core/world';
import { helpless } from '../../src/game/titan';
import { box, flat, ground, machine, mine, order, run, speed, stolen, trooper } from './scene';

describe('weight', () => {
  it('takes about half a second to get going and to stop, and longer to turn round', () => {
    const w = flat(), t = machine(w);
    order(t, { moveZ: -1 });
    run(w, 0.2);
    expect(speed(t)).toBeLessThan(4);
    run(w, 0.8);
    expect(speed(t)).toBeGreaterThan(6);
    order(t, { moveZ: 1 });
    let ticks = 0;
    while (t.vel.z < 4 && ticks < 200) { run(w, 1 / 60); ticks++; }
    expect(ticks).toBeGreaterThan(30);
    order(t, { moveZ: 0 });
    run(w, 0.1);
    expect(speed(t)).toBeGreaterThan(1);
    run(w, 0.5);
    expect(speed(t)).toBeLessThan(0.1);
  });
  it('legs turn towards travel while the torso keeps aiming', () => {
    const w = flat(), t = machine(w);
    order(t, { moveX: 1, yaw: 0 });
    run(w, 1);
    expect(t.titan.legYaw).toBeCloseTo(-Math.PI / 2, 1);
    expect(t.yaw).toBeCloseTo(0, 1);
  });
  it('walks backwards instead of spinning its hips right round, and slower', () => {
    const w = flat(), t = machine(w);
    order(t, { moveZ: 1, yaw: 0 });
    run(w, 1.5);
    expect(Math.abs(t.titan.legYaw)).toBeLessThan(0.1);
    expect(speed(t)).toBeLessThan(5.6);
  });
  it('the torso trails the aim, and shots do not', () => {
    const w = flat(), t = machine(w);
    order(t, { yaw: 1.5 });
    run(w, 0.1);
    expect(t.yaw).toBeLessThan(0.8);
    run(w, 1.2);
    expect(t.yaw).toBeCloseTo(1.5, 1);
    // Turning on the spot winds the hips up, and then the feet follow.
    expect(t.titan.legYaw).toBeGreaterThan(0.8);
  });
  it('puts a foot down every few metres', () => {
    const w = flat(), t = machine(w);
    order(t, { moveZ: -1 });
    const steps = run(w, 3).filter((e) => e.t === 'footstep');
    expect(steps.length).toBeGreaterThanOrEqual(5);
    expect(steps.length).toBeLessThanOrEqual(8);
  });
});

describe('feet', () => {
  it('walking over soldiers kills them, and the ones beside the path live', () => {
    const w = flat(), t = mine(w);
    const under = [6, 10, 14].map((z) => trooper(w, vec(1.2, 0, -z))), aside = trooper(w, vec(7, 0, -10));
    order(t, { moveZ: -1 });
    run(w, 3.5, () => { for (const a of [...under, aside]) { a.vel.x = a.vel.z = 0; } });
    expect(under.filter((a) => !a.alive).length).toBeGreaterThanOrEqual(2);
    expect(aside.alive).toBe(true);
  });
  it('a stomp clears the ground around it and flattens cover', () => {
    const w = flat(vec(60, 0, 60), [ground(), box(3.8, 0, 2, 2, 2, 80)]), t = mine(w);
    const near = trooper(w, vec(0, 0, -4), 60), far = trooper(w, vec(0, 0, -12), 60);
    order(t, { stomp: true });
    const events = run(w, 0.4);
    expect(events.some((e) => e.t === 'stomp')).toBe(true);
    expect([near.alive, far.alive]).toEqual([false, true]);
    expect(events.some((e) => e.t === 'propBroken')).toBe(true);
  });
  it('an enemy stomp hurts a pilot on the ground and misses one who jumped', () => {
    const hurt = (height: number): number => {
      const w = flat(vec(4, 0, 0)), t = machine(w), { pilot } = w.player;
      order(t, { stomp: true });
      run(w, 9 / 60);
      order(t, { stomp: false });
      pilot.pos.y = height; pilot.grounded = height === 0; pilot.vel.y = 0;
      run(w, 3 / 60);
      return pilot.maxHp - pilot.hp;
    };
    expect(hurt(0)).toBeGreaterThan(25);
    expect(hurt(0)).toBeLessThan(60);
    expect(hurt(2)).toBe(0);
  });
  it('dashing or stomping throws climbers off', () => {
    for (const move of ['dash', 'stomp'] as const) {
      const w = flat(), t = stolen(w), c = spawn(w, { kind: 'swarm', def: 'climber', team: 'enemy', at: vec(0.5, 3, 1.5), hp: 500 });
      c.troop.clingTo = t.id;
      run(w, 0.5, () => ({ pressed: move === 'dash' ? 8 : 4, held: move === 'dash' ? 8 : 4 }));
      expect(c.troop.clingTo, move).toBe(null);
      expect(c.pos.y < 3 || Math.hypot(c.pos.x - t.pos.x, c.pos.z - t.pos.z) > 1.7, move).toBe(true);
    }
  });
});

describe('dash', () => {
  it('covers several metres at once, runs soldiers over, and then has to recharge', () => {
    const w = flat(), t = mine(w), a = trooper(w, vec(0, 0, -4), 100);
    order(t, { dash: true, moveZ: -1 });
    run(w, 0.3);
    expect(t.pos.z).toBeLessThan(-4);
    expect(a.alive).toBe(false);
    const dashes = run(w, 2).filter((e) => e.t === 'move' && e.what === 'dash');
    expect(dashes).toHaveLength(0);
    expect(run(w, 1).filter((e) => e.t === 'move' && e.what === 'dash')).toHaveLength(1);
  });
  it('an extra charge is a second dash straight after the first', () => {
    const w = flat(), t = mine(w);
    give(t.holder, glue({ name: '', text: '', values: {}, stats: () => ({ 'dash.charges': { add: 1 } }) }));
    order(t, { dash: true, moveZ: -1 });
    expect(run(w, 1.2).filter((e) => e.t === 'move' && e.what === 'dash')).toHaveLength(2);
  });
  it('goes through cover but not through a wall', () => {
    const w = flat(vec(60, 0, 60), [ground(), box(0, -5, 8, 3, 1, 500), box(0, -12, 20, 10, 2)]), t = mine(w);
    order(t, { dash: true, moveZ: -1 });
    expect(run(w, 4).filter((e) => e.t === 'propBroken')).toHaveLength(1);
    expect(t.pos.z).toBeGreaterThan(-11 + 1.5);
  });
});

describe('the ground', () => {
  it('stops at the edge of a drop and slides along it, even dashing', () => {
    const w = flat(vec(0, 0, 0), [ground(20, 20)]), t = mine(w);
    order(t, { moveX: 1, moveZ: -0.5, dash: true });
    run(w, 8);
    expect(t.grounded).toBe(true);
    expect(t.pos.x).toBeGreaterThan(17);
    expect(t.pos.z).toBeLessThan(-17);
  });
  it('leans through tall cover in under a second', () => {
    const w = flat(vec(60, 0, 60), [ground(), box(0, -5, 8, 3, 1, 80)]), t = mine(w);
    order(t, { moveZ: -1 });
    run(w, 3);
    expect(t.pos.z).toBeLessThan(-7);
  });
  it('two titans never stand inside each other', () => {
    const w = flat(), a = machine(w, vec(-6)), b = machine(w, vec(6));
    order(a, { moveX: 1, dash: true }); order(b, { moveX: -1 });
    run(w, 3);
    expect(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)).toBeGreaterThan(2.9);
  });
});

describe('being hurt', () => {
  it('a kneeling titan does nothing, and a half charged weapon does not go off', () => {
    const w = flat(), t = machine(w);
    t.kneelUntil = w.tick + 60;
    t.titan.weapon.charge = 0.9;
    order(t, { moveZ: -1, fire: true, stomp: true, dash: true, power: true });
    const events = run(w, 0.8);
    expect(helpless(w, t)).toBe(true);
    expect(events.filter((e) => e.t === 'fired' || e.t === 'stomp' || e.t === 'footstep')).toEqual([]);
    expect(t.pos.z).toBeCloseTo(0, 1);
  });
  it('a frozen one too', () => {
    const w = flat(), t = machine(w);
    applyStatus(w, w.player.holder, t, 'frozen');
    order(t, { moveZ: -1, fire: true, yaw: 1 });
    expect(run(w, 1).filter((e) => e.t === 'fired')).toEqual([]);
    expect(t.yaw).toBeCloseTo(0, 5);
  });
  it('stagger wears off if you leave it alone, but not at once', () => {
    const w = flat(), t = machine(w);
    strike(w, w.player.holder, t, 300, { action: 'gun' });
    run(w, 2);
    expect(t.stagger).toBe(300);
    run(w, 8);
    expect(t.stagger).toBeLessThan(100);
  });
  it('typing a code plants its feet', () => {
    const w = flat(), t = mine(w);
    t.titan.braced = true;
    order(t, { moveZ: -1, dash: true, stomp: true });
    run(w, 1);
    expect(Math.abs(t.pos.z)).toBeLessThan(0.1);
  });
});

describe('weapons', () => {
  it('holds the trigger until it overheats, unless a power says no heat', () => {
    const shots = (noHeat: number): number => {
      const w = flat(), t = mine(w);
      t.titan.noHeat = noHeat;
      order(t, { fire: true, pitch: 0.3 });
      return run(w, 6).filter((e) => e.t === 'fired').length;
    };
    expect(shots(360)).toBeGreaterThan(shots(0));
  });
  it('rapid fire doubles the rate of the player\'s gun, and not that of an enemy', () => {
    const shots = (titan: typeof mine, noHeat: number): number => {
      const w = flat(), t = titan(w);
      t.titan.noHeat = noHeat;
      order(t, { fire: true, pitch: 0.3 });
      return run(w, 0.5).filter((e) => e.t === 'fired' && e.by === t.id).length;
    };
    const yours = (w: Parameters<typeof mine>[0]) => { const t = mine(w); Object.assign(t.holder, { isPlayer: true }); return t; };
    expect(shots(yours, 360)).toBe(shots(yours, 0) * 2);
    expect(shots(machine, 360)).toBe(shots(machine, 0));
  });
  it('the power fires once and then has to recharge', () => {
    const w = flat(), t = mine(w);
    order(t, { power: true });
    const used = run(w, Content.titans.get('minigun').power.cooldown - 0.5).filter((e) => e.t === 'fired' && e.weapon === 'minigun.power');
    expect(used).toHaveLength(1);
  });
  it('fires only the boss arm it is told to', () => {
    const w = flat(), t = mine(w), arms = Content.parts.all.filter((p) => p.slot === 'arm').slice(0, 2);
    t.fitted = arms.map((p) => own(p));
    order(t, { arms: 1 });
    const fired = run(w, 1).filter((e) => e.t === 'fired').map((e) => (e.t === 'fired' ? e.weapon : ''));
    expect(new Set(fired)).toEqual(new Set([arms[0].id]));
    expect(t.titan.arms).toHaveLength(arms.length);
  });
  it('every titan walks, dashes, stomps, fires and uses its power without breaking a number', () => {
    for (const def of Content.titans.all) {
      const w = flat(vec(10, 0, -10)), t = machine(w, vec(), def.id);
      run(w, 8, (i) => order(t, { moveX: Math.sin(i / 40), moveZ: Math.cos(i / 50), yaw: i / 60, fire: i % 120 < 80, dash: i % 97 === 0, stomp: i % 131 === 0, power: i % 60 === 0 }));
      for (const n of [t.pos.x, t.pos.y, t.pos.z, t.titan.legYaw, t.titan.stride]) expect(Number.isFinite(n), def.id).toBe(true);
      expect(t.titan.stride, def.id).toBeGreaterThan(8);
    }
  });
});

describe('a boss body', () => {
  it('walks heavier than a titan and shakes the ground with every step', () => {
    const w = flat(), def = Content.bosses.get('icebreaker');
    const b = spawn(w, { kind: 'boss', def: def.id, team: 'enemy', at: vec(), hp: def.hp, volumes: def.volumes });
    order(b, { moveZ: -1 });
    const steps = run(w, 4).filter((e) => e.t === 'footstep');
    expect(b.pos.z).toBeLessThan(-12);
    expect(steps.length).toBeGreaterThanOrEqual(2);
    expect(steps[0].t === 'footstep' && steps[0].weight).toBeGreaterThan(1.8);
  });
});

describe('the four-legged walker', () => {
  it('walks sideways without turning its legs, on more and lighter feet', () => {
    const w = flat(), t = machine(w, vec(), 'tesla');
    order(t, { moveX: 1 });
    const steps = run(w, 3).filter((e) => e.t === 'footstep');
    expect(Math.abs(t.titan.legYaw)).toBeLessThan(0.1);
    expect(steps.length).toBeGreaterThan(7);
    expect(new Set(steps.map((e) => (e.t === 'footstep' ? Math.sign(e.at.z - t.pos.z) : 0))).size).toBe(2);
  });
  it('steps up a kerb that stops a two-legged titan', () => {
    const w = flat(vec(60, 0, 60), [ground(), box(6, 0, 3, 0.5, 30)]), t = machine(w, vec(), 'tesla');
    order(t, { moveX: 1 });
    run(w, 4);
    expect(t.pos.x).toBeGreaterThan(9);
  });
});
