import { describe, expect, it } from 'vitest';
import { destroy, strike } from '../../src/game/core/damage';
import { boon, per } from '../../src/game/core/define';
import { newWeapon, stepWeapon } from '../../src/game/core/firing';
import { hashWorld } from '../../src/game/core/hash';
import { landed, leaveTitan, takeTitan } from '../../src/game/core/holder';
import { Content } from '../../src/game/core/registry';
import { stat } from '../../src/game/core/stats';
import { applyStatus } from '../../src/game/core/status';
import { stepWorld } from '../../src/game/core/step';
import { causedBy, give, own, tell } from '../../src/game/core/triggers';
import { TUNING } from '../../src/game/core/tuning';
import type { Actor, Holder, PartDef, UpgradeDef, WeaponDef } from '../../src/game/core/types';
import { dist, vec } from '../../src/game/core/vec';
import { arms, castUlt, fireWeapon } from '../../src/game/core/use';
import { STATS, type StatId } from '../../src/game/core/vocab';
import { drain, type World } from '../../src/game/core/world';
import { NO_INPUT } from '../../src/game/input';
import { Rng } from '../../src/game/random';
import { add, lost, row, run, scene, settle } from './scene';

const shootAt = (w: World, me: Holder, target: Parameters<typeof strike>[2], amount = 20) => {
  strike(w, me, target, amount, { action: 'gun' });
  settle(w);
};

describe('Party Line (gun.shock)', () => {
  it('arcs once to the next enemy, for a share of the shot', () => {
    const { w, me } = scene('gun.shock');
    const mobs = row(w, 4);
    shootAt(w, me, mobs[0]);
    expect(mobs.map(lost)).toEqual([20, 8, 0, 0]);
    expect(mobs[1].status.has('shocked')).toBe(true);
    expect(drain(w).filter((e) => e.t === 'arc')).toHaveLength(1);
  });

  it('a repeat levels up the same copy instead of adding a second', () => {
    const { w, me } = scene('gun.shock');
    const first = me.owned[0];
    give(me, Content.upgrades.get('gun.shock'));
    expect(me.owned).toEqual([first]);
    expect(first).toMatchObject({ level: 2, v: { jumps: 2, share: 0.5 } });
    const mobs = row(w, 4);
    shootAt(w, me, mobs[0]);
    expect(mobs.map(lost)).toEqual([20, 10, 10, 0]);
  });

  it('stops growing at its cap', () => {
    const { me } = scene(['gun.shock', 50]);
    expect(me.owned[0].v).toEqual({ jumps: 5, share: 0.8 });
  });

  it('stacks with Pilot Light: the arc ignites whoever it reaches', () => {
    const { w, me } = scene('gun.shock', 'gun.fire');
    const mobs = row(w, 3);
    shootAt(w, me, mobs[0]);
    expect(mobs.map((m) => m.status.has('burning'))).toEqual([true, true, false]);
  });

  it('counts the steal chain bonus once, not once per jump', () => {
    const { w, me } = scene('gun.shock');
    const mobs = row(w, 2);
    me.chain = 5;
    shootAt(w, me, mobs[0]);
    expect(mobs.map(lost)).toEqual([30, 12]);
  });
});

describe('Live Wire (magnet.shock)', () => {
  it('hurts every other pulled enemy, once each', () => {
    const { w, me } = scene('magnet.shock');
    const mobs = row(w, 5);
    for (const m of mobs.slice(0, 4)) applyStatus(w, me, m, 'pulled');
    shootAt(w, me, mobs[0], 40);
    expect(mobs.map(lost)).toEqual([40, 20, 20, 20, 0]);
  });

  it('shares one blast out instead of multiplying it by everyone it struck', () => {
    const { w, me } = scene('magnet.shock');
    const mobs = row(w, 4);
    for (const m of mobs) applyStatus(w, me, m, 'pulled');
    for (const m of mobs) strike(w, me, m, 40, { spread: 4 });
    settle(w);
    // 40 direct, plus a quarter of 50% from each of the other three.
    expect(mobs.map(lost)).toEqual([55, 55, 55, 55]);
  });

  it('works with damage over time', () => {
    const { w, me } = scene('magnet.shock');
    const mobs = row(w, 2);
    for (const m of mobs) applyStatus(w, me, m, 'pulled');
    applyStatus(w, me, mobs[0], 'burning');
    run(w, 1);
    expect(lost(mobs[1])).toBeGreaterThan(0);
  });
});

describe('loop protection', () => {
  const echo = (name: 'gun' | 'move') =>
    boon(name, 'shock', { name: 'Echo', text: '', values: {}, on: { hit(c, ev) { c.do.hit(ev.target, 1, { proc: 1 }); } } }) as UpgradeDef;

  it('an upgrade cannot answer itself', () => {
    const { w, me } = scene();
    const [mob] = row(w, 1);
    give(me, echo('gun'));
    shootAt(w, me, mob, 10);
    expect(lost(mob)).toBe(11);
  });

  it('two that answer each other stop after each has gone once', () => {
    const { w, me } = scene();
    const [mob] = row(w, 1);
    give(me, echo('gun')); give(me, echo('move'));
    shootAt(w, me, mob, 10);
    // The shot, A and B from it, then B from A and A from B.
    expect(lost(mob)).toBe(14);
    expect(w.muted).toBe(0);
  });

  it('remembers through fires, projectiles and delays', () => {
    const { w, me } = scene();
    const [mob] = row(w, 1, 10000);
    let answers = 0;
    const later = boon('gun', 'fire', {
      name: '', text: '', values: {},
      on: {
        hit(c, ev) {
          answers++;
          c.do.after(0.1, () => c.do.zone(ev.target, { radius: 3, seconds: 0.5, inside: (them) => c.do.shoot(vec(5, 5, 0), vec(0, -1, 0), { speed: 40, land: (t) => t && c.do.hit(them[0], 1, { proc: 1 }) }) }));
        },
      },
    }) as UpgradeDef;
    give(me, later);
    shootAt(w, me, mob, 10);
    run(w, 2);
    expect(lost(mob)).toBeGreaterThan(10);
    expect(answers).toBe(1);
  });

  it('a burn keeps the cause that lit it', () => {
    const { w, me } = scene('gun.fire');
    const [mob] = row(w, 1);
    shootAt(w, me, mob);
    expect(causedBy(mob.status.get('burning').cause, me.owned[0])).toBe(true);
  });

  it('an upgrade still counts as itself after levelling up', () => {
    const { w, me } = scene();
    const [mob] = row(w, 1);
    const def = echo('gun'), up = give(me, def);
    strike(w, me, mob, 10, { cause: { up, parent: null, depth: 1 } });
    give(me, def);
    settle(w);
    expect(lost(mob)).toBe(10);
  });
});

describe('Second Heart (icebreaker.encore)', () => {
  const ult = (...ups: string[]) => {
    const { w, me } = scene(...ups);
    const titan = add(w, 'titan', vec(0, 0, 0), 900), boss = add(w, 'boss', vec(14, 0, 0), 9000);
    takeTitan(w, titan);
    me.chain = 0;                                      // landing between two strikes would change the bonus
    let finished = 0;
    castUlt(w, titan, Content.titans.get('minigun').ult, () => { finished++; leaveTitan(w, titan); destroy(w, titan, me); });
    run(w, 2);
    return { w, me, titan, finished, strikes: drain(w).filter((e) => e.t === 'ult').length, damage: lost(boss) };
  };
  it('strikes twice from the same spot, the second time without the titan', () => {
    const one = ult(), two = ult('icebreaker.encore');
    expect(one).toMatchObject({ strikes: 1, finished: 1 });
    expect(two).toMatchObject({ strikes: 2, finished: 1 });
    expect(two.damage).toBe(one.damage * 2);
    expect(two.titan.alive).toBe(false);
    expect(two.me.body).toBe(two.w.player.pilot);
  });
  it('works for a boss that carries it', () => {
    const { w } = scene();
    const boss = add(w, 'boss', vec(10, 0, 0), 9000);
    boss.fitted.push(own(Content.upgrades.get('icebreaker.encore')));
    castUlt(w, boss, Content.bosses.get('icebreaker').ult, () => {});
    run(w, 2);
    expect(100 - w.player.pilot.hp).toBe(100);
    expect(drain(w).filter((e) => e.t === 'ult')).toHaveLength(2);
  });
});

describe('Harpoon Arm (icebreaker.harpoon)', () => {
  const [id, weapon] = ['icebreaker.harpoon', Content.parts.get('icebreaker.harpoon').weapon];
  it('drags an enemy titan to the player', () => {
    const { w } = scene(id);
    const mine = add(w, 'titan', vec(0), 900), foe = add(w, 'titan', vec(30), 900);
    expect(arms(w.player.pilot)).toEqual([]);
    takeTitan(w, mine);
    expect(arms(mine).map((a) => a.def.id)).toEqual([id]);
    fireWeapon(w, mine, id, weapon, { aim: vec(1), arm: arms(mine)[0] });
    run(w, 2);
    expect(mine.pos.x).toBe(0);
    expect(dist(foe.pos, mine.pos)).toBeCloseTo(7, 0);
    expect(foe.hp).toBeLessThan(900);
    expect(foe.tow).toBe(null);
  });
  it('drags the player to a boss, whether the boss fires it or the player does', () => {
    for (const bossFires of [true, false]) {
      const { w } = scene(...(bossFires ? [] : [id]));
      const mine = add(w, 'titan', vec(0), 900), boss = add(w, 'boss', vec(35), 9000);
      takeTitan(w, mine);
      if (bossFires) {
        boss.fitted.push(own(Content.upgrades.get(id)));
        expect(arms(boss).map((a) => a.def.id)).toEqual([id]);
      }
      const by = bossFires ? boss : mine;
      fireWeapon(w, by, id, weapon, { aim: vec(bossFires ? -1 : 1, bossFires ? -0.1 : 0), arm: arms(by)[0] });
      run(w, 2);
      expect(boss.pos.x).toBe(35);
      expect(mine.pos.x).toBeGreaterThan(26);
    }
  });
  it('is stopped by a wall', () => {
    const { w } = scene(id);
    const mine = add(w, 'titan', vec(0), 900), foe = add(w, 'titan', vec(30), 900);
    w.solids.add([{ c: vec(15, 5, 0), h: vec(0.5, 5, 10), tag: 'wall' }]);
    takeTitan(w, mine);
    fireWeapon(w, mine, id, weapon, { aim: vec(1), arm: arms(mine)[0] });
    run(w, 2);
    expect([foe.pos.x, foe.hp]).toEqual([30, 900]);
  });
});

describe('damage and statuses', () => {
  it('order of picks never changes a stat, and stacking stays inside its range', () => {
    const { me } = scene();
    const mod = (id: string, m: { add?: number; mul?: number }): UpgradeDef => ({ ...(boon('gun', 'frost', { name: '', text: '', values: {}, stats: () => ({ 'gun.fireRate': m }) }) as UpgradeDef), id });
    const a = own(mod('a', { add: 0.5 })), b = own(mod('b', { mul: 1.2 }));
    me.owned = [a, b];
    const ab = stat(me, 'gun.fireRate');
    me.owned = [b, a];
    expect(stat(me, 'gun.fireRate')).toBeCloseTo(ab, 10);
    expect(ab).toBeCloseTo(1.8, 10);
    me.owned = Array.from({ length: 30 }, () => own(mod('b', { mul: 2 })));
    expect(stat(me, 'gun.fireRate')).toBe(STATS['gun.fireRate'].max);
  });

  it('every stat starts inside its own range', () => {
    const { me } = scene();
    for (const id of Object.keys(STATS) as StatId[]) if (id === 'health.most') expect(stat(me, id, 100)).toBe(100); else expect(stat(me, id, id === 'health.regen' ? 0 : 1), id).toBe(id === 'health.regen' ? 0 : 1);
  });

  it('an enemy titan mostly staggers under pilot guns, then kneels', () => {
    const { w, me } = scene();
    const t = add(w, 'titan', vec(10), 800);
    shootAt(w, me, t, 100);
    expect(lost(t)).toBe(100 * TUNING.pilotVsHull);
    shootAt(w, me, t, 300);
    expect(t.kneelUntil).toBeGreaterThan(w.tick);
  });

  it('a titan with no hull left stands for a while, then blows and credits whoever broke it', () => {
    const { w, me } = scene();
    const t = add(w, 'titan', vec(10), 800);
    strike(w, me, t, 900); settle(w);
    expect([t.alive, t.hp]).toEqual([true, 0]);
    run(w, TUNING.doomSeconds + 0.1);
    expect(t.alive).toBe(false);
    expect(drain(w).find((e) => e.t === 'died')).toMatchObject({ target: t.id, by: me.body.id });
  });

  it('nobody can keep a boss frozen', () => {
    const { w, me } = scene();
    const boss = add(w, 'boss', vec(10), 9000);
    let frozen = 0;
    for (let i = 0; i < 600; i++) {
      applyStatus(w, me, boss, 'frozen');
      stepWorld(w, NO_INPUT);
      if (boss.status.has('frozen')) frozen++;
    }
    expect(frozen).toBeGreaterThan(0);
    expect(frozen / 600).toBeLessThan(0.2);
  });

  it('wearing a soldier down makes it stagger: the rest of the burst spares it, a heavy blow or a titan does not', () => {
    const { w, me } = scene(), [burst, heavy, late] = row(w, 3, 30), at = (t: Actor, n: number) => { strike(w, me, t, n, { action: 'gun' }); settle(w); };
    at(heavy, 60);
    expect(heavy.alive).toBe(false);
    for (const t of [burst, late]) { at(t, 22); expect(t.dazedUntil).toBeGreaterThan(w.tick); }
    w.tick += 6;
    at(burst, 22);
    expect([burst.alive, burst.hp]).toEqual([true, 1]);
    w.tick += 60;
    at(late, 22);
    expect(late.alive).toBe(false);
    expect(drain(w).filter((e) => e.t === 'dazed')).toHaveLength(2);
  });

  it('stealing raises the chain and thaws the titan; landing ends it unless Cold Feet applies', () => {
    const { w, me } = scene('cold-feet');
    const t = add(w, 'titan', vec(0), 900), [mob] = row(w, 1);
    applyStatus(w, me, t, 'frozen');
    takeTitan(w, t);
    expect([me.chain, me.body, t.status.size]).toEqual([1, t, 0]);
    leaveTitan(w, t);
    applyStatus(w, me, mob, 'frozen');
    landed(w, vec(4)); expect(me.chain).toBe(1);
    landed(w, vec(-20)); expect(me.chain).toBe(0);
  });

  it('an upgrade bolted to a titan works for whoever drives it and stays behind', () => {
    const { w, me } = scene();
    const t = add(w, 'titan', vec(0), 900);
    t.fitted.push(own(boon('titan', 'fire', { name: '', text: '', values: { by: per(2) }, stats: (v) => ({ 'titan.fireRate': { mul: v.by } }) }) as UpgradeDef));
    takeTitan(w, t);
    expect(stat(me, 'titan.fireRate')).toBe(2);
    leaveTitan(w, t);
    expect(stat(me, 'titan.fireRate')).toBe(1);
  });
});

describe('firing', () => {
  const shots = (def: Partial<WeaponDef>, seconds: number, held: (i: number) => boolean = () => true) => {
    const { w, pilot } = scene(), s = newWeapon('test', def.mag), fired: number[] = [];
    const weapon: WeaponDef = { trigger: 'auto', rate: 13, damage: 1, proc: 1, fire: (u) => { fired.push(u.charge); }, ...def };
    for (let i = 0; i < seconds * 60; i++) { stepWeapon(w, pilot, s, weapon, held(i)); stepWorld(w, NO_INPUT); }
    return { fired, last: drain(w).filter((e) => e.t === 'fired' && e.lastInMag).length };
  };
  it('keeps its rate, empties and reloads, overheats, and charges', () => {
    expect(shots({}, 10).fired.length).toBeCloseTo(130, -1);
    expect(Math.abs(shots({}, 10).fired.length - 130)).toBeLessThanOrEqual(1);
    expect(shots({ rate: 10, mag: 5, reload: 1 }, 1.4)).toMatchObject({ fired: { length: 5 }, last: 1 });
    expect(shots({ rate: 10, heat: 0.25 }, 1.5).fired).toHaveLength(4);
    expect(shots({ trigger: 'charge', rate: 1 }, 2, (i) => i < 30).fired.map((c) => +c.toFixed(2))).toEqual([0.5]);
  });
});

describe('determinism', () => {
  /** A scripted brawl with a random build. Returns the hash of every tick if asked to. */
  const brawl = (seed: number, hashing = true) => {
    const r = new Rng(seed, 'test'), { w, me, pilot } = scene();
    w.rng.combat = new Rng(seed, 'combat');
    pilot.hp = pilot.maxHp = 1e6;
    for (const def of Content.upgrades.all) if (r.next() < 0.7) give(me, def, 1 + r.int(5));
    const mobs = Array.from({ length: 14 }, (_, i) => add(w, 'trooper', vec(4 + (i % 5) * 3, 0, Math.floor(i / 5) * 3 - 3), 1e6));
    const titan = add(w, 'titan', vec(0, 0, 12), 1e6);
    const gun = Content.weapons.get('nailgun'), hashes: number[] = [];
    for (let i = 0; i < 240; i++) {
      const t = r.pick(mobs), at = t.pos, aim = vec(at.x - me.body.pos.x, at.y + 1 - me.body.pos.y - me.body.eye, at.z - me.body.pos.z);
      if (i % 4 === 0) fireWeapon(w, me.body, 'nailgun', gun, { aim });
      if (i % 25 === 0) for (const m of mobs) applyStatus(w, me, m, 'pulled');
      if (i === 60) takeTitan(w, titan);
      if (i > 60 && i % 20 === 0) for (const arm of arms(titan)) fireWeapon(w, titan, arm.def.id, (arm.def as PartDef).weapon, { aim, arm });
      if (i === 120) castUlt(w, titan, Content.titans.get('minigun').ult, () => leaveTitan(w, titan));
      if (i % 30 === 0) {
        tell(w, me, 'stomp', { at, radius: 5, struck: mobs }); tell(w, me, 'land', { at, speed: 12 });
        tell(w, me, 'step', { at, mode: 'slide' }); tell(w, me, 'eject', { at, fuse: 1 }); tell(w, me, 'crash', { at, radius: 9, struck: mobs });
        tell(w, me, 'dash', { from: at, to: vec(), passed: mobs.slice(0, 4) }); tell(w, me, 'grapple', { target: titan, at });
      }
      stepWorld(w, NO_INPUT);
      if (hashing) hashes.push(hashWorld(w));
      w.events.length = 0;
    }
    return { hashes, w };
  };

  it('the same seed gives the same world on every tick, and another seed does not', () => {
    const a = brawl(42).hashes;
    expect(brawl(42).hashes).toEqual(a);
    expect(brawl(43).hashes[239]).not.toBe(a[239]);
  });

  // 200 seeds in groups, so a busy machine cannot run one long test out of time.
  it.each(Array.from({ length: 10 }, (_, i) => i * 20 + 1))('random builds %i and the next 19 never run away or break a number', (first) => {
    for (let seed = first; seed < first + 20; seed++) {
      const { w } = brawl(seed, false);
      expect(w.peak, `seed ${seed}`).toBeLessThan(3500);
      for (const a of w.actors) expect(Number.isFinite(a.hp + a.pos.x + a.pos.y + a.pos.z), `seed ${seed}`).toBe(true);
    }
  });

  it('random streams are independent and repeatable', () => {
    const take = (r: Rng) => Array.from({ length: 5 }, () => r.next());
    expect(take(new Rng(9, 'run'))).toEqual(take(new Rng(9, 'run')));
    expect(take(new Rng(9, 'run'))).not.toEqual(take(new Rng(9, 'combat')));
    expect(new Rng(9, 'run').sample([1, 2, 3, 4], 9).sort()).toEqual([1, 2, 3, 4]);
    expect(new Rng(9, 'run').sample(['never', 'always'], 1, (t) => (t === 'never' ? 0 : 1))).toEqual(['always']);
  });
});
