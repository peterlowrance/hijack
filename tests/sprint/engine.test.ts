// What the engine under the runs before a boss promises, on small ones made up for the purpose: what rises, what strikes, who
// keeps you company, what tips over, and a place that never stops travelling.
import { describe, expect, it } from 'vitest';
import { layoutSprint } from '../../src/game/arena/layout';
import { sprint } from '../../src/game/core/define';
import type { SimEvent } from '../../src/game/core/events';
import { stepWorld } from '../../src/game/core/step';
import type { SprintBuilder, StrikeDef } from '../../src/game/core/types';
import { TUNING } from '../../src/game/core/tuning';
import { set, vec, type Vec } from '../../src/game/core/vec';
import type { BossId } from '../../src/game/core/vocab';
import { createWorld, drain } from '../../src/game/core/world';
import { Btn, NO_INPUT, type InputFrame } from '../../src/game/input';
import { Rng } from '../../src/game/random';
import { newRide, rideAt, SPRINT, startSprint } from '../../src/game/sprint';
import { tips, topples } from '../../src/game/sprint/build';
import { CAMEO } from '../../src/game/sprint/cameo';
import { CHASE } from '../../src/game/sprint/chase';
import { spares, STRIKES } from '../../src/game/sprint/strikes';

const EAST = Math.PI / 2;
function run(build: (b: SprintBuilder) => void, boss: BossId = 'distiller') {
  const def = sprint({ biome: 'refinery', name: 'Test', goal: '', size: vec(800, 90, 400), build(b) { b.spawn('pilot', vec()); build(b); } }), plan = layoutSprint(def, new Rng(1, 'test'));
  const w = createWorld({ seed: 1, arena: plan.arena, hp: 100 }), s = startSprint(w, def, plan, { id: boss, parts: [] }), me = w.player.pilot;
  return {
    w, s, me,
    step(n = 1, o: Partial<InputFrame> = {}): SimEvent[] { const all: SimEvent[] = []; for (let i = 0; i < n; i++) { stepWorld(w, { ...NO_INPUT, yaw: me.yaw, ...o }); all.push(...drain(w)); } return all; },
    put(at: Vec): void { set(me.pos, at); set(me.prev, at); me.vel = vec(); },
  };
}
/** A floor along x, and a way point every ten metres on it. */
const flat = (b: SprintBuilder, metres = 100): void => { for (let x = 0; x < metres; x += 5) b.floor(vec(x), vec(5, 1, 10)); for (let x = 0; x < metres; x += 10) b.way(vec(x), 'run'); };

describe('what rises from below', () => {
  /** Steps of three metres, each with its own floor. */
  const stairs = () => run((b) => {
    for (let i = 0; i < 9; i++) { b.floor(vec(i * 7, i * 3), vec(8, 1, 8)); b.way(vec(i * 7, i * 3), 'jump'); }
    b.chase({ way: 'below', on: 1, wait: 0, from: -6, to: 18, speed: 2, half: 4, shout: '', advice: '' });
  });

  it('stays short of the last way point, takes the floors it reaches, and ends where it says', () => {
    const { s, step, put, w, me } = stairs(), { chase: c } = s;
    step(60);
    expect(c.from).toBeNull();
    let share = 0;
    for (let i = 1; i < 9; i++) {
      put(s.ways[i].at);
      me.safeUntil = Infinity;
      step(400);
      expect(c.at).toBeCloseTo(Math.max(-6, Math.min(18, i * 3 - CHASE.below.short)), 5);
      expect(c.share).toBeGreaterThanOrEqual(share);
      share = c.share;
      expect(w.solids.ray(vec(i * 7, i * 3 + 1), vec(0, -1, 0), 2), 'the floor you stand on').not.toBeNull();
    }
    expect(share).toBeGreaterThan(0.5);
    expect(share).toBeLessThan(1);
    expect(c.goes.every((g) => g.goneAt !== null)).toBe(true);
  });

  it('hurries after whoever is far ahead, and stings whoever waits for it but never kills', () => {
    const { s, step, put, me } = stairs(), { chase: c } = s;
    s.reached = 7; put(s.ways[7].at);
    step(60);
    expect(c.at + 6, 'metres in a second').toBeGreaterThan(8);
    let bites = 0;
    // It comes up over the floor to do it, and you see it coming for a while.
    for (let n = 0, seen = 0; n < 60 * 30; n++) { const bit = step().some((e) => e.t === 'chase' && e.stage === 'bites'); seen = c.surge > 0 ? seen + 1 : 0; if (bit) { bites++; expect(seen).toBeGreaterThan(40); expect(c.at + c.surge).toBeGreaterThan(me.pos.y); } }
    expect(bites).toBeGreaterThan(4);
    expect(c.surge).toBeLessThan(CHASE.below.near + CHASE.surge.over);
    expect(me.hp).toBeGreaterThanOrEqual(TUNING.leaves);
    expect(me.alive).toBe(true);
  });

  it('is a fall for whoever touches it: back at once, for the price of a fall', () => {
    const { s, step, put, me } = stairs();
    s.reached = 5; put(s.ways[5].at);
    step(600);
    const { hp } = me, { falls } = s;
    put(vec(35, s.chase.at - 0.2, 30));
    const [ev] = step(1).filter((e) => e.t === 'chase');
    expect(ev).toMatchObject({ stage: 'swallows' });
    expect(s.falls).toBe(falls + 1);
    expect(me.hp).toBeCloseTo(hp - SPRINT.fallHurts, 3);
    expect(me.pos.y).toBeGreaterThan(14);
  });
});

describe('strikes', () => {
  const bolt: StrikeDef = { look: 'bolt', on: 0, until: 9, wait: 0.1, every: 0.4, warn: 1, radius: 2, hurts: 50, spots: { ahead: [4, 22], aside: 3 } };

  it('fall ahead on the floor of the way, with a circle first, and never where a way point is', () => {
    const { w, s, step, me } = run((b) => { flat(b); b.strikes(bolt); });
    me.safeUntil = Infinity;
    const marks: Vec[] = [];
    for (let n = 0; n < 60 * 8; n++) for (const e of step(1)) if (e.t === 'strike' && e.stage === 'marks') { marks.push(e.at); expect(w.marks.some((k) => k.at.x === e.at.x && k.owner.team === 'enemy')).toBe(true); }
    expect(marks.length).toBeGreaterThan(8);
    expect(new Set(marks.map((m) => Math.sign(m.z))).size, 'both sides').toBe(2);
    for (const m of marks) { expect(m.y).toBeCloseTo(0, 3); expect(m.x).toBeGreaterThan(2); expect(spares(s.ways, m, bolt.radius)).toBe(true); }
  });

  it('hit whoever stays in the circle, for little, and nobody who runs on or has just been put back', () => {
    const at = vec(5, 0, 0), once = (b: SprintBuilder): void => { flat(b); b.strikes({ ...bolt, every: 99, spots: [at] }); };
    for (const does of ['stays', 'goes', 'safe'] as const) {
      const { step, put, me } = run(once);
      put(at);
      const seen = step(30);
      expect(seen.some((e) => e.t === 'strike' && e.stage === 'marks')).toBe(true);
      if (does === 'goes') put(vec(9));
      if (does === 'safe') me.safeUntil = Infinity;
      expect(step(90).filter((e) => e.t === 'strike' && e.stage === 'hits')).toHaveLength(1);
      expect(me.hp, does).toBeCloseTo(does === 'stays' ? 100 - STRIKES.most : 100, 3);
    }
  });

  it('come for whoever stands about, and leave whoever keeps moving alone', () => {
    const near = { ...bolt, spots: { ahead: [14, 22], aside: 0.5 } } satisfies StrikeDef;
    const still = run((b) => { flat(b); b.strikes(near); }), runs = run((b) => { flat(b, 400); b.strikes({ ...near, until: 99 }); });
    still.step(60 * 9);
    expect(still.me.hp).toBeLessThanOrEqual(100 - 2 * STRIKES.most);
    runs.step(60 * 9, { yaw: -EAST, moveZ: 1 });
    expect(runs.me.pos.x).toBeGreaterThan(80);
    expect(runs.me.hp).toBe(100);
  });

  it('end where they say', () => {
    const { s, step, put } = run((b) => { flat(b); b.strikes({ ...bolt, until: 3 }); });
    step(120);
    s.reached = 3; put(s.ways[3].at); step(70);
    expect(step(300).some((e) => e.t === 'strike')).toBe(false);
  });
});

describe('a boss on the way', () => {
  it('keeps level with whoever runs, as far ahead as it should, and goes when it is over', () => {
    const { w, s, me, step } = run((b) => { flat(b, 300); b.cameo({ on: 1, wait: 0, rises: 1, from: vec(0, -12, -30), to: vec(0, 6, -14), yaw: 0, past: 20, advice: null, does: { k: 'beside', ahead: 9 } }); }, 'stormcaller'), a = w.actors.find((x) => x.boss);
    step(120, { yaw: -EAST, moveZ: 1 });
    let was = a.pos.x;
    for (let n = 0; n < 60 * 12; n++) {
      step(1, { yaw: -EAST, moveZ: 1 });
      expect(Math.abs(a.pos.x - was)).toBeLessThan(CAMEO.keeps / 60 + 0.01);
      was = a.pos.x;
      if (n > 60 && s.reached < 20) expect(Math.abs(a.pos.x - me.pos.x - 9)).toBeLessThan(3);
    }
    expect(a.pos.y).toBeCloseTo(6, 3);
    for (let n = 0; n < 2400 && s.reached < 21; n++) step(1, { yaw: -EAST, moveZ: 1 });
    step(200, { yaw: -EAST, moveZ: 1 });
    expect(s.cameos[0].over).toBe(true);
    expect(a.pos.y).toBe(-12);
    expect(a.hp).toBe(a.maxHp);
  });

  it('goes for whoever still stands about once its work is done, with a circle first', () => {
    const { s, me, step, put } = run((b) => { flat(b); b.cameo({ on: 1, wait: 0, rises: 1, from: vec(20, -10, 14), to: vec(20, 0, 14), yaw: 0, past: 6, advice: null, does: { k: 'works', at: vec(20), blows: [{ on: 1, wait: 1.5 }] } }); });
    s.reached = 1; put(vec(14));
    const stages = (n: number) => step(n).flatMap((e) => (e.t === 'cameo' ? [e.stage] : []));
    expect(stages(100)).toEqual(['enters', 'slams']);
    expect(me.hp).toBe(100);
    expect(stages(300)).toEqual(expect.arrayContaining(['aims', 'slams']));
    expect(me.hp).toBeLessThanOrEqual(100 - CAMEO.hurts);
  });

  it('puts its foot down where the circle is, when it says', () => {
    const at = vec(14, 0, 0), { s, me, step, put } = run((b) => { flat(b); b.cameo({ on: 1, wait: 0.5, rises: 1.5, from: vec(60, -12), to: vec(60, 0, 30), yaw: 0, past: 6, advice: null, does: { k: 'steps', at, radius: 5 } }); }, 'colossus');
    s.reached = 1; put(at);
    const until = step(118);
    expect(until.some((e) => e.t === 'cameo' && e.stage === 'enters')).toBe(true);
    expect(until.some((e) => e.t === 'cameo' && e.stage === 'slams')).toBe(false);
    expect(step(5).find((e) => e.t === 'cameo')).toMatchObject({ stage: 'slams', at });
    expect(me.hp).toBeCloseTo(100 - CAMEO.hurts, 3);
  });

  it('works at something on the tick it was given, in scene after scene with one body', () => {
    const { w, s, step, put } = run((b) => {
      flat(b);
      b.cameo({ on: 0, wait: 0, rises: 0, from: vec(20, -10, 20), to: vec(20, 0, 20), yaw: 0, past: 3, advice: null, does: { k: 'works', at: vec(20, 0, 30), blows: [{ on: 0, wait: 1 }, { on: 1, wait: 0.7 }] } });
      b.cameo({ on: 5, wait: 0, rises: 1, from: vec(60, -10, 20), to: vec(60, 0, 20), yaw: 0, past: 7, advice: null, does: { k: 'works', at: vec(60), blows: [{ on: 6, wait: 0.7 }] } });
    }), slams = (n: number): number => step(n).filter((e) => e.t === 'cameo' && e.stage === 'slams').length, [a, ...others] = w.actors.filter((x) => x.boss);
    expect(others).toHaveLength(0);
    step(1);
    expect(a.pos).toEqual(vec(20, 0, 20));
    expect(slams(120)).toBe(1);
    s.reached = 1; put(s.ways[1].at);
    expect(slams(41)).toBe(0);
    expect(slams(3)).toBe(1);
    s.reached = 3; put(s.ways[3].at); step(200);
    expect(a.pos).toEqual(vec(60, -10, 20));
    s.reached = 6; put(s.ways[6].at);
    expect(slams(90)).toBe(1);
    expect(a.pos).toEqual(vec(60, 0, 20));
  });
});

describe('what tips and topples', () => {
  it('a floor that tips has you on a slope a moment later, unhurt, and holding C takes you down it', () => {
    for (const x of [22, 26, 32, 36]) {
      let far = vec();
      const { w, s, me, step, put } = run((b) => { b.floor(vec(8), vec(24, 1, 10)); for (const k of [0, 10, 18]) b.way(vec(k), 'run'); far = tips(b, { id: 'deck', look: 'deck', edge: vec(20), yaw: EAST, long: 20, wide: 10, thick: 0.8, drop: 9, on: 2, wait: 0.2 }); b.floor(vec(far.x + 8, far.y), vec(16, 1, 10)); b.way(vec(far.x + 5, far.y), 'slide'); });
      put(vec(x)); step(10);
      expect(me.grounded).toBe(true);
      s.reached = 2;
      step(90);
      expect(me.grounded, `from ${x}`).toBe(true);
      const down = Math.tan(Math.asin(9 / 20));
      expect(me.pos.y).toBeCloseTo(-(me.pos.x - 20) * down, 0);
      expect(Math.abs(me.pos.x - x), 'not pushed about').toBeLessThan(1);
      expect(me.hp).toBe(100);
      let fast = 0;
      for (let n = 0; n < 240 && me.pos.x < far.x; n++) { step(1, { yaw: -EAST, moveZ: 1, held: Btn.slide, pressed: w.player.sliding ? 0 : Btn.slide }); fast = Math.max(fast, Math.hypot(me.vel.x, me.vel.z)); }
      expect(me.pos.x).toBeGreaterThanOrEqual(far.x);
      expect(fast).toBeGreaterThan(x < 30 ? 13 : 9);
      expect(s.falls).toBe(0);
    }
  });

  it('a tower that topples is a wall first and then a road, that can be slid down and jumped off', () => {
    let end = vec();
    const { w, s, me, step, put } = run((b) => { b.floor(vec(0), vec(20, 1, 14)); for (const k of [0, 5]) b.way(vec(k), 'run'); end = topples(b, { id: 'tower', look: 'tower', foot: vec(7), edge: vec(10), yaw: EAST, tall: 40, wide: 6, thick: 6, drop: 14, on: 1, wait: 0, seconds: 1 }); });
    expect(w.solids.ray(vec(0, 5), vec(1), 12)?.dist).toBeCloseTo(4, 1);
    s.reached = 1; put(vec(0)); step(80);
    expect(w.solids.ray(vec(end.x - 0.5, 20), vec(0, -1), 60).dist).toBeCloseTo(20 - end.y, 0);
    for (let n = 0; n < 400 && me.pos.x < end.x - 6; n++) step(1, { yaw: -EAST, moveZ: 1, held: Btn.slide, pressed: w.player.sliding ? 0 : Btn.slide });
    expect(w.player.sliding).toBeGreaterThan(0);
    // In the middle of a long slope there is nothing over your head.
    step(2, { yaw: -EAST, moveZ: 1, held: Btn.jump, pressed: Btn.jump });
    expect(me.grounded).toBe(false);
    expect(me.vel.y).toBeGreaterThan(5);
  });

  it('a quiet scene of the boss brings it there without a word', () => {
    for (const quiet of [true, false]) {
      const { w, s, step } = run((b) => { flat(b); b.cameo({ on: 1, wait: 0, rises: 1, quiet, from: vec(60, -12), to: vec(60, 9), yaw: 0, past: 6, advice: null, does: { k: 'works', at: vec(70), blows: [{ on: 1, wait: 1 }] } }); });
      s.reached = 1;
      const stages = step(90).flatMap((e) => (e.t === 'cameo' ? [e.stage] : []));
      expect(stages).toEqual(quiet ? ['slams'] : ['enters', 'slams']);
      expect(w.actors.find((a) => a.boss).pos.y).toBeCloseTo(9, 1);
    }
  });

  it('a road with an `until` is there for as long as somebody needs it, and then goes', () => {
    let end = vec();
    const { w, s, step, put } = run((b) => { b.floor(vec(0), vec(20, 1, 14)); for (const k of [0, 5, 9]) b.way(vec(k), 'run'); end = topples(b, { id: 'tower', look: 'tower', foot: vec(7), edge: vec(10), yaw: EAST, tall: 40, wide: 6, thick: 6, drop: 14, on: 1, wait: 0, seconds: 1, until: 2 }); });
    const road = () => w.solids.ray(vec(end.x - 0.5, 20), vec(0, -1), 60);
    s.reached = 1; put(vec(-4)); step(200);
    expect(road()).not.toBeNull();
    expect(s.pieces[0].goneAt).toBeNull();
    s.reached = 2; step();
    expect(road()).toBeNull();
    expect(s.pieces[0].goneAt).not.toBeNull();
  });
});

describe('a ride without a slope or an end', () => {
  it('goes at one speed from the first tick for ever, and hardly shakes', () => {
    const { s, step } = run((b) => { flat(b); b.ride({ on: 0, wait: 0, slide: null, cruise: 38, end: null }); }), now = newRide();
    const said = step(600);
    expect(said.some((e) => e.t === 'ride')).toBe(false);
    for (const t of [1, 60, 6000]) {
      rideAt(s.ride, s.ride.from + t, now);
      expect(now).toMatchObject({ speed: 38, stage: 'cruises' });
      expect(now.gone).toBeCloseTo((38 * t) / 60, 6);
      expect(now.offset).toBeCloseTo(now.gone, 6);
      expect(now.shake).toBeLessThan(0.1);
      expect(Math.abs(now.roll) + Math.abs(now.pitch)).toBeLessThan(0.02);
    }
  });

  it('may still run into something in the end, on time', () => {
    const def = { on: 0, wait: 0, slide: null, cruise: 38, end: { metres: 1200, last: { on: 1, metres: 150, seconds: 4 } } }, ride = { def, from: 0, lastFrom: 1500, hitsAt: 1740 }, now = newRide();
    let was = 0;
    for (let t = 1; t <= 1740; t++) { const { offset } = rideAt(ride, t, now); expect(offset).toBeGreaterThan(was - 1e-9); was = offset; }
    expect(was).toBeCloseTo(1200, 5);
    expect(now.stage).toBe('hit');
  });
});
