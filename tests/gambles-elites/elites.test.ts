import { describe, expect, it } from 'vitest';
import { newWeapon, stepWeapon } from '../../src/game/core/firing';
import { cardText, Content } from '../../src/game/core/registry';
import { own, tell } from '../../src/game/core/triggers';
import { middle } from '../../src/game/collision/capsule';
import { vec } from '../../src/game/core/vec';
import { TITANS } from '../../src/game/core/vocab';
import type { Actor } from '../../src/game/core/types';
import type { World } from '../../src/game/core/world';
import { add, advance, aim, elite, fire, lost, settle, step, stolen, strike } from './scene';

const ELITES = Content.upgrades.all.filter((u) => u.kind === 'elite');

it('every titan has exactly one special, and every card prints', () => {
  expect(ELITES.map((e) => e.id.split('.')[0]).sort()).toEqual([...TITANS].sort());
  for (const def of ELITES) for (const level of [1, 3]) expect(cardText(def, own(def, level).v), def.id).not.toMatch(/[{}]|NaN/);
});

/** Hold the trigger and count the streams that leave on each shot. */
function volley(w: World, titan: Actor, s: ReturnType<typeof newWeapon>, shots: number): number[] {
  const streams: number[] = [];
  while (streams.length < shots) {
    w.events.length = 0;
    stepWeapon(w, titan, s, Content.titans.get('minigun').weapon, true);
    const n = w.events.filter((e) => e.t === 'tracer').length;
    if (n) streams.push(n);
    advance(w, 1 / 60);
  }
  return streams;
}
const spot = (x: number, z: number) => vec(x, 0, z);
const crowd = (w: World, n: number): Actor[] => Array.from({ length: n }, (_, i) => add(w, 'trooper', spot(i * 2.5 - 3, -9), 5000));

describe.each([1, 3])('at level %i', (level) => {
  const first = level === 1;

  it('Overspun Barrels: a held trigger splits into streams, letting go ends it', () => {
    const { w, titan } = elite('minigun.overspin', level), s = newWeapon('minigun');
    const after = first ? 10 : 6, streams = first ? 2 : 4;
    const got = volley(w, titan, s, 14);
    expect(got.slice(0, after)).toEqual(Array(after).fill(1));
    expect(got.slice(after)).toEqual(Array(14 - after).fill(streams));
    advance(w, 1);
    expect(volley(w, titan, s, 1)).toEqual([1]);
  });

  it('Overspun Barrels: stealing it mid-burst starts your own count', () => {
    const { w, titan } = stolen('minigun.overspin', level), s = newWeapon('minigun');
    expect(volley(w, titan, s, 12).at(-1)).toBeGreaterThan(1);
  });

  it('Aftershock Rail: the marked line explodes after a warning', () => {
    const { w, pilot, titan } = elite('railgun.aftershock', level);
    aim(titan, middle(pilot));
    fire(w, titan);
    expect(w.marks.length).toBeGreaterThan(2);
    advance(w, 0.6);
    expect(lost(pilot)).toBe(0);
    advance(w, 2);
    expect(lost(pilot)).toBeCloseTo(first ? 65 : 3 * 85);
  });

  it('Scorched Earth: footsteps set whoever stands in them on fire, for longer each level', () => {
    const { w, pilot, titan } = elite('furnace.scorched-earth', level);
    step(w, titan, pilot.pos);
    advance(w, 0.1);
    expect(pilot.status.has('burning')).toBe(true);
    advance(w, 4);
    expect(w.zones.length).toBe(first ? 0 : 1);
  });

  it('Scorched Earth: the stolen titan\'s ult leaves the area burning', () => {
    const { w, titan } = stolen('furnace.scorched-earth', level), far = add(w, 'trooper', spot(14, 0), 5000);
    tell(w, titan.holder, 'ultStrike', { action: 'ult', index: 0, at: vec(), radius: 18 });
    settle(w);
    advance(w, 0.1);
    expect(far.status.has('burning')).toBe(true);
  });

  it('Sky Spotter: shells fall where you stood, so moving dodges them', () => {
    const still = elite('artillery.spotter', level);
    fire(still.w, still.titan);
    advance(still.w, 1);
    expect(lost(still.pilot)).toBe(0);
    advance(still.w, 0.5);
    expect(lost(still.pilot)).toBeCloseTo(first ? 70 : 100);

    const moving = elite('artillery.spotter', level);
    fire(moving.w, moving.titan);
    moving.pilot.pos.x += 8;
    advance(moving.w, 1.5);
    expect(lost(moving.pilot)).toBe(0);
  });

  it('Sky Spotter: in your hands it shells several enemies at once', () => {
    const { w, titan } = stolen('artillery.spotter', level);
    const far = [0, 1, 2, 3, 4].map((i) => add(w, 'trooper', spot(i * 12 - 24, -30), 5000));
    fire(w, titan);
    advance(w, 1.5);
    expect(far.filter((t) => lost(t) > 0).length).toBe(first ? 2 : 4);
  });

  it('Blade Wave: cuts fly through a whole line of enemies', () => {
    const { w, titan } = stolen('duelist.blade-wave', level);
    const near = add(w, 'trooper', spot(0, -12), 5000), behind = add(w, 'trooper', spot(0, -18), 5000);
    aim(titan, middle(behind));
    fire(w, titan);
    expect(w.shots.length).toBe(first ? 1 : 3);
    advance(w, 1);
    expect(lost(near)).toBeGreaterThanOrEqual(first ? 60 : 90);
    expect(lost(behind)).toBeGreaterThanOrEqual(first ? 60 : 90);
  });

  it('Blade Wave: an elite\'s cut reaches the pilot from across the arena', () => {
    const { w, pilot, titan } = elite('duelist.blade-wave', level, spot(0, -25));
    aim(titan, middle(pilot));
    fire(w, titan);
    advance(w, 1);
    expect(lost(pilot)).toBeGreaterThan(0);
  });

  it('Payback Plating: enough damage sets off a shockwave that throws you back', () => {
    const { w, me, pilot, titan } = elite('bulwark.payback', level, spot(0, -8));
    const charge = first ? 260 : 160;
    strike(w, me, titan, charge - 10);
    settle(w);
    advance(w, 1);
    expect(lost(pilot)).toBe(0);
    strike(w, me, titan, 20);
    settle(w);
    advance(w, 0.5);
    expect(lost(pilot)).toBe(0);
    advance(w, 0.5);
    expect(lost(pilot)).toBeCloseTo(first ? 50 : 80);
    expect(pilot.vel.z).toBeGreaterThan(5);
  });

  it('Storm Crown: a walking elite zaps you, and stops once it stands idle', () => {
    const { w, pilot, titan } = elite('tesla.storm-crown', level, spot(0, -8));
    step(w, titan);
    advance(w, 0.1);
    expect(lost(pilot)).toBeGreaterThan(0);
    expect(pilot.status.has('shocked')).toBe(true);
    advance(w, 4);
    const was = lost(pilot);
    advance(w, 3);
    expect(lost(pilot)).toBe(was);
  });

  it('Storm Crown: your bolt jumps through more of the crowd each level', () => {
    const { w, titan } = stolen('tesla.storm-crown', level), them = crowd(w, 6);
    step(w, titan);
    advance(w, 0.5);
    expect(them.filter((t) => lost(t) > 0).length).toBe(first ? 4 : 6);
  });

  it('Cluster Bombs: bomblets on every throw, and a ring of them on the ult', () => {
    const { w, titan } = stolen('bomber.cluster-bombs', level), bomblets = first ? 2 : 4;
    aim(titan, spot(0, -11));
    const them = crowd(w, 3);
    fire(w, titan);
    expect(w.shots.length).toBe(bomblets);
    w.events.length = 0;
    advance(w, 2);
    expect(w.events.filter((e) => e.t === 'burst').length).toBe(bomblets);
    expect(them.some((t) => lost(t) > 0)).toBe(true);
    tell(w, titan.holder, 'ultStrike', { action: 'ult', index: 0, at: vec(), radius: 18 });
    settle(w);
    expect(w.shots.length).toBe(bomblets * 2);
  });
});
