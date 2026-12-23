// The last fight: legs, then batteries, twice, then the heart.
import { describe, expect, it } from 'vitest';
import type { Fortress } from '../../src/game/boss/rig';
import { RUIN } from '../../src/game/boss/ruin';
import { DECK } from '../../src/game/boss/style';
import { centreOf, isUp } from '../../src/game/boss/weak';
import { strike } from '../../src/game/core/damage';
import { stepWorld } from '../../src/game/core/step';
import type { Actor } from '../../src/game/core/types';
import { add, len, sub, turn, vec, type Vec } from '../../src/game/core/vec';
import { Verbs } from '../../src/game/core/verbs';
import type { World } from '../../src/game/core/world';
import { Btn, NO_INPUT } from '../../src/game/input';
import { PILOT } from '../../src/game/player/tuning';
import { duel, fight, player, step } from './fight';

const start = (at = vec(0, 0, 45)) => {
  const s = duel('colossus', { pilotAt: at });
  s.pilot.maxHp = s.pilot.hp = 1e7;
  step(s.w, 3);
  return { ...s, f: s.boss.boss.fortress };
};
const breakOne = (w: World, boss: Actor, kind: 'leg' | 'battery'): void => {
  const p = boss.boss.weak.find((q) => q.kind === kind && isUp(q));
  strike(w, w.player.holder, boss, p.hp, { action: 'gun', weak: true, at: centreOf(boss, p.at[0]) });
  step(w, 0.1);
};
const until = (w: World, f: Fortress, stage: Fortress['stage'], seconds = 40): void => {
  for (let i = 0; i < seconds * 60 && f.stage !== stage; i++) stepWorld(w, NO_INPUT);
  expect(f.stage).toBe(stage);
};
const batteriesUp = (boss: Actor): number => boss.boss.weak.filter((p) => p.kind === 'battery' && isUp(p)).length;

describe('the Colossus', () => {
  it('walks, and wears guns taken from the other bosses when it has none of its own', () => {
    const { w, boss, f } = start(), from = { ...boss.pos };
    expect(boss.boss.parts).toHaveLength(3);
    expect(boss.boss.parts.filter((p) => p.slot === 'arm').length).toBeGreaterThanOrEqual(2);
    step(w, 10);
    expect(Math.hypot(boss.pos.x - from.x, boss.pos.z - from.z)).toBeGreaterThan(5);
    expect(f.stage).toBe('march');
  });
  it('its hull stops shots while it stands, and its knees do not', () => {
    const { w, boss } = start(), act = new Verbs(w, w.player.holder, { cause: null, action: 'gun', element: null, source: null });
    const side = turn(vec(30, 11.5, 0), boss.boss.fortress.yaw), knee = centreOf(boss, boss.boss.weak[0].at[0]);
    const from = { x: boss.pos.x + side.x, y: 11.5, z: boss.pos.z + side.z };
    expect(act.ray(from, sub({ ...boss.pos, y: 11.5 }, from), { range: 60 })[0]).toMatchObject({ target: null, part: 'shield' });
    const out = turn(vec(12, 0, -3), boss.boss.fortress.yaw), low = { x: knee.x + out.x, y: knee.y, z: knee.z + out.z };
    expect(act.ray(low, sub(knee, low), { range: 30 })[0]).toMatchObject({ target: boss, weak: true });
  });
  it('marks every footfall before it lands, and a jump clears it', () => {
    const { w, boss, pilot } = start();
    let hurt = 0, dodged = 0;
    for (let i = 0; i < 1200; i++) {
      const foot = boss.boss.fortress.feet.find((q) => q.lands === w.tick + 1);
      if (foot) {
        const high = (dodged + hurt) % 2 === 1, hp = pilot.hp;
        pilot.pos = { ...foot.to, y: foot.to.y + (high ? 1.5 : 0) }; pilot.vel = vec(); pilot.grounded = !high;
        w.shots.length = 0;
        stepWorld(w, NO_INPUT);
        if (high) { expect(pilot.hp).toBe(hp); dodged++; } else { expect(pilot.hp).toBeLessThan(hp); hurt++; }
        pilot.pos = vec(0, 0, 55); pilot.vel = vec();
      } else stepWorld(w, NO_INPUT);
    }
    expect(Math.min(hurt, dodged)).toBeGreaterThan(2);
  });
  it('a titan stomping beside a leg breaks it without aiming', () => {
    const { w, boss } = start(), leg = boss.boss.weak.find((p) => p.kind === 'leg'), knee = centreOf(boss, leg.at[0]), before = leg.hp;
    w.player.pilot.pos = { x: boss.pos.x + (knee.x - boss.pos.x) * 0.7, y: 0, z: boss.pos.z + (knee.z - boss.pos.z) * 0.7 };
    new Verbs(w, w.player.holder, { cause: null, action: 'stomp', element: null, source: null }).burst(w.player.pilot.pos, 5, 90);
    step(w, 1 / 60);
    expect(leg.hp).toBeLessThan(before);
  });
  it('two broken legs bring it down as something you can climb, with two batteries open', () => {
    const { w, boss, f } = start();
    breakOne(w, boss, 'leg');
    expect(f.stage).toBe('march');
    expect(batteriesUp(boss)).toBe(0);
    breakOne(w, boss, 'leg');
    expect(f.stage).toBe('fall');
    w.player.pilot.pos = { ...boss.pos };
    until(w, f, 'down');
    expect(batteriesUp(boss)).toBe(2);
    // Whoever stood underneath is outside, not inside the hull.
    const on = turn(sub(w.player.pilot.pos, boss.pos), -f.yaw);
    expect(Math.abs(on.x) > 6 || Math.abs(on.z) > 11).toBe(true);
    // A deck to stand on.
    w.player.pilot.pos = { x: boss.pos.x, y: DECK + 4, z: boss.pos.z }; w.player.pilot.vel = vec();
    step(w, 1);
    expect(w.player.pilot.pos.y).toBeGreaterThan(DECK - 0.1);
  });
  it('left alone it gets back up on one more leg, and throws you off', () => {
    const { w, boss, f } = start();
    breakOne(w, boss, 'leg'); breakOne(w, boss, 'leg');
    until(w, f, 'down');
    w.player.pilot.pos = { x: boss.pos.x, y: DECK + 3.2, z: boss.pos.z }; w.player.pilot.vel = vec();
    until(w, f, 'march');
    expect(w.player.pilot.grounded).toBe(false);
    expect(f.hull).toEqual([]);
    expect(boss.boss.weak.filter((p) => p.kind === 'leg' && isUp(p))).toHaveLength(3);
    breakOne(w, boss, 'leg');
    expect(f.stage).toBe('fall');
  });
  it('is never left without a leg to break, however many go at once', () => {
    const { w, boss, f } = start(), legs = boss.boss.weak.filter((p) => p.kind === 'leg');
    for (const p of legs) strike(w, w.player.holder, boss, p.hp, { action: 'gun', weak: true, at: centreOf(boss, p.at[0]) });
    step(w, 0.1);
    expect(f.stage).toBe('fall');
    until(w, f, 'down');
    breakOne(w, boss, 'battery'); breakOne(w, boss, 'battery');
    until(w, f, 'march');
    step(w, 2);
    expect(f.stage).toBe('march');
    expect(legs.filter(isUp)).toHaveLength(2);
    expect(f.feet.filter((foot) => foot.dead)).toHaveLength(2);
    breakOne(w, boss, 'leg'); breakOne(w, boss, 'leg');
    expect(f.stage).toBe('fall');
  });
  it('a leg that breaks together with a gun still brings it down', () => {
    const { w, boss, f } = start();
    breakOne(w, boss, 'leg');
    for (const p of [boss.boss.weak.find((q) => q.kind === 'leg' && isUp(q)), boss.boss.weak.find((q) => q.kind === 'part')]) strike(w, w.player.holder, boss, p.hp, { action: 'gun', weak: true, at: centreOf(boss, p.at[0]) });
    step(w, 0.1);
    expect(boss.boss.weak.filter((p) => p.brokenUntil > 0)).toHaveLength(3);
    expect(f.stage).toBe('fall');
  });
  it('only batteries take its health past a mark, and all four open the heart', () => {
    const { w, boss, f } = start();
    strike(w, w.player.holder, boss, boss.maxHp * 0.6);
    step(w, 0.1);
    expect(boss.hp / boss.maxHp).toBeGreaterThan(0.8);
    for (let round = 0; round < 2; round++) {
      breakOne(w, boss, 'leg'); breakOne(w, boss, 'leg');
      until(w, f, 'down');
      breakOne(w, boss, 'battery'); breakOne(w, boss, 'battery');
      until(w, f, round ? 'heart' : 'march');
    }
    expect(boss.hp / boss.maxHp).toBeCloseTo(0.36, 1);
    expect(f.hull.length).toBeGreaterThan(0);
    step(w, 2);
    strike(w, w.player.holder, boss, 1e6);
    step(w, 0.5);
    expect(boss.alive).toBe(false);
  });
  it.each(['on its feet', 'on its belly'])('killed %s it goes down in slow motion, hurts nobody, and leaves its parts where they can be reached', (how) => {
    const { w, boss, f, pilot } = start();
    if (how === 'on its belly') for (let round = 0; round < 2; round++) {
      breakOne(w, boss, 'leg'); breakOne(w, boss, 'leg');
      until(w, f, 'down');
      breakOne(w, boss, 'battery'); breakOne(w, boss, 'battery');
      until(w, f, round ? 'heart' : 'march');
    }
    pilot.maxHp = pilot.hp = 100;
    pilot.pos = { x: boss.pos.x, y: f.hull.length ? DECK + 4 : 0, z: boss.pos.z };
    boss.hp = 1;
    strike(w, w.player.holder, boss, 1e6);
    step(w, 0.1);
    expect(boss.alive).toBe(false);
    expect(w.timeScale).toBeLessThan(0.5);
    step(w, RUIN.still - 0.3);
    expect(boss.boss.wreck, 'nothing to climb while it still falls').toBeNull();
    step(w, 0.4);
    expect(w.timeScale).toBe(1);
    expect(pilot.hp).toBe(100);
    expect(boss.boss.wreck.map((p) => p.part)).toEqual(boss.boss.parts.map((p) => p.id));
    const inside = (at: Vec): boolean => w.solids.query({ x: at.x - 0.1, y: at.y - 0.1, z: at.z - 0.1 }, { x: at.x + 0.1, y: at.y + 0.1, z: at.z + 0.1 })
      .some((s) => { const d = sub(at, s.c), on = (a: Vec): number => Math.abs(d.x * a.x + d.y * a.y + d.z * a.z); return on(s.ax) < s.h.x && on(s.ay) < s.h.y && on(s.az) < s.h.z; });
    expect(inside(add(pilot.pos, vec(0, 0.9))), 'nobody is buried').toBe(false);
    for (const { part, at } of boss.boss.wreck) {
      expect(inside(at), part).toBe(false);
      // Some spot on the sand from which the grapple sees it.
      const seen = Array.from({ length: 64 }, (_, i) => vec(boss.pos.x + Math.cos(i) * (18 + (i % 4) * 2), 1.65, boss.pos.z + Math.sin(i) * (18 + (i % 4) * 2))).some((eye) => len(sub(at, eye)) < PILOT.hookRange && w.solids.clear(eye, at));
      expect(seen, `${part} can be grappled from the ground`).toBe(true);
    }
  });
  it('shockwaves from the heart catch you on the ground and pass under a jump', () => {
    for (const jumps of [false, true]) {
      const { w, boss, f, pilot } = start();
      for (let round = 0; round < 2; round++) {
        breakOne(w, boss, 'leg'); breakOne(w, boss, 'leg');
        until(w, f, 'down');
        breakOne(w, boss, 'battery'); breakOne(w, boss, 'battery');
        until(w, f, round ? 'heart' : 'march');
      }
      const out = turn(vec(0, 0, 28), f.yaw);
      let hit = false;
      for (let i = 0; i < 900; i++) {
        const ring = f.rings[0], gap = ring ? 28 - ring.radius : Infinity;
        if (!jumps || gap > 6 || gap < -4) { pilot.pos = { x: boss.pos.x + out.x, y: 0, z: boss.pos.z + out.z }; pilot.vel = vec(); pilot.grounded = true; }
        stepWorld(w, jumps && gap < 5 && gap > 4 ? { ...NO_INPUT, held: Btn.jump, pressed: Btn.jump } : { ...NO_INPUT, held: Btn.jump });
        hit ||= w.events.some((e) => e.t === 'hit' && e.target === pilot.id && Math.abs(e.amount - 28) < 0.01);
        w.events.length = 0;
      }
      expect(hit).toBe(!jumps);
    }
  });
  it('with its heart open it never fires into its own deck', () => {
    const { w, boss, f, pilot } = start();
    for (let round = 0; round < 2; round++) {
      breakOne(w, boss, 'leg'); breakOne(w, boss, 'leg');
      until(w, f, 'down');
      breakOne(w, boss, 'battery'); breakOne(w, boss, 'battery');
      until(w, f, round ? 'heart' : 'march');
    }
    let fired = 0;
    // On the ground on all four sides, and on the deck in the shadow of the keep.
    for (const spot of [vec(24, 0, 5), vec(0, 0, 26), vec(0, 0, -26), vec(-22, 0, -6), vec(-3.4, DECK, 6), vec(0, DECK, 8)]) {
      const seen = new Map<object, number>();
      for (let i = 0; i < 60 * 12; i++) {
        const on = turn(spot, f.yaw);
        pilot.pos = { x: boss.pos.x + on.x, y: spot.y, z: boss.pos.z + on.z }; pilot.vel = vec();
        boss.hp = boss.maxHp;
        stepWorld(w, NO_INPUT);
        w.events.length = 0;
        for (const s of w.shots) if (s.owner.body === boss && !seen.has(s)) seen.set(s, w.tick);
        for (const [s, since] of seen) if (!w.shots.includes(s as never)) { fired++; seen.delete(s); expect(w.tick - since, `${spot.x},${spot.y},${spot.z}`).toBeGreaterThan(6); }
      }
    }
    expect(fired).toBeGreaterThan(40);
  }, 60000);
  it('flattens cover under its feet and never leaves its patch', () => {
    const { w, boss } = fight('colossus', [], 1, ['machinegun']);
    w.player.pilot.maxHp = w.player.pilot.hp = 1e7;
    for (let i = 0; i < 60 * 60; i++) { stepWorld(w, NO_INPUT); w.events.length = 0; }
    expect(Math.abs(boss.pos.x)).toBeLessThan(w.arena.size.x / 2 - 10);
    expect(Math.abs(boss.pos.z)).toBeLessThan(w.arena.size.z / 2 - 10);
  }, 60000);
  it('can be beaten in two to five minutes by climbing and shooting what glows', () => {
    const bot = fight('colossus', [], 2, ['machinegun'], [['gun.shock', 2], ['gun.fire', 2], ['gun.overdrive', 1], ['move.shock', 1]]);
    bot.w.player.pilot.maxHp = bot.w.player.pilot.hp = 1e7;
    while (bot.boss.alive && bot.w.tick < 60 * 330) { stepWorld(bot.w, player(bot.w, bot.boss)); bot.w.events.length = 0; }
    expect(bot.boss.alive).toBe(false);
    expect(bot.w.tick / 60).toBeGreaterThan(110);
    expect(bot.w.tick / 60).toBeLessThan(330);
  }, 180000);
});
