// Shields, ults, boss arms, overload, and what happens when a titan changes hands.
import { describe, expect, it } from 'vitest';
import { shielded } from '../../src/game/collision/cast';
import { destroy, strike } from '../../src/game/core/damage';
import { boon, enemy, glue, part, per, volume } from '../../src/game/core/define';
import { newWeapon, stepWeapon } from '../../src/game/core/firing';
import { landed, leaveTitan, takeTitan } from '../../src/game/core/holder';
import { Content } from '../../src/game/core/registry';
import { applyStatus } from '../../src/game/core/status';
import { give, own } from '../../src/game/core/triggers';
import { LIMITS, TUNING } from '../../src/game/core/tuning';
import type { Actor, PartDef, UltDef, UpgradeDef, WeaponDef } from '../../src/game/core/types';
import { arms, castUlt, fireWeapon } from '../../src/game/core/use';
import { vec } from '../../src/game/core/vec';
import { Verbs } from '../../src/game/core/verbs';
import { drain, spawn, type World } from '../../src/game/core/world';
import { add, lost, row, run, scene, settle } from './scene';

/** A throwaway upgrade. */
const up = (id: string, d: Partial<UpgradeDef>): UpgradeDef => ({ ...glue({ name: '', text: '', values: {} }), ...d, id });
const verbs = (w: World, body: Actor, source: string | null = null) => new Verbs(w, body.holder, { cause: null, action: 'titan', element: null, source });
const nailgun = Content.weapons.get('nailgun');

describe('shields', () => {
  const trooper = enemy({
    name: '', kind: 'trooper', hp: 100, speed: 4, cost: 2, from: 'shipyard', start: 'a', brain: { a() {} },
    volumes: [volume('body', 0, 1.8, 0.4), volume('shield', 0, 1.8, 0.6, { z: -0.7 })],
  });
  /** Ten metres ahead of the pilot, facing them or looking away. */
  const guard = (facing: boolean) => {
    const s = scene();
    return { ...s, foe: spawn(s.w, { kind: trooper.kind, def: 'shield', team: 'enemy', at: vec(0, 0, -10), hp: trooper.hp, yaw: facing ? Math.PI : 0, volumes: trooper.volumes }) };
  };
  it('stop projectiles from the front and not from behind, with nothing to do in the weapon', () => {
    for (const facing of [true, false]) {
      const { w, pilot, foe } = guard(facing);
      fireWeapon(w, pilot, 'nailgun', nailgun);
      run(w, 0.5);
      expect(lost(foe)).toBe(facing ? 0 : nailgun.damage);
      expect(drain(w).filter((e) => e.t === 'blocked')).toHaveLength(facing ? 1 : 0);
    }
  });
  it('stop piercing instant shots and flames, and cover whoever is behind', () => {
    const { w, pilot, foe } = guard(true), behind = add(w, 'trooper', vec(0, 0, -14)), act = verbs(w, pilot);
    const hits = act.ray(vec(0, 1), vec(0, 0, -1), { range: 50, pierce: 5 });
    expect(hits).toMatchObject([{ target: null, shield: { id: foe.id }, part: 'shield' }]);
    expect(act.cone(vec(0, 1), vec(0, 0, -1), { range: 12, angle: 0.5, amount: 5 })).toEqual([]);
    expect(shielded(w, foe, vec(0, 1, -20))).toBe(false);
    foe.volumes = foe.volumes.filter((v) => v.part !== 'shield');
    expect(act.ray(vec(0, 1), vec(0, 0, -1), { range: 50, pierce: 5 }).map((h) => h.target)).toEqual([foe, behind]);
  });
  it('do not stop a stomp', () => {
    const { w, pilot, foe } = guard(true);
    verbs(w, pilot).burst(vec(0, 0, -7), 5, 40);
    settle(w);
    expect(lost(foe)).toBe(40);
  });
  it('tell a shot which part it met', () => {
    const { w, pilot } = guard(true), met: unknown[] = [];
    verbs(w, pilot).shoot(vec(0, 1), vec(0, 0, -1), { speed: 60, land: (target, _at, _weak, on) => met.push(target, on) });
    run(w, 0.5);
    expect(met).toEqual([null, 'shield']);
  });
});

describe('deflecting', () => {
  it('sends a projectile back as your own, for as long as it lasts', () => {
    for (const late of [false, true]) {
      const { w } = scene(), mine = add(w, 'titan', vec(), 900), foe = add(w, 'titan', vec(0, 0, -20), 900);
      takeTitan(w, mine);
      const act = verbs(w, mine, 'duelist');
      act.deflect({ seconds: late ? 0.1 : 1, land: (t) => { if (t) act.hit(t, 33, { proc: 0 }); } });
      verbs(w, foe).shoot(vec(0, 3, -16), vec(0, 0, 1), { speed: 40, land: (t) => { if (t) verbs(w, foe).hit(t, 50); } });
      run(w, 1.5);
      expect([lost(mine), +(lost(foe) / (1 + TUNING.chainBonus)).toFixed(6)]).toEqual(late ? [50, 0] : [0, 33]);
    }
  });
  it('stops instant shots too', () => {
    const { w, pilot } = scene(), foe = add(w, 'titan', vec(0, 0, -20), 900);
    verbs(w, foe).deflect({ seconds: 1, land() {} });
    expect(verbs(w, pilot).ray(vec(0, 3), vec(0, 0, -1), { range: 50 })[0].target).toBe(null);
  });
});

describe('an ult being wound up', () => {
  const slow = (extra: Partial<UltDef> = {}): UltDef => ({ radius: 14, windup: () => 3, strike(u) { u.do.burst(u.at, u.radius, 500); }, ...extra });
  const strikes = (w: World) => drain(w).filter((e) => e.t === 'ult').length;

  it('goes off even if the titan is doomed meanwhile, however short its fuse', () => {
    const { w, me } = scene();
    give(me, up('short', { stats: () => ({ 'titan.doomTime': { mul: 0.25 } }) }));
    const t = add(w, 'titan', vec(), 900), foe = add(w, 'titan', vec(30), 900);
    takeTitan(w, t);
    let finished = 0;
    castUlt(w, t, slow(), () => { finished++; leaveTitan(w, t); destroy(w, t, me); });
    strike(w, foe.holder, t, 5000);
    run(w, 2.9);
    expect([t.alive, t.hp]).toEqual([true, 0]);
    run(w, 0.2);
    expect([finished, strikes(w), t.alive]).toEqual([1, 1, false]);
  });
  it('is cancelled when its titan is destroyed, and leaves the next titan alone', () => {
    const { w, me } = scene('icebreaker.encore'), a = add(w, 'titan', vec(), 900), b = add(w, 'titan', vec(20), 900);
    takeTitan(w, a);
    castUlt(w, a, slow(), () => leaveTitan(w, a));
    run(w, 1);
    leaveTitan(w, a); destroy(w, a, me); takeTitan(w, b);
    leaveTitan(w, a);                                        // a late caller cannot throw you out of another one
    run(w, 4);
    expect([me.body, strikes(w)]).toEqual([b, 0]);
  });
  it('stays cancelled if you climb out and take the same titan again', () => {
    const { w } = scene(), t = add(w, 'titan', vec(), 900);
    takeTitan(w, t);
    castUlt(w, t, slow(), () => leaveTitan(w, t));
    run(w, 1);
    leaveTitan(w, t); takeTitan(w, t);
    run(w, 4);
    expect([strikes(w), w.player.pilot.seat]).toEqual([0, t]);
  });
  it('is cancelled when the titan is stolen, and the titan can still blow up', () => {
    const { w } = scene(), t = add(w, 'titan', vec(), 900);
    castUlt(w, t, slow(), () => {});
    takeTitan(w, t);
    strike(w, add(w, 'titan', vec(30), 900).holder, t, 5000);
    run(w, TUNING.doomSeconds + 0.1);
    expect([strikes(w), t.alive]).toEqual([0, false]);
  });
  it('dies with its boss, whether winding up, between strikes or raining down', () => {
    const rain = slow({ windup: () => 0.5, strike(u) { for (let i = 0; i < 10; i++) u.do.after(0.2 * i, () => u.do.burst(u.at, u.radius, 10)); } });
    for (const [ult, killAt, hits] of [[slow(), 1, 0], [slow({ windup: () => 0.1 }), 0.4, 1], [rain, 0.8, 2]] as const) {
      const { w, me, pilot } = scene(), boss = add(w, 'boss', vec(8), 100);
      pilot.hp = pilot.maxHp = 1e4;
      boss.fitted.push(own(Content.upgrades.get('icebreaker.encore')));
      castUlt(w, boss, ult, () => {});
      run(w, killAt);
      strike(w, me, boss, 999);
      run(w, 5);
      expect(boss.alive).toBe(false);
      expect(drain(w).filter((e) => e.t === 'hit' && e.target === pilot.id)).toHaveLength(hits);
    }
  });
});

describe('cores', () => {
  it('see the survivors of an ult that hits at once and of one that takes seconds', () => {
    const freeze = up('freeze', { on: { damaged(c, ev) { if (ev.action === 'ult' && ev.target.alive) c.do.apply(ev.target, 'frozen', { seconds: 9 }); } } });
    for (const over of [1, 5]) {
      const { w, me } = scene(), mobs = [...row(w, 3, 500), ...[1, 2].map((z) => add(w, 'trooper', vec(5, 0, z), 50))], t = add(w, 'titan', vec(), 900);
      give(me, freeze);
      takeTitan(w, t);
      castUlt(w, t, { radius: 20, strike(u) { for (let i = 0; i < over; i++) u.do.after(0.1 * i, () => u.do.burst(u.at, u.radius, 100 / over)); } }, () => leaveTitan(w, t));
      run(w, 1);
      expect(mobs.map((m) => m.alive && m.status.has('frozen'))).toEqual([true, true, true, false, false]);
    }
    const { w, me } = scene(), [mob] = row(w, 1);
    give(me, freeze);
    strike(w, me, mob, 10, { action: 'gun' }); settle(w);
    expect(mob.status.has('frozen')).toBe(false);
  });
});

describe('boss arms', () => {
  const arm = up('test.arm', part({
    boss: 'icebreaker', slot: 'arm', name: '', text: '', values: { damage: per(10, 5) }, state: () => ({ fired: 0 }),
    weapon: {
      trigger: 'auto', rate: 1, damage: 1, proc: 1,
      fire({ do: act, muzzle, aim, v, state }) {
        state.fired++;
        act.buff('move.speed', { mul: 1.5, seconds: 5 });
        for (const h of act.ray(muzzle, aim, { range: 50 })) if (h.target) act.hit(h.target, v.damage, { proc: 1 });
      },
    },
    on: { hit(c, ev) { c.do.hit(ev.target, 1000); } },
  }) as UpgradeDef);
  it('fire with their own level, memory and buffs, and never set themselves off', () => {
    for (const level of [1, 5]) {
      const { w, me } = scene(), t = add(w, 'titan', vec(), 900), foe = add(w, 'boss', vec(0, 0, -20), 9000);
      for (let i = 0; i < level; i++) give(me, arm);
      takeTitan(w, t);
      const mounted = arms(t);
      expect(mounted).toHaveLength(1);                        // a repeat levels it up; it does not mount twice
      stepWeapon(w, t, newWeapon(arm.id), (arm as PartDef).weapon, true, { arm: mounted[0] });
      settle(w);
      expect(lost(foe)).toBeCloseTo((10 + 5 * (level - 1)) * (1 + TUNING.chainBonus), 6);
      expect([mounted[0].state.fired, me.buffs.length]).toEqual([1, 1]);
    }
  });
  it('a level 2 harpoon brings two titans', () => {
    for (const level of [1, 2]) {
      const { w } = scene(['icebreaker.harpoon', level]), t = add(w, 'titan', vec(), 900);
      const foes = [add(w, 'titan', vec(18), 900), add(w, 'titan', vec(28), 900)];
      takeTitan(w, t);
      const [mounted] = arms(t);
      fireWeapon(w, t, mounted.def.id, (mounted.def as PartDef).weapon, { aim: vec(1), arm: mounted });
      run(w, 2);
      expect(foes.map((f) => f.pos.x < 10)).toEqual([true, level === 2]);
    }
  });
});

describe('a build with everything', () => {
  it('each link halves proc, so a chain of on-hit effects dies out', () => {
    const { w, me } = scene(), procs: number[] = [], [mob] = row(w, 1, 1e6);
    for (let i = 0; i < 5; i++) give(me, up(`echo${i}`, { on: { hit(c, ev) { procs.push(ev.proc); c.do.hit(ev.target, 1); } } }));
    strike(w, me, mob, 1); settle(w);
    expect([...new Set(procs)]).toEqual([1, 0.5, 0.25]);
    expect(lost(mob)).toBe(1 + 5 + 5 * 4 + 5 * 4 * 3);
  });
  it('never loses a blow or a direct answer, and one tick stays bounded', () => {
    const { w, me } = scene(), mobs = Array.from({ length: 40 }, (_, i) => add(w, 'trooper', vec(4 + (i % 8) * 2, 0, Math.floor(i / 8) * 2), 300));
    let direct = 0;
    for (let i = 0; i < 5; i++) give(me, up(`burst${i}`, { on: { hit(c, ev) { c.do.burst(ev.at, 6, 0.01, { proc: 1 }); } } }));
    for (let i = 0; i < 4; i++) give(me, up(`link${i}`, { on: { damaged(c, ev) { for (const t of c.find.near(ev.at, 20, 8)) c.do.hit(t, 0.01, { proc: 0 }); } } }));
    for (let i = 0; i < 3; i++) give(me, up(`kill${i}`, { on: { kill(c, ev) { c.do.burst(ev.at, 8, 60); } } }));
    // Last in the build, and it hears the last blow of the tick.
    give(me, up('counter', { on: { hit(_, ev) { if (!ev.cause) direct++; } } }));
    for (const m of mobs) strike(w, me, m, 100, { action: 'gun' });
    settle(w);
    expect(w.muted).toBeGreaterThan(0);
    expect(direct).toBe(40);
    for (const m of mobs) expect(lost(m)).toBeGreaterThanOrEqual(100);
    // Direct facts, then the budget, times the most bodies one answer may touch, times a blow and its three facts.
    expect(w.peak).toBeLessThan((40 * 13 + LIMITS.answers + 13) * LIMITS.targets * 4);
    console.log(`overloaded tick: ${w.peak} blows and facts, ${w.muted} unanswered`);
  });
});

describe('fire rate', () => {
  it('speeds up a flamethrower like anything else', () => {
    const pulses = (mul: number) => {
      const { w, me } = scene(), t = add(w, 'titan', vec(), 900), s = newWeapon('furnace');
      give(me, up('rate', { stats: () => ({ 'titan.fireRate': { mul } }) }));
      takeTitan(w, t);
      let n = 0;
      const flames: WeaponDef = { trigger: 'auto', rate: 10, damage: 4, proc: 0.2, fire({ do: act, muzzle, aim, damage, proc }) { n++; act.cone(muzzle, aim, { range: 14, angle: 0.4, amount: damage, proc }); } };
      for (let i = 0; i < 120; i++) { stepWeapon(w, t, s, flames, true); run(w, 1 / 60); }
      return n;
    };
    expect([pulses(1), pulses(3)]).toEqual([20, 60]);
  });
});

describe('a titan changing hands', () => {
  it('Cold Feet: stealing a frozen titan after landing carries the chain on', () => {
    for (const [ups, frozen, chain] of [[['cold-feet'], true, 4], [['cold-feet'], false, 1], [[], true, 1]] as const) {
      const { w, me } = scene(...ups), t = add(w, 'titan', vec(), 900);
      me.chain = 3;
      landed(w, vec(-50));
      expect(me.chain).toBe(0);
      if (frozen) applyStatus(w, me, t, 'frozen');
      takeTitan(w, t);
      expect([me.chain, me.lostChain]).toEqual([chain, 0]);
    }
  });
  it('tells `steal` what the titan had, and tells the view it lost it', () => {
    const { w, me } = scene(), t = add(w, 'titan', vec(), 900), had: unknown[] = [];
    give(me, up('ears', { on: { steal(_, ev) { had.push(...ev.had); } } }));
    applyStatus(w, me, t, 'frozen');
    applyStatus(w, me, t, 'burning');
    takeTitan(w, t); settle(w);
    expect(had).toEqual(['frozen', 'burning']);
    expect(drain(w).filter((e) => e.t === 'status' && !e.on)).toHaveLength(2);
    expect(t.status.size).toBe(0);
  });
  it('an abandoned titan has no driver and none of your build', () => {
    const { w, me } = scene(), t = add(w, 'titan', vec(), 900), next = add(w, 'titan', vec(20), 900), foe = add(w, 'titan', vec(40), 900);
    let hurt = 0;
    give(me, up('ears', { on: { hurt() { hurt++; } } }));
    takeTitan(w, t);
    Object.assign(t.intent, { fire: true, moveX: 1 });
    leaveTitan(w, t);
    expect([t.holder.body, t.holder.isPlayer, t.intent.fire, t.intent.moveX]).toEqual([t, false, false, 0]);
    takeTitan(w, next);
    applyStatus(w, foe.holder, next, 'melted');
    strike(w, foe.holder, t, 100); settle(w);
    expect([lost(t), hurt]).toEqual([100, 0]);
    strike(w, foe.holder, next, 100); settle(w);
    expect([lost(next), hurt]).toEqual([125, 1]);
  });
  it('ends what the old driver had running, and keeps what is bolted on', () => {
    const { w, pilot } = scene(), t = add(w, 'titan', vec(), 900), bolted = own(up('elite', {}));
    t.fitted.push(bolted);
    const act = verbs(w, t);
    act.zone(t, { radius: 8, seconds: 10, inside: (them) => { for (const x of them) act.hit(x, 20); } });
    act.after(0.5, () => act.burst(vec(), 8, 50));
    act.apply(pilot, 'burning');
    act.shoot(vec(0, 30), vec(0, -1), { speed: 10, land: (x) => { if (x) act.hit(x, 50); } });
    takeTitan(w, t);
    run(w, 4);
    expect([lost(t), lost(pilot), t.fitted[0]]).toEqual([0, 0, bolted]);
  });
});
