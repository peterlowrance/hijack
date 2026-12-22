import { describe, expect, it } from 'vitest';
import { takeTitan } from '../../src/game/core/holder';
import { stat } from '../../src/game/core/stats';
import { tell } from '../../src/game/core/triggers';
import { vec } from '../../src/game/core/vec';
import { drain, type World } from '../../src/game/core/world';
import { add, dash, driving, facing, lost, pass, scene } from './kit';

const slams = (w: World) => drain(w).flatMap((e) => (e.t === 'burst' ? [e.radius] : []));

describe('Bladed Feet', () => {
  it('takes the friction out of slides and cuts whoever you pass', () => {
    const { w, me } = scene('icebreaker.skates'), close = add(w, 'trooper', vec(1.5, 0, -3), 1000), far = add(w, 'trooper', vec(6, 0, -3), 1000);
    expect(stat(me, 'slide.friction')).toBe(0);
    for (let z = 0; z >= -6; z -= 1.5) tell(w, me, 'step', { at: vec(0, 0, z), mode: 'slide' });
    pass(w, 1 / 60);
    expect(lost(close)).toBeGreaterThanOrEqual(30);
    expect(lost(far)).toBe(0);
    for (let z = 0; z >= -6; z -= 1.5) tell(w, me, 'step', { at: vec(6, 0, z), mode: 'run' });
    pass(w, 1 / 60);
    expect(lost(far)).toBe(0);
  });
  it('turns a titan dash into a skate that cuts, for you and for the boss', () => {
    const { w, me, titan } = driving('skates'), mob = add(w, 'trooper', vec(0, 0, -20), 1000);
    dash(w, titan, vec(), vec(0, 0, -5));
    pass(w, 0.1);
    expect(stat(me, 'move.speed')).toBeCloseTo(1.8);
    titan.pos.z = -18; pass(w, 0.5);
    expect(lost(mob)).toBeGreaterThan(0);
    pass(w, 1.5);
    expect(stat(me, 'move.speed')).toBe(1);
    const b = facing('skates', 5);
    dash(b.w, b.boss, vec(0, 0, -20), vec(0, 0, -5)); pass(b.w, 0.1);
    expect(lost(b.pilot)).toBe(15);
  });
});

describe('Dead Weight', () => {
  /** Drops the pilot from a height, pressing slide in mid-air. */
  const plunge = (height: number, level = 1) => {
    const s = scene(['icebreaker.dead-weight', level]);
    s.pilot.pos.y = height; s.pilot.vel.x = 6;
    pass(s.w, 0.05, [s.pilot]);
    s.pilot.intent.slide = true;
    let grounded = 0, top = 0, down = false;
    pass(s.w, 1, [s.pilot], () => {
      grounded = Math.max(grounded, s.pilot.groundTicks);
      down ||= s.pilot.grounded;
      if (down) top = Math.max(top, s.pilot.pos.y);
    });
    return { ...s, grounded, top, radii: slams(s.w) };
  };
  it('drops, slams once and bounces before the landing could end a steal chain, keeping your speed', () => {
    const { pilot, grounded, top, radii } = plunge(6);
    expect(radii).toHaveLength(1);
    expect(grounded).toBeLessThan(10);
    expect(top).toBeGreaterThan(3.5);
    expect(pilot.vel.x).toBe(6);
  });
  it('slams wider after a longer fall, up to double', () => {
    const [low, high, top] = [plunge(3), plunge(12), plunge(40)].map((p) => p.radii[0]);
    expect(high).toBeGreaterThan(low);
    expect(top).toBeCloseTo(8);
  });
  it('makes a titan leap on stomp and slam where it lands, and boarding one mid-drop is no landing', () => {
    const { w, titan } = driving('dead-weight'), mob = add(w, 'trooper', vec(4, 0, 0), 1000);
    titan.intent.jump = true;
    let top = 0;
    pass(w, 2.5, [titan], () => { top = Math.max(top, titan.pos.y); });
    expect(top).toBeGreaterThan(4);
    expect(slams(w)).toHaveLength(1);
    expect(lost(mob)).toBeGreaterThanOrEqual(40);

    const s = scene('icebreaker.dead-weight'), t = add(s.w, 'titan', vec(), 900);
    t.grounded = true; s.pilot.pos.y = 10; s.pilot.intent.slide = true;
    pass(s.w, 0.05, [s.pilot]);
    expect(s.pilot.vel.y).toBeLessThan(-40);
    takeTitan(s.w, t); pass(s.w, 0.5, [t]);
    expect(slams(s.w)).toHaveLength(0);
  });
  it('gives the boss a leap that lands on you', () => {
    const { w, boss, pilot } = facing('dead-weight', 8);
    Object.assign(boss.intent, { jump: true, moveZ: 1 });
    pass(w, 0.5, [boss]);
    expect(lost(pilot)).toBe(0);
    pass(w, 1.5, [boss]);
    expect(lost(pilot)).toBeGreaterThan(40);
    expect(pilot.hp).toBeGreaterThan(0);
  });
});

describe('Ice Road', () => {
  it('runs ahead of the dash, speeds you up while you are on it, then melts', () => {
    const { w, me, pilot } = scene('icebreaker.ice-road');
    dash(w, pilot, vec(), vec(0, 0, -4)); pass(w, 0.6);
    /** Speed while walking at a spot. */
    const at = (x: number, z: number) => {
      pass(w, 0.6);
      tell(w, me, 'step', { at: vec(x, 0, z), mode: 'run' }); pass(w, 1 / 60);
      return stat(me, 'move.speed');
    };
    expect(at(0, -4)).toBeCloseTo(1.4);
    expect(at(0, -20)).toBeCloseTo(1.4);
    expect(at(12, -10)).toBe(1);
    pass(w, 4);
    expect(at(0, -4)).toBe(1);
    expect(w.zones).toHaveLength(0);
  });
  it('freezes who stands on it, not who jumps or stands beside it', () => {
    const { w, boss, pilot } = facing('ice-road', 20);
    dash(w, boss, vec(0, 0, -20), vec(0, 0, -14)); pass(w, 0.3);
    expect(pilot.status.has('frozen')).toBe(false);
    pass(w, 0.6);
    expect(pilot.status.has('frozen')).toBe(true);
    const up = facing('ice-road', 20);
    up.pilot.pos.y = 1.5;
    dash(up.w, up.boss, vec(0, 0, -20), vec(0, 0, -14)); pass(up.w, 2);
    expect(up.pilot.status.has('frozen')).toBe(false);
  });
  it('lies on the ground below an air dash, and stops at a wall', () => {
    const { w, pilot } = scene('icebreaker.ice-road');
    w.solids.add([{ c: vec(0, 10, -12), h: vec(10, 10, 0.5), tag: 'wall' }]);
    dash(w, pilot, vec(0, 8, 0), vec(0, 8, -4)); pass(w, 0.6);
    expect(w.zones).toHaveLength(2);
    for (const z of w.zones) { expect(z.at.y).toBeCloseTo(0, 1); expect(z.at.z).toBeGreaterThan(-12); }
  });
});
