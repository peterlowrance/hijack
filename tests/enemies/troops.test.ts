// What each enemy makes you do, and whether you can see it coming.
import { describe, expect, it } from 'vitest';
import { takeTitan } from '../../src/game/core/holder';
import { strike } from '../../src/game/core/damage';
import { applyStatus } from '../../src/game/core/status';
import type { Actor } from '../../src/game/core/types';
import { fireWeapon } from '../../src/game/core/use';
import { norm, sub, vec } from '../../src/game/core/vec';
import { Verbs } from '../../src/game/core/verbs';
import type { EnemyId } from '../../src/game/core/vocab';
import { drain, type World } from '../../src/game/core/world';
import { Content } from '../../src/game/core/registry';
import { hashWorld } from '../../src/game/core/hash';
import { board, box, circling, deploy, run, tick, until, yard } from './scene';

const lost = (a: Actor): number => a.maxHp - a.hp;
const IDS: EnemyId[] = ['grunt', 'shield', 'climber', 'rocket', 'drone', 'sniper', 'engineer', 'jetpack', 'harpooner'];
const place = (id: EnemyId, z = -16) => vec(0, id === 'drone' ? 4 : 0, z);
const mine = (w: World) => new Verbs(w, w.player.holder, { cause: null, action: 'gun', element: null, source: null });

describe('every enemy', () => {
  it('shows its attack at least 0.4 s before it can hurt, on foot and in a titan', () => {
    for (const id of IDS) for (const titan of [false, true]) {
      const { w } = yard([], { hp: 1e5 }), a = deploy(w, id, place(id, -20));
      if (titan) board(w, vec(), 1e5);
      let warned = -Infinity, hits = 0;
      for (let i = 0; i < 60 * 25; i++) {
        tick(w);
        for (const e of drain(w)) {
          if (e.t === 'warn' && e.who === a.id) warned = w.tick;
          if (e.t === 'fired' && e.by === a.id) {
            hits++;
            expect(w.tick - warned, `${id} fired without a warning`).toBeGreaterThanOrEqual(23);
          }
        }
      }
      expect(hits, `${id} never attacked ${titan ? 'a titan' : 'the pilot'}`).toBeGreaterThan(1);
      expect(lost(w.player.holder.body), id).toBeGreaterThan(0);
    }
  });
  it('stands down once the pilot is dead', () => {
    const { w, pilot } = yard(), all = IDS.map((id, i) => deploy(w, id, vec(i * 3 - 8, id === 'drone' ? 4 : 0, -14)));
    until(w, 40, () => !pilot.alive);
    expect(pilot.alive).toBe(false);
    run(w, 2);
    drain(w);
    run(w, 3);
    expect(drain(w).filter((e) => e.t === 'fired' || e.t === 'warn')).toEqual([]);
    expect(all.every((a) => a.act.id === 'idle')).toBe(true);
  });
  it('does nothing while frozen, and drops its attack', () => {
    for (const id of IDS) {
      const { w } = yard([], { hp: 1e5 }), a = deploy(w, id, place(id, -14));
      until(w, 20, () => a.troop.warnUntil > 0);
      applyStatus(w, w.player.holder, a, 'frozen');
      const { x, z } = a.pos;
      tick(w);
      drain(w);
      run(w, 2);
      // A drone keeps its speed as it drops.
      expect(Math.hypot(a.pos.x - x, a.pos.z - z), id).toBeLessThan(id === 'drone' ? 6 : 2.6);
      expect(drain(w).filter((e) => e.t === 'fired'), id).toEqual([]);
      if (id === 'drone') expect(a.pos.y).toBeLessThan(0.2);
    }
  });
  it('plays out the same for the same seed', () => {
    const play = () => {
      const { w } = yard([box(6, -8, 6, 3, 2)], { hp: 1e5, seed: 11 });
      for (let i = 0; i < 18; i++) deploy(w, IDS[i % 7], vec((i % 6) * 4 - 10, i % 6 === 4 ? 4 : 0, -18 - i));
      run(w, 12, circling(6, 9));
      return hashWorld(w);
    };
    expect(play()).toBe(play());
  });
});

describe('a crowd', () => {
  const forty = (w: World) => Array.from({ length: 40 }, (_, i) => {
    const angle = (i / 40) * Math.PI * 2, r = 18 + (i % 4) * 2;
    return deploy(w, i % 8 === 7 ? 'shield' : 'grunt', vec(Math.cos(angle) * r, 0, Math.sin(angle) * r));
  });
  it('of forty never has more than a few attacking at once', () => {
    const { w } = yard([], { hp: 1e6 }), all = forty(w);
    let most = 0;
    for (let i = 0; i < 60 * 15; i++) {
      tick(w);
      most = Math.max(most, all.filter((a) => ['aim', 'fire', 'windup', 'bash'].includes(a.troop.state)).length);
    }
    expect(most).toBeGreaterThanOrEqual(3);
    expect(most).toBeLessThanOrEqual(5);
  });
  it('of forty gives someone standing still time to react, and someone running time to fight', () => {
    const lasts = (drive?: (w: World) => void) => {
      const { w, pilot } = yard();
      forty(w);
      return until(w, 60, () => !pilot.alive, drive);
    };
    expect(lasts()).toBeGreaterThan(3);
    expect(lasts(circling(7, 10))).toBeGreaterThan(8);
  });
  it('sends part of a squad round the side while the rest keep you busy', () => {
    const { w } = yard([], { hp: 1e6 }), squad = Array.from({ length: 5 }, (_, i) => deploy(w, 'grunt', vec(i * 2 - 4, 0, -36)));
    run(w, 2.5);
    expect(squad.filter((a) => a.troop.flanking)).toHaveLength(2);
    let widest = 0, straight = Infinity;
    run(w, 7, (at) => {
      at.player.holder.body.vel = vec();
      for (const a of squad) {
        const off = Math.abs(Math.atan2(a.pos.x, -a.pos.z));
        if (a.troop.flanking) widest = Math.max(widest, off); else straight = Math.min(straight, off);
      }
    });
    expect(widest).toBeGreaterThan(0.6);
    expect(straight).toBeLessThan(0.4);
  });
});

describe('rifle grunt', () => {
  it('flinches when hurt, which stops its shot', () => {
    const { w, pilot } = yard(), a = deploy(w, 'grunt', vec(0, 0, -14));
    until(w, 10, () => a.troop.state === 'aim');
    mine(w).hit(a, 8);
    tick(w); tick(w); tick(w);
    expect(a.troop.state).toBe('hit');
    expect(a.troop.token).toBe(null);
    run(w, 0.5);
    expect(lost(pilot)).toBe(0);
  });
  it('hides behind something you cannot see through', () => {
    const { w, pilot } = yard([box(-8, -14, 6, 3, 2), box(8, -14, 6, 3, 2)], { hp: 1e5 });
    const all = Array.from({ length: 4 }, (_, i) => deploy(w, 'grunt', vec(i * 4 - 6, 0, -20)));
    let hidden = 0, waits = 0;
    for (let i = 0; i < 60 * 40; i++) {
      tick(w);
      for (const a of all) if (a.troop.state === 'wait' && a.troop.since === w.tick) {
        waits++;
        if (!w.solids.clear({ x: 0, y: 1.65, z: 0 }, { x: a.pos.x, y: a.pos.y + 1, z: a.pos.z })) hidden++;
      }
    }
    expect(pilot.alive).toBe(true);
    expect(waits).toBeGreaterThan(2);
    expect(hidden / waits).toBeGreaterThan(0.7);
  });
  it('misses more when you run than when you stand', () => {
    const hurt = (drive?: (w: World) => void) => {
      const { w, pilot } = yard([], { hp: 1e5 });
      for (let i = 0; i < 6; i++) deploy(w, 'grunt', vec(i * 3 - 8, 0, -18));
      run(w, 25, drive);
      return lost(pilot);
    };
    expect(hurt(circling(6, 10))).toBeLessThan(hurt() * 0.6);
  });
});

describe('shield trooper', () => {
  const shoot = (w: World, a: Actor, from: ReturnType<typeof vec>) => {
    const hits = mine(w).ray(from, { x: a.pos.x - from.x, y: a.pos.y + 1 - from.y, z: a.pos.z - from.z }, { range: 60 });
    return hits[0]?.target === a;
  };
  it('cannot be shot from the front, and can once you run behind it', () => {
    const { w } = yard([], { hp: 1e5 }), a = deploy(w, 'shield', vec(0, 0, -7));
    run(w, 1);
    expect(shoot(w, a, vec(0, 1.6, 0))).toBe(false);
    // Half a circle round it at a pilot's speed.
    let exposed = false;
    run(w, 3, (at) => {
      circling(4, 10, vec(a.pos.x, 0, a.pos.z))(at);
      const { pos } = at.player.pilot;
      exposed ||= shoot(at, a, vec(pos.x, 1.6, pos.z));
    });
    expect(exposed).toBe(true);
  });
  it('drops the shield after swinging it, and knocks you away', () => {
    const { w, pilot } = yard([], { hp: 1e5 }), a = deploy(w, 'shield', vec(0, 0, -4));
    expect(until(w, 10, () => a.troop.state === 'open')).toBeLessThan(6);
    run(w, 0.5);
    expect(a.troop.state).toBe('open');
    expect(shoot(w, a, vec(0, 1.6, 0))).toBe(true);
    expect(drain(w).some((e) => e.t === 'hit' && e.target === pilot.id && e.amount >= 14)).toBe(true);
  });
  it('does not lunge off the edge after somebody', () => {
    const { w, pilot } = yard([], { at: vec(0, 0, 48.6), hp: 1e5 }), a = deploy(w, 'shield', vec(0, 0, 44));
    until(w, 10, () => a.troop.state === 'windup');
    pilot.pos.z = 51;
    run(w, 3);
    expect(a.pos.y).toBeGreaterThan(-0.1);
  });
  it('has its shield knocked aside by enough shots into it, and is pushed back', () => {
    const { w } = yard([], { hp: 1e5 }), a = deploy(w, 'shield', vec(0, 0, -9)), burst = Content.weapons.get('burst');
    run(w, 0.5);
    const from = a.pos.z;
    let pulls = 0;
    for (; pulls < 10 && w.tick >= a.guard.downUntil; pulls++) { fireWeapon(w, w.player.pilot, 'burst', burst, { aim: norm(sub(vec(a.pos.x, a.pos.y + 1, a.pos.z), vec(0, 1.65, 0))) }); run(w, 0.4); }
    expect(pulls).toBe(2);
    expect(drain(w).filter((e) => e.t === 'guardBroken')).toHaveLength(1);
    run(w, 0.4);
    expect(a.pos.z).toBeLessThan(from - 1);
    expect(shoot(w, a, vec(0, 1.6, 0))).toBe(true);
    // And up again after a while, as good as new.
    run(w, 4);
    expect(shoot(w, a, vec(0, 1.6, 0))).toBe(false);
  });
  it('is opened up by freezing it', () => {
    const { w } = yard(), a = deploy(w, 'shield', vec(0, 0, -7));
    run(w, 0.5);
    applyStatus(w, w.player.holder, a, 'frozen');
    run(w, 0.1);
    expect(shoot(w, a, vec(0, 1.6, 0))).toBe(true);
  });
});

describe('climbers', () => {
  const swarm = (w: World, n: number, z = -14) => Array.from({ length: n }, (_, i) => deploy(w, 'climber', vec((i % 5) - 2, 0, z - Math.floor(i / 5))));
  const riding = (w: World) => w.actors.filter((a) => a.troop && a.troop.clingTo !== null).length;
  it('climb your titan, never more than ten, and chew it', () => {
    const { w } = yard(), t = board(w, vec(), 1e5);
    swarm(w, 20);
    let most = 0;
    run(w, 12, () => { most = Math.max(most, riding(w)); });
    expect(most).toBeGreaterThan(6);
    expect(most).toBeLessThanOrEqual(10);
    expect(lost(t)).toBeGreaterThan(100);
  });
  it('fall off when you shake the mouse, but not when you just look around', () => {
    for (const shaking of [false, true]) {
      const { w } = yard(), t = board(w, vec(), 1e5);
      swarm(w, 8);
      until(w, 15, () => riding(w) >= 6);
      const had = riding(w);
      let left = had;
      run(w, 1.2, (at) => {
        t.intent.yaw += (shaking ? 13 : 2.5) / 60 * (Math.floor(at.tick / 15) % 2 ? 1 : -1);
        left = Math.min(left, riding(at));
      });
      if (shaking) expect(left).toBeLessThanOrEqual(1); else expect(left).toBeGreaterThanOrEqual(had);
    }
  });
  it('fall off when you dash, and are scraped off along a wall', () => {
    for (const how of ['dash', 'wall']) {
      const { w } = yard(), t = board(w, vec(), 1e5), all = swarm(w, 8);
      until(w, 15, () => riding(w) >= 6);
      const had = all.filter((a) => a.troop.clingTo !== null);
      if (how === 'dash') t.titan.dashUntil = w.tick + 15;
      else {
        const right = had.filter((a) => a.pos.z < -1.4);
        w.solids.add([box(0, -4, 30, 8, 1)]);
        t.pos.z = -1.9;
        run(w, 0.3);
        expect(right.length).toBeGreaterThan(0);
        expect(right.every((a) => !a.alive)).toBe(true);
        continue;
      }
      run(w, 0.2);
      expect(had.every((a) => a.troop.clingTo === null)).toBe(true);
    }
  });
  it('get off a titan you are no longer in', () => {
    const { w } = yard(), t = board(w, vec(), 1e5);
    swarm(w, 8);
    until(w, 15, () => riding(w) >= 5);
    takeTitan(w, deployTitan(w));
    run(w, 0.1);
    expect(t.id).not.toBe(w.player.holder.body.id);
    expect(riding(w)).toBe(0);
  });
  it('go up a wall to reach a pilot on a roof', () => {
    const { w, pilot } = yard([box(0, 0, 12, 7, 12)], { at: vec(0, 7, 0), hp: 1e5 });
    swarm(w, 4, -22);
    expect(until(w, 20, () => lost(pilot) > 0)).toBeLessThan(15);
  });
  it('jump at someone on foot a few at a time', () => {
    const { w } = yard([], { hp: 1e5 }), all = swarm(w, 20);
    let most = 0;
    run(w, 10, () => { most = Math.max(most, all.filter((a) => a.troop.state === 'leap' || a.troop.state === 'crouch').length); });
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(2);
  });
});
const deployTitan = (w: World): Actor => {
  const back = w.player.holder.body, other = board(w, vec(20, 0, 20));
  expect(other).not.toBe(back);
  return other;
};

describe('rocket trooper', () => {
  it('hurts a titan far more than a rifle does', () => {
    const cost = (id: EnemyId) => {
      const { w } = yard(), t = board(w, vec(), 1e5);
      deploy(w, id, vec(0, 0, -25));
      run(w, 20);
      return lost(t);
    };
    expect(cost('rocket')).toBeGreaterThan(cost('grunt') * 5);
  });
  it('gives up its shot when you break its line of sight, and marks where the shot will land', () => {
    const { w } = yard(), a = deploy(w, 'rocket', vec(0, 0, -22));
    until(w, 15, () => a.troop.state === 'aim');
    tick(w);
    const mark = drain(w).find((e) => e.t === 'warn' && e.who === a.id);
    expect(mark).toMatchObject({ radius: 3 });
    expect(Math.hypot((mark as { at: { x: number } }).at.x, (mark as { at: { z: number } }).at.z)).toBeLessThan(2);
    w.solids.add([box(0, -10, 12, 6, 1)]);
    run(w, 1.5);
    expect(drain(w).filter((e) => e.t === 'fired')).toEqual([]);
  });
});

describe('drone', () => {
  const dives = (drive?: (w: World) => void) => {
    const { w, pilot } = yard([], { hp: 1e5 });
    deploy(w, 'drone', vec(0, 4, -20));
    let stunned = 0, tries = 0;
    for (let i = 0; i < 60 * 40; i++) {
      tick(w, drive);
      for (const a of w.actors) if (a.troop?.since === w.tick) { stunned += +(a.troop.state === 'stunned'); tries += +(a.troop.state === 'dive'); }
    }
    return { hits: lost(pilot) / 16, stunned, tries };
  };
  it('hits you if you stand still, and the floor if you keep moving', () => {
    const still = dives(), moving = dives(circling(6, 10));
    expect(still.tries).toBeGreaterThan(3);
    expect(still.hits / still.tries).toBeGreaterThan(0.8);
    expect(moving.tries).toBeGreaterThan(3);
    expect(moving.hits / moving.tries).toBeLessThan(0.35);
    expect(moving.stunned).toBeGreaterThan(1);
  });
});

describe('sniper', () => {
  it('charges a laser that ends on you, for over a second, and then hurts', () => {
    const { w, pilot } = yard([], { hp: 1e5 }), a = deploy(w, 'sniper', vec(0, 0, -40));
    until(w, 10, () => a.troop.charge > 0);
    const since = w.tick;
    run(w, 1);
    expect(a.troop.charge).toBeGreaterThan(0.4);
    // The beam passes through the pilot: straight down the line from the eye to its end.
    const { laserEnd: end } = a.troop, k = (0 - a.pos.z) / (end.z - a.pos.z);
    expect(Math.abs(a.pos.x + (end.x - a.pos.x) * k)).toBeLessThan(0.5);
    until(w, 5, () => lost(pilot) > 0);
    expect((w.tick - since) / 60).toBeGreaterThan(1.4);
    expect(lost(pilot)).toBe(Content.enemies.get('sniper').weapon.damage);
  });
  it('starts over if you get behind something', () => {
    const { w, pilot } = yard(), a = deploy(w, 'sniper', vec(0, 0, -40));
    until(w, 10, () => a.troop.charge > 0.5);
    w.solids.add([box(0, -6, 10, 6, 1)]);
    run(w, 0.6);
    expect(a.troop.charge).toBe(0);
    run(w, 1);
    expect(lost(pilot)).toBe(0);
  });
  it('misses someone who runs across its laser', () => {
    const { w, pilot } = yard([], { hp: 1e5 });
    deploy(w, 'sniper', vec(0, 0, -40));
    run(w, 30, circling(7, 10));
    expect(lost(pilot)).toBeLessThan(80);
  });
  it('moves somewhere else when you come close', () => {
    const { w } = yard([], { hp: 1e5 }), a = deploy(w, 'sniper', vec(0, 0, -8));
    run(w, 9);
    expect(Math.hypot(a.pos.x, a.pos.z)).toBeGreaterThan(18);
  });
});

describe('infantry and titans', () => {
  it('scatter when your titan comes close, then find their nerve again', () => {
    const { w } = yard(), t = board(w, vec(0, 0, 20), 1e5);
    const all = Array.from({ length: 6 }, (_, i) => deploy(w, 'grunt', vec(i * 2 - 5, 0, -8)));
    run(w, 1.5);
    t.pos.z = 0;
    run(w, 0.3);
    expect(all.filter((a) => a.troop.state === 'panic').length).toBeGreaterThan(4);
    run(w, 1.4);
    for (const a of all) expect(Math.hypot(a.pos.x, a.pos.z)).toBeGreaterThan(11);
    drain(w);
    run(w, 8);
    expect(drain(w).some((e) => e.t === 'fired')).toBe(true);
  });
  it('do not run from someone on foot', () => {
    const { w } = yard([], { hp: 1e5 }), all = Array.from({ length: 6 }, (_, i) => deploy(w, 'grunt', vec(i * 2 - 5, 0, -6)));
    run(w, 4, () => { for (const a of all) expect(a.troop.state).not.toBe('panic'); });
  });
});

describe('being knocked about', () => {
  it('throws soldiers off their feet, and into walls hard enough to hurt', () => {
    for (const wall of [false, true]) {
      const { w } = yard(wall ? [box(0, -14, 30, 5, 1)] : []), a = deploy(w, 'grunt', vec(0, 0, -10));
      run(w, 0.2);
      mine(w).hit(a, 1, { push: vec(0, 3, -22) });
      run(w, 0.15);
      expect(a.troop.state).toBe('thrown');
      run(w, 1.5);
      expect(lost(a) > 10, wall ? 'wall' : 'open').toBe(wall);
      if (!wall) { run(w, 2); expect(['thrown', 'getup']).not.toContain(a.troop.state); }
    }
  });
  it('leaves anything being dragged to whoever is dragging it', () => {
    const { w } = yard(), a = deploy(w, 'grunt', vec(0, 0, -14));
    run(w, 1);
    mine(w).pull(vec(0, 0, -4), { radius: 15 });
    run(w, 1);
    expect(a.pos.z).toBeGreaterThan(-7);
  });
  it('lets dummies stand still', () => {
    const { w } = yard(), a = deploy(w, 'grunt', vec(0, 0, -10));
    a.troop.state = 'idle';
    run(w, 3);
    expect(a.pos.z).toBeCloseTo(-10);
    fireWeapon(w, w.player.pilot, 'grunt', Content.enemies.get('grunt').weapon);
    strike(w, w.player.holder, a, 5);
    run(w, 1);
    expect(a.troop.state).toBe('idle');
  });
});
