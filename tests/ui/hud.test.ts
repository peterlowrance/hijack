import { Matrix4, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { strike } from '../../src/game/core/damage';
import { startLock } from '../../src/game/player/lock';
import { PILOT } from '../../src/game/player/tuning';
import { leaveTitan, takeTitan } from '../../src/game/core/holder';
import { Content } from '../../src/game/core/registry';
import { tell } from '../../src/game/core/triggers';
import { TUNING } from '../../src/game/core/tuning';
import type { Actor } from '../../src/game/core/types';
import { vec } from '../../src/game/core/vec';
import { Bot, Keyboard } from '../../src/game/bot';
import type { SimEvent } from '../../src/game/core/events';
import type { Sprint } from '../../src/game/sprint';
import { newSave } from '../../src/game/run/save';
import { Session } from '../../src/game/run/session';
import { goalWords } from '../../src/ui/hud/goal';
import { drain, out, spawn, type World } from '../../src/game/core/world';
import { spawnTitan } from '../../src/game/titan/spawn';
import { Live, type Target } from '../../src/ui/dom';
import { HudReader, type Look } from '../../src/ui/hud/data';
import { GLASS, hang, LOOKS, OPEN, pointAt, sideOf, toScreen, type Spot } from '../../src/ui/hud/marks';
import { duel } from '../boss/fight';
import { looseParts } from '../../src/game/boss/loose';
import { tearOff } from '../../src/game/boss/weak';
import { grabLoose } from '../../src/game/player/tear';
import { stepWorld } from '../../src/game/core/step';
import { NO_INPUT } from '../../src/game/input';
import { add, scene, settle } from '../game/scene';

/** A camera at the origin looking along -z, 90 degrees wide and high. */
const VIEW = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0];
const look = (o: Partial<Look> = {}): Look => ({ yaw: 0, pitch: 0, view: VIEW, aspect: 1, alpha: 1, doorsOpen: false, gate: false, ...o });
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
  it('a sign you read never jumps, however you turn or how close you stand', () => {
    const cam = new PerspectiveCamera(65, 16 / 9, 0.1, 500), m = new Matrix4(), step = Math.PI / 720;
    for (const away of [3, 8, 40]) for (const pitch of [-0.6, 0, 0.5, 0.9]) {
      let was: Spot | null = null;
      for (let yaw = -1.5; yaw < 1.5; yaw += step) {
        cam.position.set(0, 1.65, away); cam.rotation.set(pitch, yaw, 0, 'YXZ'); cam.updateMatrixWorld();
        const now = hang(m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, vec(0, 5.2, 0), spot());
        if (was) expect(Math.hypot(now.x - was.x, now.y - was.y), `${away} m, pitch ${pitch}, yaw ${yaw}`).toBeLessThan(0.02);
        was = now;
      }
    }
    // Right under it, looking at the door: it waits at the top of the view.
    cam.position.set(0, 1.65, 3); cam.rotation.set(0, 0, 0); cam.updateMatrixWorld();
    expect(hang(m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, vec(0, 5.2, 0), spot())).toMatchObject({ x: 0.5, y: OPEN.top, edge: false });
  });
  it('points one way round to what is right behind you, and straight up to what is overhead', () => {
    const s: Spot = { x: 0, y: 0, edge: false, angle: 0 }, to = (x: number, y: number, z: number): number => { pointAt(VIEW, vec(x, y, z), 1, s, LOOKS); expect(s.edge).toBe(true); return Math.round((s.angle * 180) / Math.PI); };
    expect(to(3, 0, 20)).toBe(90);
    // It does not change its mind while you run about in front of it.
    expect(to(-3, 0, 20)).toBe(90);
    expect(to(-20, 0, 20)).toBe(-90);
    expect(to(3, 0, 20)).toBe(-90);
    expect(to(2, 30, 4)).toBe(0);
    expect(to(2, 30, -4)).toBe(0);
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
  it('hangs a star over every elite, on foot and from a titan, and shows its password while it is typed and nothing else', () => {
    const special = Content.upgrades.all.find((u) => u.kind === 'elite'), { w, pilot } = scene(), { see } = watch(w), t = spawnTitan(w, 'minigun', vec(0, 0, -30), { elite: special });
    expect(see().titans).toMatchObject([{ id: t.id, elite: true, name: 'Elite Minigun Brute' }]);
    t.kneelUntil = w.tick + 600; w.tick += 10;
    expect(see().lesson).toMatchObject({ id: 'lock', text: expect.stringContaining('type its password') });
    w.player.mode = { k: 'latched', titan: t, rip: 0, need: 18, sure: false };
    startLock(w, t); w.player.mode.lock = startLock(w, t); w.player.mode.lock.typed = 2;
    w.tick = w.player.mode.lock.from + PILOT.lockTicks / 2;
    const d = see();
    expect(d.lock).toMatchObject({ code: t.titan.password, typed: 2, wrong: false, open: false });
    expect(d.lock.left).toBeCloseTo(0.5, 1);
    expect([d.lesson, d.titans]).toEqual([null, []]);
    w.player.mode = { k: 'foot' }; pilot.pos = vec(40, 0, 0);
    enter(w); w.tick += 10;
    expect(see().titans.filter((x) => x.elite)).toMatchObject([{ id: t.id }]);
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
  it('hangs a marker clear above the head of the soldier it is about', () => {
    const { w } = scene(), { see } = watch(w), man = spawn(w, { kind: 'trooper', def: 'harpooner', team: 'enemy', at: vec(3, 2, -30), hp: 45 });
    out(w, { t: 'warn', who: man.id, seconds: 1, at: vec(), aim: vec(0, 0, 1), radius: 0 });
    const head = toScreen(VIEW, vec(3, 2 + man.height, -30), 1, spot()), [m] = see().markers;
    expect(m).toMatchObject({ id: man.id, edge: false });
    expect(head.y - m.y).toBeGreaterThan(0.04);
  });
  it('lets a soldier show through the plate of the titan he is behind, and only then', () => {
    const { w } = scene(), { see } = watch(w), t = spawnTitan(w, 'bulwark', vec(0, 0, -16)), up = (t.height + 1.5) * 26 / 16;
    const man = spawn(w, { kind: 'trooper', def: 'jetpack', team: 'enemy', at: vec(1, up, -26), hp: 45 });
    expect(see().titans).toMatchObject([{ id: t.id, faced: true, clear: true }]);
    for (const at of [vec(14, up, -26), vec(1, 0, -26), vec(1, up + 12, -26)]) { man.pos = at; expect(see().titans[0].clear).toBe(false); }
    man.pos = vec(1, up, -26); man.alive = false;
    expect(see().titans[0].clear).toBe(false);
  });
  it('says what to do about a jetpack for as long as he flies, and marks him meanwhile', () => {
    const { w } = scene(), { see } = watch(w), man = spawn(w, { kind: 'trooper', def: 'jetpack', team: 'enemy', at: vec(3, 8, -20), hp: 45 });
    expect(see().lesson?.id).not.toBe('jetpack');
    man.troop.jet.lit = true; w.tick += 90;
    expect(see().lesson).toMatchObject({ id: 'jetpack', danger: true });
    expect(see().markers).toMatchObject([{ id: man.id, icon: 'jetpack' }]);
    man.troop.jet.lit = false; w.tick += 90;
    expect(see().lesson?.id).not.toBe('jetpack');
    expect(see().markers).toEqual([]);
  });
  it('names every titan in view, and shows how close the one you face is to kneeling, exploding or getting up', () => {
    const { w, me } = scene(), { see } = watch(w), a = spawnTitan(w, 'minigun', vec(0, 0, -20)), b = spawnTitan(w, 'bulwark', vec(14, 0, -24)), kneels = a.maxHp * TUNING.staggerShare;
    strike(w, me, a, kneels / 2, { action: 'gun' });
    settle(w);
    const d = see();
    expect(d.titans.map((t) => [t.name, t.faced])).toEqual([['Minigun Brute', true], ['Bulwark', false]]);
    expect(d.titans[0].stun).toBeCloseTo(0.5);
    expect(d.titans[0].hull).toBeCloseTo(1 - (kneels / 2) * TUNING.pilotVsHull / a.maxHp);
    expect(d.goal).toBe('here');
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
  it('shows the stun bar from inside a titan too, and drops the goal for good after a steal', () => {
    const { w } = scene(), { see } = watch(w), mine = spawnTitan(w, 'railgun', vec(0, 0, -4));
    spawnTitan(w, 'minigun', vec(0, 0, -30));
    takeTitan(w, mine);
    w.player.mode = { k: 'titan', titan: mine, code: null };
    expect(see()).toMatchObject({ goal: null, titans: [{ name: 'Minigun Brute', stun: 0 }] });
    leaveTitan(w, mine);
    w.player.mode = { k: 'foot' };
    w.tick += 10;
    expect(see().goal).toBeNull();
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
    expect(see().titan.does).toBe('Rapid fire');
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
  it('names the titan in front, not one behind it, and the far one when you aim past the near one', () => {
    const { w } = scene(), near = spawnTitan(w, 'minigun', vec(0, 0, -13)), far = spawnTitan(w, 'bulwark', vec(-2, 0, -34)), { see } = watch(w);
    expect(see().titans.find((t) => t.faced)?.id).toBe(near.id);
    near.pos = vec(6, 0, -13); near.prev = vec(6, 0, -13); far.pos = vec(0, 0, -34); far.prev = vec(0, 0, -34);
    w.tick += 60;
    expect(see().titans.find((t) => t.faced)?.id).toBe(far.id);
  });
  it('points from the sky to the next titan, for as long as there is a chain to keep', () => {
    const { w, pilot } = scene(), { see } = watch(w), t = enter(w), next = spawnTitan(w, 'bulwark', vec(0, 0, 40));
    leaveTitan(w, t);
    t.alive = false;
    w.player.mode = { k: 'foot' };
    Object.assign(pilot, { pos: vec(0, 20, 0), prev: vec(0, 20, 0), grounded: false });
    const d = see();
    expect(d.markers).toMatchObject([{ id: next.id, kind: 'find' }]);
    // Not a word about it before the picture that stops has explained it.
    expect(d.lesson?.id).not.toBe('stayup');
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

describe('one thing to read at a time', () => {
  const fight = (w: World, o: object = {}): World['fight'] => (w.fight = { stage: 'fight', bossId: null, opening: null, change: null, waves: [], pods: [], ...o } as unknown as World['fight']);
  it('only sets the goal once there is a titan to take, or one on its way', () => {
    const { w } = scene(), { see } = watch(w), f = fight(w);
    add(w, 'trooper', vec(5, 0, -20));
    expect(see().goal).toBeNull();
    f.pods.push({ id: 1, at: vec(0, 0, -40), calledAt: 0, landsAt: 200, titan: { def: 'minigun', elite: false }, squad: [] } as unknown as (typeof f.pods)[number]);
    expect(see().goal).toBe('coming');
    f.pods.length = 0;
    spawnTitan(w, 'minigun', vec(0, 0, -40)); w.tick += 30;
    expect(see().goal).toBe('here');
  });
  it('names the boss part that E takes, whichever is first in the list', () => {
    const { w, pilot } = scene(), { see } = watch(w), boss = add(w, 'boss', vec(0, 0, -8)), [far, near] = Content.parts.all;
    boss.alive = false;
    boss.boss.wreck = [{ part: far.id, slot: far.slot, at: vec(0, 1, -3.6) }, { part: near.id, slot: near.slot, at: vec(0.5, 1, -1) }];
    expect(see()).toMatchObject({ reach: near.id, lesson: { id: 'part', text: `Tear off ${near.name}` } });
    pilot.pos = vec(0, 0, 20); w.tick += 6;
    expect(see().reach).toBeNull();
    expect(see().lesson?.id).not.toBe('part');
  });
  describe('about a loose part of a living boss', () => {
    /** The first part is hanging off it, and nobody is close. */
    const hanging = () => {
      const { w, boss } = duel('icebreaker', { pilotAt: vec(0, 0, 8) }), { see } = watch(w), [point] = boss.boss.weak;
      point.brokenUntil = w.tick + 600; w.tick += 6;
      return { w, boss, see, point };
    };
    it('says on its tag that it can be ripped off and for how long, and that the others are not what to shoot now', () => {
      const { w, boss, see, point } = hanging();
      expect(see().boss.parts.map((p) => p.state)).toEqual(['loose', 'up', 'up']);
      w.tick = point.brokenUntil - 150;
      expect(see().boss).toMatchObject({ shoot: false });
      expect(see().boss.parts[0].left).toBeCloseTo(0.25);
      w.tick = point.brokenUntil; point.brokenUntil = 0;
      expect(see().boss).toMatchObject({ shoot: true, parts: [{ state: 'up', left: 1 }, {}, {}] });
      tearOff(boss, point);
      expect(see().boss).toMatchObject({ shoot: true, parts: [{ state: 'gone' }, { state: 'up' }, { state: 'up' }] });
      for (const p of boss.boss.weak) tearOff(boss, p);
      expect(see().boss.shoot).toBe(false);
    });
    it('marks it, on foot and in a titan, off the crosshair and only once for two knees', () => {
      const { w, boss, see, point } = hanging(), rips = () => see().markers.filter((m) => m.kind === 'rip');
      expect(rips()).toHaveLength(1);
      expect(rips()[0]).toMatchObject({ name: 'Rip it off' });
      const legs = boss.boss.weak.find((p) => p.slot === 'legs');
      point.brokenUntil = 0; legs.brokenUntil = w.tick + 600;
      expect(looseParts(w)).toHaveLength(2);
      expect(rips()).toHaveLength(1);
      // Aimed at from any distance.
      for (const away of [8, 15, 30]) {
        const { at } = looseParts(w)[0], eye = w.player.pilot.pos, cam = new PerspectiveCamera(65, 16 / 9, 0.1, 500), m = new Matrix4();
        cam.position.set(at.x, at.y, at.z + away); cam.updateMatrixWorld();
        w.player.pilot.pos = vec(at.x, at.y - 1.6, at.z + away);
        const [mark] = watch(w).see({ view: m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, aspect: 16 / 9 }).markers.filter((x) => x.kind === 'rip');
        expect(Math.abs(mark.y - 0.5), `${away} m`).toBeGreaterThan(0.1);
        w.player.pilot.pos = eye;
      }
      enter(w);
      expect(rips()).toHaveLength(1);
    });
    it('tells nobody to dash on the way to it: that would let go', () => {
      const { w, boss, see } = hanging(), warn = () => out(w, { t: 'warn', who: boss.id, seconds: 1, at: vec(), aim: vec(0, 0, 1), radius: 0 }), loose = looseParts(w)[0];
      w.player.mode = { k: 'hooked', to: loose.at, since: w.tick, blocked: 0, loose };
      warn();
      expect(see().lesson).toBe(null);
      w.player.mode = { k: 'hooked', to: vec(0, 5, -20), since: w.tick, blocked: 0 };
      w.tick += 6;
      expect(see().lesson).toMatchObject({ id: 'aim' });
    });
    it('shows its arrows while you hang on to it and nothing else, then what that did', () => {
      const { w, see, point } = hanging(), part = looseParts(w)[0];
      grabLoose(w, part); w.tick += 6;
      const { mode } = w.player;
      if (mode.k !== 'ripPart') throw new Error('not hanging on');
      mode.lock.typed = 1;
      expect(see()).toMatchObject({ lock: { slot: point.slot, code: mode.lock.code, typed: 1 }, lesson: null, reach: null });
      expect(see().markers.filter((m) => m.kind === 'rip')).toEqual([]);
      expect(see().boss.parts[0].state).toBe('held');
      w.tick = mode.lock.from;
      for (const key of [...mode.lock.code].slice(1)) stepWorld(w, { ...NO_INPUT, keys: [key] as typeof NO_INPUT.keys });
      expect(see()).toMatchObject({ lock: null, beat: { torn: 1 }, torn: Content.parts.get(part.part).name, boss: { parts: [{ state: 'gone' }, {}, {}] } });
    });
  });
  it('says nothing about a lost bonus once the fight is won', () => {
    const { w } = scene(), { see } = watch(w), f = fight(w);
    out(w, { t: 'chainLost', count: 2 });
    expect(see().beat.lost).toBe(1);
    f.stage = 'clear';
    out(w, { t: 'chainLost', count: 2 });
    expect(see()).toMatchObject({ beat: { lost: 1 }, won: true });
  });
  it('tells a pull that is going on from a grapple that is not ready yet', () => {
    const { w } = scene(), { see } = watch(w);
    expect(see().hook).toBe('ready');
    w.player.hookReadyAt = w.tick + 60;
    expect(see().hook).toBe('rest');
    w.player.mode = { k: 'hooked', to: vec(0, 5, -20), since: w.tick, blocked: 0 };
    expect(see().hook).toBe('pull');
  });
  it('leaves the arrow alone while the arena changes, but for what is about to hit you, and keeps it off a titan close by', () => {
    const { w } = scene(), { see } = watch(w), t = spawnTitan(w, 'bulwark', vec(0, 0, -14));
    fight(w, { change: { movesAt: w.tick + 180, vents: [], plan: { ways: [] }, doneAt: null } });
    expect(see()).toMatchObject({ goal: 'here', look: null });
    out(w, { t: 'change', stage: 'warn', at: vec(0, 6, -60), seconds: 3 });
    see(); w.tick += 6;
    const d = see();
    expect(d).toMatchObject({ goal: null, lesson: null, look: { edge: false } });
    expect(Math.abs(d.look.x - 0.5)).toBeGreaterThan(0.12);
    w.marks.push({ id: 900, look: '', element: null, at: vec(1, 0, 0), follow: null, radius: 3, from: w.tick, until: w.tick + 60, owner: t.holder });
    w.tick += 6;
    expect(see().lesson).toMatchObject({ id: 'circle' });
    // Seen for long enough: everything comes back.
    w.marks.length = 0; w.tick += 300;
    see(); w.tick += 6;
    expect(see()).toMatchObject({ goal: 'here', look: null });
  });
  it('shows nothing but the way to look while the last boss comes down, and not even that once it has been seen', () => {
    const { w, pilot } = scene(), { see } = watch(w), boss = add(w, 'boss', vec(0, 0, 60));
    spawnTitan(w, 'minigun', vec(0, 0, -20)); pilot.hp = 10;
    boss.boss.fortress = { stage: 'heart' } as unknown as Actor['boss']['fortress'];
    expect(see().fall).toBe(false);
    boss.alive = false; boss.boss.wreck = null; w.tick += 6;
    expect(see()).toMatchObject({ fall: true, look: { edge: true }, lesson: null, goal: null, boss: null, room: null, markers: [], titans: [], hurts: [] });
    boss.pos = vec(0, 0, -60);
    expect(see().look).toBeNull();
    // A glance is not enough.
    boss.pos = vec(0, 0, 60); w.tick += 10;
    expect(see().look).toMatchObject({ edge: true });
    boss.pos = vec(0, 0, -60); see(); w.tick += 41; see();
    boss.pos = vec(0, 0, 60);
    expect(see()).toMatchObject({ fall: true, look: null });
    boss.boss.wreck = []; w.tick += 6;
    expect(see().fall).toBe(false);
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
    const room = { wave: 2, waves: 3, done: 0.4, left: null, held: false };
    expect(goalWords({ ...room, held: true })).toBe('Last wave coming');
    expect(goalWords(room)).toBe('Wave 2 of 3');
    expect(goalWords({ ...room, wave: 3 })).toBe('Last wave');
    expect(goalWords({ ...room, wave: 3, left: { soldiers: 2, titans: 1 } })).toBe('3 enemies left');
    expect(goalWords({ ...room, wave: 3, left: { soldiers: 0, titans: 1 } })).toBe('1 titan left');
  });
});

describe('the run up to a boss', () => {
  const run = (w: World): Sprint => (w.sprint = {
    id: 'test', name: 'The Test', goal: 'Run to the end', boss: 'icebreaker', startedAt: 0, reached: 0, progress: 0, doneAt: null, falls: 0, stumbles: 0, fellAt: -1, stands: { at: vec(), since: 0 },
    ways: [{ at: vec(), how: 'run', firm: true }, { at: vec(0, 0, -40), how: 'run', firm: true }, { at: vec(0, 0, -80), how: 'grapple', firm: true }],
    pieces: [], health: [], cameos: [], strikes: [], ride: null, guards: [], chase: null, hazards: null,
  });
  it('says what to do and how far you are, and leaves out enemies, titans and the boss that shows itself', () => {
    const { w } = scene(), { see } = watch(w), s = run(w);
    add(w, 'trooper', vec(0, 0, -9));
    add(w, 'boss', vec(0, 0, -30), 1000);
    s.progress = 0.4;
    expect(see()).toMatchObject({ way: { goal: 'Run to the end', done: 0.4 }, room: null, goal: null, boss: null, entrance: null, lesson: null, markers: [] });
    w.sprint = null;
    w.tick += 6;
    expect(see().way).toBeNull();
  });
  it('shows the way only to somebody who stands about or fell, and stops at the next way point', () => {
    const { w, pilot } = scene(), { see } = watch(w), s = run(w);
    const wait = (ticks: number, step = 0): ReturnType<typeof see> => {
      let d = see();
      for (let i = 0; i < ticks; i += 6) { w.tick += 6; pilot.pos.z -= step; pilot.prev.z = pilot.pos.z; d = see(); }
      return d;
    };
    expect(wait(180, 1).markers).toEqual([]);
    expect(wait(120)).toMatchObject({ lesson: null, markers: [] });
    expect(wait(60)).toMatchObject({ lesson: { id: 'way.run', lead: '' }, markers: [{ kind: 'way' }] });
    s.reached = 1;
    expect(wait(6)).toMatchObject({ lesson: null, markers: [] });
    s.fellAt = w.tick;
    expect(wait(6)).toMatchObject({ lesson: { id: 'way.grapple', lead: 'You fell!' }, markers: [{ kind: 'way' }] });
  });
  it('counts something picked up as healing', () => {
    const { w } = scene(), { see } = watch(w);
    run(w);
    out(w, { t: 'pickup', at: vec(), amount: 20 });
    expect(see().beat.heal).toBe(1);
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
