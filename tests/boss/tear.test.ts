// Tearing a loose part off a living boss, played with keys: getting on, the four arrows, and every way off again.
import { describe, expect, it } from 'vitest';
import { interrupt } from '../../src/game/boss/brain';
import { gripOn, isLoose, looseParts, roomAt, type LoosePart } from '../../src/game/boss/loose';
import type { WeakPoint } from '../../src/game/boss/rig';
import { BROKEN_SECONDS } from '../../src/game/boss/weak';
import { middle, teleport } from '../../src/game/collision/capsule';
import { strike } from '../../src/game/core/damage';
import { takeTitan } from '../../src/game/core/holder';
import { Content } from '../../src/game/core/registry';
import type { Actor } from '../../src/game/core/types';
import { castUlt } from '../../src/game/core/use';
import { add, dist, forward, len, sub, turn, vec, yawOf } from '../../src/game/core/vec';
import { drain, eyeOf, type World } from '../../src/game/core/world';
import type { CodeKey } from '../../src/game/input';
import { findHook, inReach } from '../../src/game/player';
import { isPart } from '../../src/game/player/hook';
import { setMode } from '../../src/game/player/mode';
import { PILOT } from '../../src/game/player/tuning';
import { give } from '../../src/game/core/triggers';
import { Pad, titan } from '../player/pad';
import { duel, fight, threeParts } from './fight';

const BOSSES = ['icebreaker', 'distiller', 'stormcaller'] as const;
type Id = (typeof BOSSES)[number];
const slotOf = (id: Id, slot: string): string => threeParts(id).find((p) => Content.parts.get(p).slot === slot);
const point = (boss: Actor, part: string): WeakPoint => boss.boss.weak.find((p) => p.part === part);
const tearing = (p: Pad) => (p.p.mode.k === 'ripPart' && p.p.mode.point ? p.p.mode : null);

/** Face to face with a boss that has just lost the use of one part. */
function loose(id: Id, slot = 'arm', o: Parameters<typeof duel>[1] = {}) {
  const { w, boss, pilot } = duel(id, { pilotAt: vec(0, 0, 8), ...o }), p = new Pad(w), part = slotOf(id, slot), q = point(boss, part);
  p.tick(30, () => { pilot.hp = pilot.maxHp; });
  q.hp = 0;
  p.tick(1);
  return { p, w, boss, pilot, q, part };
}
const spotOf = (w: World, part: string, n = 0): LoosePart => looseParts(w).filter((l) => l.part === part)[n];
/** Fires the grapple at it and hangs on, with the clock running. */
function grapple(s: ReturnType<typeof loose>, n = 0) {
  const { p, w, part } = s;
  p.look(spotOf(w, part, n).at).tap('alt').tick();
  expect(p.p.mode).toMatchObject({ k: 'hooked', loose: { part } });
  p.until(() => !!tearing(p), 3);
  p.until(() => w.tick >= tearing(p).lock.from, 1);
  return { ...s, code: tearing(p).lock.code };
}
const type = (p: Pad, letters: string, gap = 6): Pad => { for (const k of letters) p.key(k as CodeKey).tick(gap); return p; };
const other = (k: string): string => (k === 'W' ? 'S' : 'W');
const said = (p: Pad): string[] => p.saw('tear').map((e) => e.stage);

describe('a loose part of a living boss', () => {
  it('is one that has just been broken, until it works again', () => {
    const { p, w, part, q, boss } = loose('icebreaker');
    expect(looseParts(w)).toMatchObject([{ boss, point: q, part, slot: 'arm', spot: 0 }]);
    p.tick(BROKEN_SECONDS * 60);
    expect(looseParts(w)).toEqual([]);
    expect(q.brokenUntil).toBe(0);
  });
  it('the grapple takes it before the body behind it, and follows a boss on the move', () => {
    const { p, w, boss, part } = loose('icebreaker', 'core');
    const at = spotOf(w, part).at;
    p.look(vec(at.x + 0.8, at.y + 0.5, at.z)).tick();
    expect(isPart(findHook(w)) && findHook(w)).toMatchObject({ part });
    p.look(spotOf(w, part).at).tap('alt').tick();
    p.until(() => !!tearing(p), 3, () => { boss.pos.x += 0.3; });
    p.tick(20);
    expect(dist(eyeOf(p.me), tearing(p).at)).toBeLessThan(4);
  });
  it('a grapple that hits the boss beside the part goes to the part, but not a button that is only held, nor one aimed somewhere else on it', () => {
    const { p, w, boss, part } = loose('icebreaker', 'arm', { pilotAt: vec(0, 0, 12) }), { at } = spotOf(w, part), v = spotOf(w, part).point.at[0];
    /** Aims this many radians beside it, on the boss's side. */
    const aim = (off: number): void => {
      const to = sub(at, eyeOf(p.me)), turned = (s: number): number => Math.hypot(...(['x', 'z'] as const).map((k) => add(eyeOf(p.me), turn(to, s))[k] - boss.pos[k]) as [number, number]);
      p.look(add(eyeOf(p.me), turn(to, turned(off) < turned(-off) ? off : -off))).tick();
    };
    const cone = PILOT.hookCone + (v.r + 0.5) / dist(at, eyeOf(p.me));
    aim(cone - 0.05);
    expect(findHook(w, true)).toMatchObject({ part });
    aim(cone + 0.05);
    expect(findHook(w)).toMatchObject({ part });
    expect(findHook(w, true)).toBe(boss);
    p.look(vec(boss.pos.x, boss.pos.y + 4, boss.pos.z)).tick();
    expect(findHook(w)).toBe(boss);
  });
  it('you hang on the side you came from, and need not turn round to see it', () => {
    for (const id of BOSSES) for (const slot of ['arm', 'core', 'legs']) for (const from of [vec(0, 0, 8), vec(9, 0, 5), vec(-9, 0, 5)]) {
      const { p, w } = grapple(loose(id, slot, { pilotAt: from })), at = tearing(p).at, eye = eyeOf(p.me);
      const turned = yawOf(sub(at, eye)) - yawOf(sub(at, from)), name = `${id} ${slot} from ${from.x}`;
      expect(Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned))), name).toBeLessThan(1.9);
      expect(w.solids.clear(eye, at), name).toBe(true);
    }
  });
  it('a held grapple button catches it by itself', () => {
    const { p, w, part, q } = loose('distiller');
    q.brokenUntil = 0;
    p.look(vec(0, 40, 8)).down('alt').tick(30);
    q.brokenUntil = w.tick + 400;
    p.until(() => p.p.mode.k === 'hooked', 1, () => { p.look(spotOf(w, part).at); });
    expect(p.p.mode).toMatchObject({ loose: { part } });
  });
  it('E takes hold of one close by, and only on foot', () => {
    const { p, w, boss, part } = loose('icebreaker', 'legs'), { at } = spotOf(w, part), out = forward(boss.yaw);
    teleport(p.me, vec(at.x + out.x * 3, 0, at.z + out.z * 3)); p.me.vel = vec();
    p.look(at).tap('use').tick();
    expect(tearing(p)).toMatchObject({ part, rip: 0, need: 0 });
    expect(said(p)).toEqual(['grab']);
  });
  it('from inside a titan there is nothing to grab', () => {
    const { p, w, part } = loose('icebreaker'), t = titan(p, vec(0, 0, 12), 1e6);
    takeTitan(w, t); setMode(w, { k: 'titan', titan: t, code: null });
    for (let i = 0; i < 40; i++) p.look(spotOf(w, part).at).tap('alt').tap('melee').tick(2);
    expect(p.p.mode.k).toBe('titan');
    expect(p.saw('tear')).toHaveLength(0);
  });
  it('the guns of the Colossus are never loose', () => {
    const { w, boss } = duel('colossus'), p = new Pad(w);
    const guns = boss.boss.weak.filter((q) => q.kind === 'part');
    expect(guns.length).toBeGreaterThan(0);
    for (const g of guns) g.hp = 0;
    p.tick(2);
    for (const g of guns) { expect(g.brokenUntil).toBeGreaterThan(w.tick); expect(isLoose(w, boss, g)).toBe(false); }
    expect(looseParts(w)).toEqual([]);
  });
});

describe('the four arrows', () => {
  it('take it off for good: a tenth of its health, and it never uses it again', () => {
    for (const id of BOSSES) {
      const { p, w, boss, part, q, code, pilot } = grapple(loose(id)), hp = boss.hp;
      expect(code, id).toMatch(/^[WASD]{4}$/);
      type(p, code.slice(0, 3));
      expect(boss.hp, id).toBe(hp);
      type(p, code[3], 1);
      expect(said(p), id).toEqual(['grab', 'key', 'key', 'key', 'torn']);
      expect(p.saw('tear').at(-1)).toMatchObject({ boss: boss.id, part, slot: 'arm', typed: 4, key: code[3] });
      expect(boss.hp, id).toBeCloseTo(hp - boss.maxHp * PILOT.tearShare);
      expect(boss.act.id, id).toBe('reel');
      expect(q.brokenUntil, id).toBe(Infinity);
      expect(looseParts(w), id).toEqual([]);
      expect(p.p.mode.k, id).toBe('foot');
      expect([p.p.hookReadyAt, p.p.dashes, p.p.jumps], id).toEqual([0, 0, 0]);
      expect(pilot.vel.y, id).toBeGreaterThan(12);
      expect(pilot.safeUntil, id).toBeGreaterThan(w.tick + 30);
      const { x, z } = boss.pos;
      p.tick(PILOT.tearReel * 60 - 5, () => { boss.hp = boss.maxHp; });
      expect(Math.hypot(boss.pos.x - x, boss.pos.z - z), id).toBeLessThan(0.5);
      p.events.length = 0;
      for (let i = 0; i < 60 * 40; i++) { pilot.hp = pilot.maxHp; boss.hp = boss.maxHp; p.tick(); expect(boss.boss.move.part).not.toBe(part); }
      expect(p.saw('fired').some((e) => e.weapon === part), id).toBe(false);
      expect(p.saw('bossPart').some((e) => e.part === part && e.stage === 'back'), id).toBe(false);
      expect(boss.boss.parts.map((x) => x.id), id).toContain(part);
    }
  }, 60000);
  it('are taken from the moment they show: a right one counts at once, a wrong one is no guess yet', () => {
    const s = loose('icebreaker'), { p, w, part } = s;
    p.look(spotOf(w, part).at).tap('alt').tick();
    p.until(() => !!tearing(p), 3);
    const { lock } = tearing(p);
    p.key(other(lock.code[0]) as CodeKey).tick();
    expect(lock).toMatchObject({ typed: 0, lockedUntil: 0 });
    p.key(lock.code[0] as CodeKey).tick();
    expect(w.tick).toBeLessThan(lock.from);
    expect(lock.typed).toBe(1);
    expect(said(p)).toEqual(['grab', 'key']);
  });
  it('are worth a tenth of its health with any upgrades and after any number of titans', () => {
    const { p, w, boss, code } = grapple(loose('icebreaker'));
    for (const up of Content.upgrades.all) if (up.change?.hit) give(p.p.holder, up);
    p.p.holder.chain = 3;
    const hp = boss.hp;
    type(p, code, 1);
    expect(hp - boss.hp).toBeCloseTo(boss.maxHp * PILOT.tearShare);
    expect(w.tick).toBeGreaterThan(0);
  });
  it('the last blow still flings you up high, over the wreck', () => {
    for (const id of BOSSES) for (const slot of ['arm', 'legs']) {
      const { p, boss, code } = grapple(loose(id, slot));
      boss.hp = boss.maxHp * 0.05;
      const from = p.me.pos.y;
      let top = 0;
      type(p, code, 1);
      p.tick(60, () => { top = Math.max(top, p.me.pos.y - from); });
      expect(boss.boss.wreck, `${id} ${slot}`).toBeTruthy();
      expect(top, `${id} ${slot}`).toBeGreaterThan(5);
    }
  });
  it('the blow lands even while the boss roars, sets off its next phase, and can kill', () => {
    const { p, w, boss, code } = grapple(loose('distiller'));
    boss.safeUntil = w.tick + 600;
    boss.hp = boss.maxHp * 0.7;
    type(p, code, 1);
    expect(boss.hp).toBeCloseTo(boss.maxHp * 0.6);
    p.tick(2);
    expect(boss.boss.phase).toBe(1);
    const q = grapple(loose('distiller'));
    q.boss.hp = q.boss.maxHp * 0.05;
    type(q.p, q.code, 1);
    expect(q.boss.alive).toBe(false);
    q.p.until(() => !!q.boss.boss.wreck, 5);
    expect(q.boss.boss.wreck.map((x) => x.part)).toContain(q.part);
  });
  it('a wrong one costs a moment and nothing else', () => {
    const { p, code } = grapple(loose('icebreaker')), { until } = tearing(p).lock;
    type(p, code.slice(0, 2)); type(p, other(code[2]), 1);
    expect(tearing(p).lock).toMatchObject({ typed: 2, until });
    type(p, code[2], 1);
    expect(tearing(p).lock.typed).toBe(2);
    p.tick(PILOT.codeLock);
    type(p, code.slice(2), 2);
    expect(said(p)).toEqual(['grab', 'key', 'key', 'wrong', 'key', 'torn']);
  });
  it('stay the same on every try at the same part, and differ from part to part', () => {
    const s = grapple(loose('icebreaker')), { p, w, code, part } = s;
    p.tap('jump').tick(PILOT.buckRest + 2);
    p.look(spotOf(w, part).at).tap('alt').until(() => !!tearing(p), 3);
    expect(tearing(p).lock.code).toBe(code);
    const codes = new Set<string>();
    for (let seed = 0; seed < 8; seed++) codes.add(grapple(loose('icebreaker', 'arm', { seed })).code);
    expect(codes.size).toBeGreaterThan(3);
  });
});

describe('while somebody hangs on', () => {
  it('nobody can hurt them, the boss neither attacks nor walks off, and an ult that was coming is off', () => {
    const { p, w, boss } = loose('icebreaker');
    boss.boss.ultReadyAt = Infinity;
    castUlt(w, boss, Content.bosses.get('icebreaker').ult, () => {});
    grapple({ p, w, boss, pilot: p.me, q: null, part: slotOf('icebreaker', 'arm') });
    const { x, z } = boss.pos, hp = p.me.hp;
    p.events.length = 0;
    p.tick(200, () => { strike(w, boss.holder, p.me, 60); });
    expect(tearing(p)).toBeTruthy();
    expect(boss.act.id).toBe('thrash');
    expect(p.me.hp).toBe(hp);
    expect(Math.hypot(boss.pos.x - x, boss.pos.z - z)).toBeLessThan(0.5);
    for (const t of ['ult', 'fired', 'warn', 'stomp'] as const) expect(p.saw(t).filter((e) => !('by' in e) || e.by === boss.id), t).toHaveLength(0);
  });
  it('what it had already set going is off, but its legs still tidy up after themselves', () => {
    const { p, w, boss } = loose('icebreaker'), ran: string[] = [], legs = slotOf('icebreaker', 'legs');
    for (const source of ['icebreaker', slotOf('icebreaker', 'core'), legs]) w.timers.push({ at: w.tick + 90, owner: boss.holder, source, run: () => { ran.push(source); } });
    w.marks.push({ id: w.nextId++, look: '', element: null, at: vec(), follow: null, radius: 3, from: w.tick, until: w.tick + 90, owner: boss.holder });
    grapple({ p, w, boss, pilot: p.me, q: null, part: slotOf('icebreaker', 'arm') });
    expect(w.marks.filter((m) => m.owner === boss.holder)).toEqual([]);
    p.tick(100);
    expect(ran).toEqual([legs]);
  });
  it('the part does not come back, and once they are off it does so at once if its time is up', () => {
    const s = loose('icebreaker'), { p, w, q } = s;
    p.tick(Math.round(BROKEN_SECONDS * 60 - 110), () => { p.me.hp = p.me.maxHp; });
    grapple(s);
    p.tick(120);
    expect(q.brokenUntil).toBeGreaterThan(w.tick);
    p.tap('jump').tick(4);
    expect(q.brokenUntil).toBe(0);
    expect(p.saw('bossPart').at(-1)).toMatchObject({ stage: 'back' });
  });
  it('too slow: thrown off unharmed after about four seconds, and it cannot be grabbed again at once', () => {
    for (const id of BOSSES) {
      const { p, w, boss, q } = grapple(loose(id)), at = w.tick, back = q.brokenUntil, hp = p.me.hp;
      p.until(() => p.p.mode.k === 'foot', 5);
      expect((w.tick - at) / 60, id).toBeCloseTo(PILOT.tearTicks / 60, 1);
      expect(said(p), id).toEqual(['grab', 'late']);
      expect(q.brokenUntil, id).toBe(back);
      expect(p.me.hp, id).toBe(hp);
      p.look(looseParts(w)[0].at).tap('alt').tick();
      expect(p.p.mode, id).not.toMatchObject({ loose: { boss } });
      expect(Math.hypot(p.me.vel.x, p.me.vel.z), id).toBeGreaterThan(5);
    }
  });
  it('Space lets go', () => {
    const { p, code } = grapple(loose('icebreaker'));
    type(p, code.slice(0, 2)).tap('jump').tick(2);
    expect(p.p.mode.k).toBe('foot');
    expect(p.me.vel.y).toBeGreaterThan(4);
    expect(said(p)).toEqual(['grab', 'key', 'key']);
  });
  it('if the boss dies meanwhile they hop off', () => {
    const { p, w, boss } = grapple(loose('icebreaker'));
    strike(w, p.p.holder, boss, 1e6);
    p.tick(3);
    expect(boss.alive).toBe(false);
    expect(p.p.mode.k).toBe('foot');
    expect(p.me.alive).toBe(true);
  });
  it('a grapple card that freezes what it hits changes nothing', () => {
    const s = loose('icebreaker');
    for (const id of ['steal.frost', 'steal.overdrive']) give(s.p.p.holder, Content.upgrades.get(id));
    const { p, code } = grapple(s);
    p.tick(30);
    type(p, code, 2);
    expect(said(p).at(-1)).toBe('torn');
  });
  it('another part breaking or a new phase does not shake them off', () => {
    const { p, boss, w } = grapple(loose('icebreaker'));
    boss.boss.weak.find((q) => q.slot === 'core').hp = 0;
    boss.hp = boss.maxHp * 0.5;
    p.tick(10);
    expect(tearing(p)).toBeTruthy();
    expect(boss.act.id).toBe('thrash');
    p.tap('jump').tick(2);
    expect(boss.boss.phase).toBe(1);
  });
});

describe('Stormcaller', () => {
  it('stays down while somebody hangs on, and flies again afterwards, torn or not', () => {
    for (const right of [true, false]) {
      const s = loose('stormcaller');
      s.p.tick(BROKEN_SECONDS * 60 - 100, () => { s.p.me.hp = s.p.me.maxHp; });
      const { p, boss, code } = grapple(s);
      p.tick(130);
      expect(boss.pos.y).toBeLessThan(0.5);
      if (right) type(p, code, 2); else p.tap('jump').tick(2);
      expect(p.p.mode.k).toBe('foot');
      let top = 0;
      p.tick(60 * 12, () => { p.me.hp = p.me.maxHp; boss.hp = boss.maxHp; top = Math.max(top, boss.pos.y); });
      expect(top, String(right)).toBeGreaterThan(4);
      expect(boss.boss.sinkUntil).toBeLessThan(Infinity);
    }
  });
});

describe('legs', () => {
  it('hang loose at both knees, and either one takes both', () => {
    for (const id of BOSSES) for (const n of [0, 1]) {
      const s = loose(id, 'legs');
      expect(looseParts(s.w), id).toHaveLength(2);
      const { p, boss, code, q } = grapple(s, n);
      expect(tearing(p).spot, id).toBe(n);
      type(p, code, 2);
      expect(q.brokenUntil, id).toBe(Infinity);
      expect(boss.volumes.filter((v) => v.part === 'legs' && q.at.some((x) => x.a === v.a)), id).toHaveLength(0);
      expect(looseParts(s.w), id).toHaveLength(0);
    }
  });
});

describe('getting there and away', () => {
  /** Every place a part of this boss can be: three arms, three cores, both knees. */
  const everywhere = (id: Id): string[][] => (['arm', 'core', 'legs'] as const).map((slot) => {
    const all = Content.parts.all.filter((p) => p.slot === slot);
    return [...all.filter((p) => p.boss === id), ...all.filter((p) => p.boss !== id)].slice(0, slot === 'legs' ? 1 : 3).map((p) => p.id);
  });
  it.each(BOSSES)('%s: every part can be reached from all round, and leaves you in the open', (id) => {
    for (const parts of everywhere(id)) for (let k = 0; k < 8; k++) {
      const { w, boss } = duel(id, { parts, pilotAt: vec(Math.sin(k * 0.785) * 20, 0, -10 + Math.cos(k * 0.785) * 20) }), p = new Pad(w);
      p.tick(2);
      const q = boss.boss.weak[k % boss.boss.weak.length], name = `${q.part} from ${k}`;
      q.hp = 0;
      p.tick(id === 'stormcaller' ? 60 : 1);
      const l = looseParts(w).find((x) => x.point === q);
      p.look(l.at).tap('alt').tick();
      expect(p.p.mode, name).toMatchObject({ k: 'hooked' });
      p.until(() => !!tearing(p), 3);
      p.tick(PILOT.lockReads + 5);
      const m = tearing(p), v = m.point.at[m.spot];
      expect(p.me.pos.y, name).toBeGreaterThanOrEqual(0);
      expect(roomAt(w, m, p.me.pos), name).toBe(true);
      expect(dist(eyeOf(p.me), m.at), name).toBeGreaterThan(v.r + 0.5);
      expect(dist(eyeOf(p.me), m.at), name).toBeLessThan(v.r + PILOT.tearGap + 1.5);
      expect(Math.hypot(p.me.pos.x - boss.pos.x, p.me.pos.z - boss.pos.z), name).toBeGreaterThan(boss.radius + 0.5);
      type(p, m.lock.code, 2);
      expect(q.brokenUntil, name).toBe(Infinity);
      const from = p.me.pos.y;
      p.tick(40);
      expect(p.me.pos.y, name).toBeGreaterThan(from + 4);
      expect(Math.hypot(p.me.pos.x - boss.pos.x, p.me.pos.z - boss.pos.z), name).toBeGreaterThan(8);
    }
  }, 60000);
  it('in its real arena, wherever it stands: never inside a wall, never over the edge, never hurt by it', () => {
    for (const id of BOSSES) {
      const { w, boss } = fight(id, threeParts(id), 1, ['machinegun']), p = new Pad(w), spots = [...w.arena.spawns.titan, ...w.arena.spawns.infantry];
      p.tick(8 * 60);
      expect(boss.boss.arrival, id).toBe(null);
      let tried = 0;
      for (const [n, spot] of spots.entries()) for (const point of boss.boss.weak) {
        // Every spawn has solid ground; some have a wall right beside them.
        boss.boss.weak.forEach((x) => { x.brokenUntil = 0; x.open = true; x.hp = x.maxHp; });
        teleport(boss, spot); boss.vel = vec(); boss.boss.safe = { ...spot }; boss.boss.floor = spot.y; boss.hp = boss.maxHp;
        boss.yaw = boss.intent.yaw = boss.titan.torsoYaw = n;
        for (const a of w.actors) if (a !== boss && a !== p.me) a.alive = false;
        point.brokenUntil = w.tick + 600;
        if (!w.solids.clear(add(spot, vec(0, 1)), add(spot, vec(0, 11)))) continue;
        // Boxes too close for it push it aside first.
        interrupt(w, boss, 'idle', 1);
        p.tick(20, () => { p.me.safeUntil = w.tick + 5; });
        const l = looseParts(w)[0], grip = gripOn(w, l);
        if (!grip.room) continue;
        teleport(p.me, grip.feet); p.me.vel = vec(); p.p.own.avoid = null; p.me.hp = p.me.maxHp; p.me.safeUntil = 0;
        p.look(l.at).tap('use').tick();
        const name = `${id} ${point.part} at ${JSON.stringify(spot)}`;
        expect(tearing(p), name).toBeTruthy();
        const way = tried % 3;
        p.tick(PILOT.lockReads);
        if (way === 0) type(p, tearing(p).lock.code, 2);
        else if (way === 1) p.until(() => p.p.mode.k === 'foot', 5);
        else p.tap('jump').tick();
        expect(p.p.mode.k, name).toBe('foot');
        const chest = vec(boss.pos.x, Math.max(boss.pos.y + 1, l.at.y), boss.pos.z);
        expect(w.solids.clear(chest, middle(p.me)), name).toBe(true);
        let lowest = Infinity;
        // From here on only the fall counts.
        p.until(() => p.me.grounded, 6, () => { boss.act.at = w.tick; boss.boss.move.until = w.tick + 60; p.me.safeUntil = w.tick + 5; lowest = Math.min(lowest, p.me.pos.y); });
        expect(lowest, name).toBeGreaterThan(PILOT.pit + 5);
        tried++;
        drain(w);
      }
      expect(tried, id).toBeGreaterThan(12);
    }
  }, 120000);
  it('with a wall right beside the part it hangs you somewhere else, and flings you another way', () => {
    const s = loose('icebreaker'), { p, w, boss } = s, { at } = spotOf(w, s.part), out = sub(vec(at.x, 0, at.z), vec(boss.pos.x, 0, boss.pos.z)), l = len(out);
    w.solids.add([{ c: vec(boss.pos.x + (out.x / l) * 5.6, 10, boss.pos.z + (out.z / l) * 5.6), h: vec(12, 10, 0.5), yaw: yawOf(vec(out.x, 0, out.z)), tag: 'wall' }]);
    const { feet, room } = gripOn(w, spotOf(w, s.part));
    expect(room).toBe(true);
    teleport(p.me, feet); p.me.vel = vec();
    p.look(at).tap('use').tick(PILOT.lockReads + 1);
    type(p, tearing(p).lock.code, 2);
    const side = (): number => ((p.me.pos.x - boss.pos.x) * out.x + (p.me.pos.z - boss.pos.z) * out.z) / l;
    p.tick(50, () => { expect(side()).toBeLessThan(5.2); });
    expect(inReach(w)).toBe(null);
  });
});
