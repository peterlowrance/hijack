import { describe, expect, it } from 'vitest';
import { strike } from '../../src/game/core/damage';
import { leaveTitan, takeTitan } from '../../src/game/core/holder';
import { Content } from '../../src/game/core/registry';
import { tell } from '../../src/game/core/triggers';
import { TUNING } from '../../src/game/core/tuning';
import type { Actor } from '../../src/game/core/types';
import { vec } from '../../src/game/core/vec';
import { Bot, Keyboard } from '../../src/game/bot';
import type { SimEvent } from '../../src/game/core/events';
import { newSave } from '../../src/game/run/save';
import { Session } from '../../src/game/run/session';
import { goalWords } from '../../src/ui/hud/goal';
import { drain, out, spawn, type World } from '../../src/game/core/world';
import { spawnTitan } from '../../src/game/titan/spawn';
import { Live, type Target } from '../../src/ui/dom';
import { HudReader, type Look } from '../../src/ui/hud/data';
import { GLASS, sideOf, toScreen, type Spot } from '../../src/ui/hud/marks';
import { add, scene, settle } from '../game/scene';

/** A camera at the origin looking along -z, 90 degrees wide and high. */
const VIEW = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0];
const look = (o: Partial<Look> = {}): Look => ({ yaw: 0, pitch: 0, view: VIEW, aspect: 1, alpha: 1, door: null, doorsOpen: false, gate: false, ...o });
const spot = (): Spot => ({ x: 0, y: 0, edge: false, angle: 0 });

function watch(w: World) {
  const reader = new HudReader();
  return { reader, see: (o?: Partial<Look>) => { reader.hear(w, drain(w)); return reader.read(w, look(o)); } };
}
const enter = (w: World, o: Parameters<typeof spawnTitan>[3] = {}): Actor => {
  const t = spawnTitan(w, 'minigun', vec(0, 0, -10), o);
  takeTitan(w, t);
  w.player.mode = { k: 'titan', titan: t, code: null };
  return t;
};

describe('where things are on screen', () => {
  it('puts what is ahead on the screen and what is behind on the edge, pointing the way to turn', () => {
    const ahead = toScreen(VIEW, vec(0, 0, -10), 1, spot());
    expect(ahead).toMatchObject({ edge: false });
    expect(ahead.x).toBeCloseTo(0.5);
    const right = toScreen(VIEW, vec(30, 0, -5), 1.78, spot());
    expect(right.edge).toBe(true);
    expect(right.x).toBeGreaterThan(0.85);
    expect(right.angle).toBeCloseTo(Math.PI / 2, 1);
    const behindLeft = toScreen(VIEW, vec(-10, 0, 10), 1.78, spot());
    expect(behindLeft.edge).toBe(true);
    expect(behindLeft.x).toBeLessThan(0.3);
    expect(behindLeft.angle).toBeLessThan(0);
  });
  it('tells which side a shot came from, whichever way you look', () => {
    expect(sideOf(vec(), 0, vec(0, 0, -5))).toBeCloseTo(0);
    expect(sideOf(vec(), 0, vec(5, 0, 0))).toBeCloseTo(Math.PI / 2);
    expect(Math.abs(sideOf(vec(), 0, vec(0, 0, 5)))).toBeCloseTo(Math.PI);
    // Turned a quarter left, what was ahead is now on the right.
    expect(sideOf(vec(), Math.PI / 2, vec(0, 0, -5))).toBeCloseTo(Math.PI / 2);
  });
});

describe('what the HUD says', () => {
  it('shows health on foot, and the hull, code and countdown in a titan', () => {
    const { w, pilot } = scene(), { see } = watch(w);
    pilot.hp = 42.3;
    expect(see()).toMatchObject({ place: 'foot', health: 43, titan: null });
    const t = enter(w);
    t.hp = 300;
    const d = see();
    expect(d.place).toBe('titan');
    expect(d.titan).toMatchObject({ hull: 300, code: Content.titans.get('minigun').code, pad: false, doom: null });
    expect(d.chain).toBe(1);
    t.hp = 0; t.doomAt = w.tick + 300;
    expect(see().titan.doom).toBeCloseTo(5);
    w.tick += 150;
    expect(see().titan.doomLeft).toBeCloseTo(0.5);
  });
  it('asks for the longer code in an elite titan', () => {
    const { w } = scene(), { see } = watch(w);
    enter(w, { elite: Content.upgrades.all.find((u) => u.kind === 'elite') });
    expect(see().titan).toMatchObject({ code: Content.titans.get('minigun').eliteCode });
  });
  it('fills a cooldown from empty to full without being told how long it is', () => {
    const { w } = scene(), { see } = watch(w), t = enter(w);
    t.titan.stompReadyAt = w.tick + 120;
    expect(see().titan.stomp).toBeCloseTo(0);
    w.tick += 60;
    expect(see().titan.stomp).toBeCloseTo(0.5);
    w.tick += 60;
    expect(see().titan.stomp).toBe(1);
  });
  it('points at whoever hit you, and forgets after a moment', () => {
    const { w, pilot } = scene(), { see } = watch(w), foe = add(w, 'trooper', vec(20, 0, 0));
    strike(w, foe.holder, pilot, 5, { action: 'gun' });
    settle(w);
    const d = see();
    expect(d.beat.hurt).toBe(1);
    expect(d.hurts).toHaveLength(1);
    expect(d.hurts[0].angle).toBeCloseTo(Math.PI / 2);
    w.tick += 60;
    expect(see().hurts).toHaveLength(0);
  });
  it('confirms your hits and kills, but not other people\'s', () => {
    const { w, me } = scene(), { see } = watch(w), a = add(w, 'trooper', vec(0, 0, -10), 10), b = add(w, 'trooper', vec(4, 0, -10), 100);
    strike(w, me, b, 5, { action: 'gun', proc: 1 });
    strike(w, me, a, 50, { action: 'gun', proc: 1 });
    settle(w);
    const { beat } = see();
    expect(beat.hit).toBe(2);
    expect(beat.kill).toBe(1);
    expect(beat.hurt).toBe(0);
  });
  it('marks a stunned titan as ready to steal, and warns of a rocket but not of every rifle', () => {
    const { w } = scene(), { see } = watch(w), t = spawnTitan(w, 'minigun', vec(0, 0, -20)), grunt = add(w, 'trooper', vec(3, 0, -9)), rocket = spawn(w, { kind: 'trooper', def: 'rocket', team: 'enemy', at: vec(-3, 0, -9), hp: 45 });
    for (const who of [grunt.id, rocket.id]) out(w, { t: 'warn', who, seconds: 1, at: vec(), aim: vec(0, 0, 1), radius: 0 });
    t.kneelUntil = w.tick + 100;
    const { markers } = see();
    expect(markers.map((m) => [m.id, m.kind]).sort()).toEqual([[t.id, 'steal'], [rocket.id, 'attack']].sort());
    w.tick += 61;
    expect(see().markers.map((m) => m.kind)).toEqual(['steal']);
  });
  it('names every titan in view, and shows how close the one you face is to kneeling, exploding or getting up', () => {
    const { w, me } = scene(), { see } = watch(w), a = spawnTitan(w, 'minigun', vec(0, 0, -20)), b = spawnTitan(w, 'bulwark', vec(14, 0, -24)), kneels = a.maxHp * TUNING.staggerShare;
    strike(w, me, a, kneels / 2, { action: 'gun' });
    settle(w);
    const d = see();
    expect(d.titans.map((t) => [t.name, t.faced])).toEqual([['Minigun Brute', true], ['Bulwark', false]]);
    expect(d.titans[0].stun).toBeCloseTo(0.5);
    expect(d.titans[0].hull).toBeCloseTo(1 - (kneels / 2) * TUNING.pilotVsHull / a.maxHp);
    expect(d.goal).toBe(true);
    strike(w, me, a, kneels, { action: 'gun' });
    settle(w);
    expect(see().titans[0].kneel).toBeCloseTo(1);
    w.tick += TUNING.kneelSeconds * 30;
    expect(see()).toMatchObject({ lesson: { id: 'stunned' }, titans: [{ kneel: 0.5 }, {}] });
    a.kneelUntil = 0; a.doomAt = w.tick + 120;
    expect(see().titans[0]).toMatchObject({ kneel: null, doom: 2 });
    b.alive = false;
    expect(see().titans).toHaveLength(1);
  });
  it('shows only the hull once you fight in a titan, and drops the goal for good after a steal', () => {
    const { w } = scene(), { see } = watch(w), mine = spawnTitan(w, 'railgun', vec(0, 0, -4));
    spawnTitan(w, 'minigun', vec(0, 0, -30));
    takeTitan(w, mine);
    w.player.mode = { k: 'titan', titan: mine, code: null };
    expect(see()).toMatchObject({ goal: false, titans: [{ name: 'Minigun Brute', stun: null }] });
    leaveTitan(w, mine);
    w.player.mode = { k: 'foot' };
    w.tick += 10;
    expect(see().goal).toBe(false);
  });
  it('warns of what is hurting you by name: a titan taking aim, a circle, a soldier', () => {
    const { w, pilot } = scene(), { see } = watch(w), t = spawnTitan(w, 'bulwark', vec(0, 0, 25)), later = () => { w.tick += 200; return see(); };
    out(w, { t: 'warn', who: t.id, seconds: 1, at: vec(), aim: vec(0, 0, 1), radius: 0 });
    expect(see().lesson).toMatchObject({ id: 'aim', text: 'The Bulwark is about to attack. Dash sideways' });
    later();
    w.marks.push({ id: 900, look: '', element: null, at: vec(1, 0, 0), follow: null, radius: 3, from: w.tick, until: w.tick + 60, owner: t.holder });
    w.tick += 6;
    expect(see().lesson.id).toBe('circle');
    w.marks.length = 0;
    later();
    strike(w, spawn(w, { kind: 'trooper', def: 'grunt', team: 'enemy', at: vec(9, 0, 9), hp: 30 }).holder, pilot, 3, { action: 'gun' });
    settle(w);
    w.tick += 6;
    expect(see().lesson.id).toBe('guns');
  });
  it('warns of climbers close by before they bite, and only then', () => {
    const { w } = scene(), { see } = watch(w), one = spawn(w, { kind: 'swarm', def: 'climber', team: 'enemy', at: vec(0, 0, -30), hp: 12 });
    expect(see().lesson?.id).not.toBe('swarm');
    one.pos = one.prev = vec(0, 0, -9);
    w.tick += 6;
    expect(see().lesson.id).toBe('swarm');
  });
  it('moves the plate of the titan you face to the roof once you sit in one, and frees that place for a countdown or a boss', () => {
    const { w } = scene(), { see } = watch(w), mine = enter(w);
    const other = spawnTitan(w, 'bulwark', vec(0, 0, -40));
    expect(see().titans).toMatchObject([{ id: other.id, faced: true, roof: true }]);
    expect(see().titan.does).toBe('No overheating');
    mine.hp = 0; mine.doomAt = w.tick + 300;
    expect(see().titans).toMatchObject([{ id: other.id, faced: false, roof: false }]);
  });
  it('keeps names and markers on the glass, clear of the columns on both sides, and never prints two names over each other', () => {
    const { w } = scene(), { see } = watch(w);
    enter(w);
    for (const at of [vec(-24, 0, -34), vec(-23, 0, -35), vec(31, 0, -38), vec(20, 0, 30)]) out(w, { t: 'warn', who: spawnTitan(w, 'bulwark', at).id, seconds: 1, at: vec(), aim: vec(0, 0, 1), radius: 0 });
    const d = see();
    expect(d.markers.length).toBeGreaterThan(3);
    const words = [...d.markers.filter((m) => m.name), ...d.titans.filter((t) => !t.roof)];
    for (const m of [...d.markers, ...words]) { expect(m.x).toBeGreaterThanOrEqual(GLASS.left - 1e-9); expect(m.x).toBeLessThanOrEqual(GLASS.right + 1e-9); }
    for (const [i, a] of words.entries()) for (const b of words.slice(i + 1)) expect(Math.abs(a.x - b.x) > 0.05 || Math.abs(a.y - b.y) > 0.02).toBe(true);
  });
  it('points from the sky to the next titan, for as long as there is a chain to keep', () => {
    const { w, pilot } = scene(), { see } = watch(w), t = enter(w), next = spawnTitan(w, 'bulwark', vec(0, 0, 40));
    leaveTitan(w, t);
    t.alive = false;
    w.player.mode = { k: 'foot' };
    Object.assign(pilot, { pos: vec(0, 20, 0), prev: vec(0, 20, 0), grounded: false });
    expect(see()).toMatchObject({ lesson: { id: 'stayup' }, markers: [{ id: next.id, kind: 'find' }] });
  });
  it('shows a bar for each upgrade that fills up, and none for the rest', () => {
    const { w, me } = scene('overdrive.shock', 'gun.fire'), { see } = watch(w);
    expect(see().meters).toEqual([{ name: 'Static Cling', level: 0 }]);
    for (let i = 0; i < 8; i++) tell(w, me, 'step', { at: vec(), mode: 'run' });
    settle(w);
    expect(see().meters[0].level).toBeCloseTo(0.5);
  });
  it('keeps nothing from the last room', () => {
    const a = scene(), b = scene(), { reader } = watch(a.w), foe = add(a.w, 'trooper', vec(5));
    strike(a.w, foe.holder, a.pilot, 5, { action: 'gun' });
    settle(a.w);
    reader.hear(a.w, drain(a.w));
    expect(reader.read(a.w, look()).hurts).toHaveLength(1);
    expect(reader.read(b.w, look()).hurts).toHaveLength(0);
  });
});

describe('what ends the room', () => {
  it('is measured by a bar that never goes back, and counted only once nobody else is coming', () => {
    const g = new Session(newSave());
    g.begin({ seed: 5, opening: false });
    const { world: w } = g, bot = new Bot('expert', 5), keys = new Keyboard(), reader = new HudReader(), waves = new Set<number>();
    let events: readonly SimEvent[] = [], done = 0, counted = Infinity;
    keys.yaw = w.player.pilot.yaw;
    while (g.phase === 'fight' && w.tick < 60 * 200) {
      for (const e of bot.play(g, events, keys.yaw, keys.pitch)) keys.push(e);
      events = g.step(keys.frame());
      w.player.pilot.safeUntil = Infinity;
      const { room } = reader.read(w, look());
      if (!room) continue;
      waves.add(room.wave);
      expect(room.done).toBeGreaterThanOrEqual(done);
      done = room.done;
      const left = room.left ? room.left.soldiers + room.left.titans : null;
      if (left === null) expect(counted).toBe(Infinity);
      else { expect(left).toBeLessThanOrEqual(counted); counted = left; }
    }
    expect(w.fight.stage).toBe('clear');
    expect(waves.size).toBe(w.fight.waves.length);
    expect(counted).toBeLessThan(4);
    expect(done).toBeGreaterThan(0.9);
    expect(reader.read(w, look()).room).toBeNull();
  });
  it('is said in a few words', () => {
    const room = { wave: 2, waves: 3, done: 0.4, left: null };
    expect(goalWords(room)).toBe('Wave 2 of 3');
    expect(goalWords({ ...room, wave: 3 })).toBe('Last wave');
    expect(goalWords({ ...room, wave: 3, left: { soldiers: 2, titans: 1 } })).toBe('3 enemies left');
    expect(goalWords({ ...room, wave: 3, left: { soldiers: 0, titans: 1 } })).toBe('1 titan left');
  });
});

describe('writing to the page', () => {
  it('only happens when a value is new', () => {
    let writes = 0;
    const el: Target = {
      set textContent(_: string) { writes++; }, get textContent() { return ''; },
      classList: { toggle: () => writes++ }, style: { setProperty: () => { writes++; } },
    };
    const l = new Live(el);
    for (let i = 0; i < 100; i++) l.text(74).flag('low', false).amount('--v', 0.5 + i * 1e-5).at(0.25, 0.5 + i * 1e-6);
    expect(writes).toBe(4);
    l.text(73);
    expect(writes).toBe(5);
  });
});
