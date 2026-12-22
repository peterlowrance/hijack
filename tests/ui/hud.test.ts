import { describe, expect, it } from 'vitest';
import { strike } from '../../src/game/core/damage';
import { leaveTitan, takeTitan } from '../../src/game/core/holder';
import { Content } from '../../src/game/core/registry';
import { tell } from '../../src/game/core/triggers';
import { TUNING } from '../../src/game/core/tuning';
import type { Actor } from '../../src/game/core/types';
import { vec } from '../../src/game/core/vec';
import { drain, out, spawn, type World } from '../../src/game/core/world';
import { spawnTitan } from '../../src/game/titan/spawn';
import { Live, type Target } from '../../src/ui/dom';
import { HudReader, type Look } from '../../src/ui/hud/data';
import { sideOf, toScreen, type Spot } from '../../src/ui/hud/marks';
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
