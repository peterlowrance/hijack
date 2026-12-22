import { describe, expect, it } from 'vitest';
import { stat } from '../../src/game/core/stats';
import { tell } from '../../src/game/core/triggers';
import { vec } from '../../src/game/core/vec';
import { drain, type World } from '../../src/game/core/world';
import { add, Btn, driving, facing, lost, onFoot, play } from './kit';

const blasts = (w: World, source: string) => drain(w).flatMap((e) => (e.t === 'burst' && e.source === `distiller.${source}` ? [e.radius] : []));

describe('Molten Boots', () => {
  it('erupts wider the harder you land, and burns whoever is there', () => {
    const jump = onFoot('molten-boots'), mob = add(jump.w, 'trooper', vec(2, 0, 0), 1000);
    play(jump.w, 1.2, { press: Btn.jump, hold: Btn.jump });
    const [hop] = blasts(jump.w, 'molten-boots');
    expect(mob.status.has('burning')).toBe(true);
    const drop = onFoot('molten-boots');
    drop.pilot.pos.y = 14; drop.pilot.grounded = false;
    play(drop.w, 2);
    const [fall] = blasts(drop.w, 'molten-boots');
    expect(hop).toBeGreaterThan(2);
    expect(fall).toBeGreaterThan(hop * 1.5);
  });
  it('piles flames up on soldiers who stay in the fire, never on a person', () => {
    const mine = driving('molten-boots'), mob = add(mine.w, 'trooper', vec(0, 0, -5), 1e5);
    mob.mass = 1e6;
    play(mine.w, 2, { press: Btn.jump });
    expect(mob.status.get('burning').stacks).toBeGreaterThan(2);
    const b = facing('molten-boots', 7);
    b.boss.intent.stomp = true;
    b.pilot.maxHp = b.pilot.hp = 1000;
    let most = 0;
    play(b.w, 2.5, { each: () => { b.pilot.pos = vec(); most = Math.max(most, b.pilot.status.get('burning')?.stacks ?? 0); } });
    expect(most).toBe(1);
  });
  it('leaves stairs and kerbs alone', () => {
    const { w, pilot, me } = onFoot('molten-boots');
    tell(w, me, 'land', { at: { ...pilot.pos }, speed: 4 }); play(w, 0.1);
    expect(blasts(w, 'molten-boots')).toHaveLength(0);
  });
  it('makes a titan stomp erupt once, for you and for the boss', () => {
    const { w } = driving('molten-boots');
    drain(w);
    play(w, 1, { press: Btn.jump });
    expect(blasts(w, 'molten-boots')).toEqual([9]);
    const b = facing('molten-boots', 7);
    b.boss.intent.stomp = true;
    play(b.w, 0.1); expect(lost(b.pilot)).toBe(0);
    play(b.w, 0.3); expect(b.pilot.status.has('burning')).toBe(true);
  });
});

describe('Runaway Boiler', () => {
  it('builds speed as you run, then knocks soldiers flying', () => {
    const { w, me, pilot } = onFoot('runaway-boiler'), mob = add(w, 'trooper', vec(1, 0, -45), 1000), early = add(w, 'trooper', vec(1, 0, -8), 1000);
    play(w, 1, { moveZ: 1 });
    expect(stat(me, 'move.speed')).toBeGreaterThan(1);
    expect(stat(me, 'move.speed')).toBeLessThan(1.4);
    expect(lost(early)).toBe(0);
    play(w, 1.9, { moveZ: 1 });
    expect(stat(me, 'move.speed')).toBeCloseTo(1.5);
    expect(Math.hypot(pilot.vel.x, pilot.vel.z)).toBeGreaterThan(14);
    play(w, 1.2, { moveZ: 1 });
    expect(lost(mob)).toBe(35);
    expect(Math.abs(mob.pos.x)).toBeGreaterThan(1.5);
  });
  it('survives a jump, and is lost by standing still', () => {
    const { w, me } = onFoot('runaway-boiler');
    play(w, 3, { moveZ: 1 });
    play(w, 0.9, { moveZ: 1, press: Btn.jump, hold: Btn.jump });
    expect(stat(me, 'move.speed')).toBeCloseTo(1.5);
    play(w, 1.6);
    expect(stat(me, 'move.speed')).toBe(1);
    play(w, 0.4, { moveZ: 1 });
    expect(stat(me, 'move.speed')).toBeLessThan(1.1);
  });
  it('turns a titan into a battering ram against another titan', () => {
    const { w, titan } = driving('runaway-boiler'), prey = add(w, 'titan', vec(3.6, 0, -38), 5000);
    play(w, 6, { moveZ: 1 });
    expect(titan.pos.z).toBeLessThan(-30);
    expect(lost(prey)).toBeGreaterThanOrEqual(105);
  });
  it('does the same for the boss once it has walked far enough', () => {
    const { w, boss, pilot } = facing('runaway-boiler', 40);
    boss.intent.moveZ = 1;
    play(w, 2); const slow = Math.hypot(boss.vel.x, boss.vel.z);
    play(w, 4);
    expect(Math.hypot(boss.vel.x, boss.vel.z)).toBeGreaterThan(slow * 1.2);
    play(w, 2);
    expect(lost(pilot)).toBeGreaterThanOrEqual(35);
  });
});

describe('Kettle Legs', () => {
  const apex = (id: string, level: number, hold = Btn.jump) => {
    const s = onFoot(id, level), mob = add(s.w, 'trooper', vec(1.5, 0, 0), 1000);
    let top = 0;
    play(s.w, 1.6, { press: Btn.jump, hold, each: () => { top = Math.max(top, s.pilot.pos.y); } });
    return { ...s, mob, top };
  };
  it('jumps about 80% higher and scalds who was next to you', () => {
    const plain = apex('molten-boots', 1), high = apex('kettle-legs', 1), higher = apex('kettle-legs', 3);
    expect(high.top / plain.top).toBeGreaterThan(1.6);
    expect(high.top / plain.top).toBeLessThan(2);
    expect(higher.top).toBeGreaterThan(high.top + 0.8);
    expect(blasts(high.w, 'kettle-legs')).toHaveLength(1);
    expect(lost(high.mob)).toBe(30);
  });
  it('works on the double jump too', () => {
    const { w } = onFoot('kettle-legs');
    play(w, 0.6, { press: Btn.jump, hold: Btn.jump });
    play(w, 0.3, { press: Btn.jump, hold: Btn.jump });
    expect(blasts(w, 'kettle-legs')).toHaveLength(2);
  });
  it('turns a titan dash into a leap over things, with a slam at the end', () => {
    const { w, titan } = driving('kettle-legs'), prey = add(w, 'titan', vec(5, 0, -25), 5000);
    let top = 0;
    play(w, 2.2, { press: Btn.dash, moveZ: 1, each: () => { top = Math.max(top, titan.pos.y); } });
    expect(top).toBeGreaterThan(3.5);
    expect(titan.pos.z).toBeLessThan(-18);
    expect(blasts(w, 'kettle-legs')).toHaveLength(2);
    expect(lost(prey)).toBeGreaterThanOrEqual(100);
  });
  it('brings the boss down where it dashed at you, and running aside saves you', () => {
    const stay = facing('kettle-legs', 27), run = facing('kettle-legs', 27);
    for (const [s, x] of [[stay, 0], [run, 1]] as const) {
      Object.assign(s.boss.intent, { moveX: 0, moveZ: 1, dash: true });
      play(s.w, 0.1, { moveX: x }); s.boss.intent.dash = false; s.boss.intent.moveZ = 0;
      play(s.w, 1.9, { moveX: x });
    }
    expect(lost(stay.pilot)).toBeGreaterThan(20);
    expect(stay.pilot.alive).toBe(true);
    expect(lost(run.pilot)).toBe(0);
  });
});
