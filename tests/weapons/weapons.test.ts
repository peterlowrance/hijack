// What a player would notice about each pilot gun. Bodies mostly stand still here:
// only shots, tow lines, timers and damage move on, so no other module can interfere.
import { describe, expect, it } from 'vitest';
import { middle } from '../../src/game/collision/capsule';
import { SolidGrid } from '../../src/game/collision/solids';
import { stepDoomed } from '../../src/game/core/damage';
import { stepEffects } from '../../src/game/core/effects';
import { newWeapon, stepWeapon } from '../../src/game/core/firing';
import { Content } from '../../src/game/core/registry';
import { stepWorld } from '../../src/game/core/step';
import { Btn, NO_INPUT } from '../../src/game/input';
import { giveGun } from '../../src/game/player/guns';
import type { Actor, WeaponState } from '../../src/game/core/types';
import { dist, pitchOf, sub, vec, yawOf, type Vec } from '../../src/game/core/vec';
import { GUNS, type GunId } from '../../src/game/core/vocab';
import { drain, eyeOf, type World } from '../../src/game/core/world';
import { add, lost, scene, settle } from '../game/scene';

function arm(id: GunId) {
  const s = scene(), def = Content.weapons.get(id), gun = newWeapon(id, def.mag);
  return { ...s, def, gun };
}
type Armed = ReturnType<typeof arm>;

function aim({ pilot }: Armed, at: Vec): void {
  const to = sub(at, eyeOf(pilot));
  pilot.intent.yaw = yawOf(to);
  pilot.intent.pitch = pitchOf(to);
}
/** One tick with the trigger held or not. Whoever shoots here reloads the moment the gun is empty. */
function tick({ w, pilot, gun, def }: Armed, held = false): void {
  w.tick++;
  stepWeapon(w, pilot, gun, def, held, { reload: gun.ammo <= 0 });
  stepEffects(w);
  stepDoomed(w);
  settle(w);
}
const wait = (s: Armed, seconds: number): void => { for (let i = 0; i < seconds * 60; i++) tick(s); };
/** One trigger pull: a tap, or a full draw and release. */
function pull(s: Armed, seconds = s.def.trigger === 'charge' ? 1.1 : 0): void {
  tick(s, true);
  for (let i = 1; i < seconds * 60; i++) tick(s, true);
  tick(s);
}
const soldier = (w: World, x: number, z: number, hp = 30): Actor => add(w, 'trooper', vec(x, 0, z), hp);

/** Keeps shooting at a body until `done`, and returns the seconds it took. */
function shootUntil(s: Armed, target: Actor, done: () => boolean): number {
  const start = s.w.tick;
  while (!done() && s.w.tick - start < 60 * 30) {
    aim(s, middle(target));
    const gun: WeaponState = s.gun;
    tick(s, s.def.trigger !== 'charge' || gun.charge < 1);
  }
  return (s.w.tick - start) / 60;
}

describe('every pilot gun', () => {
  it('exists, and says what it does', () => {
    for (const id of GUNS) expect(Content.weapons.get(id).text.length, id).toBeGreaterThan(20);
  });
  it('drops a soldier 6 metres away within a second and a half', () => {
    for (const id of GUNS) {
      const s = arm(id), t = soldier(s.w, 0, -6);
      expect(shootUntil(s, t, () => !t.alive), id).toBeLessThan(1.5);
    }
  });
  it('brings a titan to its knees while leaving most of the hull to steal', () => {
    for (const id of GUNS) {
      const s = arm(id), t = add(s.w, 'titan', vec(0, 0, -12), 900);
      const seconds = shootUntil(s, t, () => t.kneelUntil > s.w.tick);
      expect(seconds, id).toBeGreaterThan(2);
      expect(seconds, id).toBeLessThan(12);
      expect(t.hp, id).toBeGreaterThan(900 * 0.75);
    }
  });
});

describe('Shotgun', () => {
  it('kills outright up close', () => {
    const s = arm('shotgun'), t = soldier(s.w, 0, -4);
    aim(s, middle(t));
    pull(s);
    expect(t.alive).toBe(false);
  });
  it('drags a survivor from mid range to your feet', () => {
    const s = arm('shotgun'), t = soldier(s.w, 0, -15, 100);
    aim(s, middle(t));
    pull(s);
    expect(lost(t)).toBeGreaterThan(0);
    wait(s, 0.8);
    expect(dist(t.pos, s.pilot.pos)).toBeLessThan(3.5);
  });
  it('cannot drag a titan, or you to it', () => {
    const s = arm('shotgun'), t = add(s.w, 'titan', vec(0, 0, -12), 900);
    aim(s, middle(t));
    pull(s);
    expect([t.tow, s.pilot.tow]).toEqual([null, null]);
  });
});

describe('Burst Rifle', () => {
  it('puts three rounds out per pull, all where you aim, and nothing explodes', () => {
    const s = arm('burst'), t = soldier(s.w, 0, -20, 200), beside = soldier(s.w, 2, -20, 200);
    aim(s, middle(t));
    pull(s);
    wait(s, 0.3);
    expect(lost(t)).toBeCloseTo(51 * 0.53, 5);
    expect(lost(beside)).toBe(0);
    expect(s.gun.ammo).toBe(9);
  });
  it('follows your aim within a pull', () => {
    const s = arm('burst'), t = soldier(s.w, 0, -20, 200);
    aim(s, middle(t));
    pull(s);
    aim(s, vec(0, 30, -20));
    wait(s, 0.3);
    expect(lost(t)).toBeCloseTo(17 * 0.53, 5);
  });
  it('leaves a rifleman staggering, not dead, and does a titan full damage', () => {
    const s = arm('burst'), t = soldier(s.w, 0, -20, 30), titan = add(s.w, 'titan', vec(30, 0, -20), 900);
    s.gun.mark = 2;
    aim(s, middle(t));
    pull(s);
    wait(s, 0.3);
    expect([t.alive, t.dazedUntil > s.w.tick]).toEqual([true, true]);
    wait(s, 0.3);
    aim(s, middle(titan));
    pull(s);
    wait(s, 0.3);
    expect(titan.stagger).toBeCloseTo(17 * 1.25 * 3, 0);
  });
  it('sounds and flashes three times a pull, but counts as one shot', () => {
    const s = arm('burst');
    drain(s.w);
    pull(s);
    wait(s, 0.3);
    expect(drain(s.w).filter((e) => e.t === 'fired').map((e) => e.t === 'fired' && (e.nth ?? 0))).toEqual([0, 1, 2]);
    expect(s.gun.ammo).toBe(9);
  });
});

describe('Hand Cannon', () => {
  it('ricochets off a wall into an enemy you did not aim at', () => {
    const s = arm('handcannon'), t = soldier(s.w, 5, -18, 200);
    s.w.solids = new SolidGrid([{ c: vec(0, -1, 0), h: vec(100, 1, 100), tag: 'ground' }, { c: vec(0, 3, -21), h: vec(10, 3, 1), tag: 'wall' }]);
    aim(s, vec(0, 1.6, -20));
    pull(s);
    expect(lost(t)).toBe(70);
  });
  it('cannot ricochet to somebody behind cover', () => {
    const s = arm('handcannon'), t = soldier(s.w, 0, -30, 200);
    s.w.solids = new SolidGrid([{ c: vec(0, -1, 0), h: vec(100, 1, 100), tag: 'ground' }, { c: vec(0, 3, -21), h: vec(10, 3, 1), tag: 'wall' }]);
    aim(s, vec(0, 1.6, -20));
    pull(s);
    expect(lost(t)).toBe(0);
  });
});

describe('Grenade Launcher', () => {
  it('clears a whole group with one grenade', () => {
    const s = arm('grenade'), group = [soldier(s.w, 0, -14), soldier(s.w, 2, -14), soldier(s.w, -2, -15)];
    aim(s, vec(0, 3, -14));
    pull(s);
    wait(s, 2);
    expect(group.map((a) => a.alive)).toEqual([false, false, false]);
  });
  it('can be banked off a wall into somebody', () => {
    const s = arm('grenade'), t = soldier(s.w, 1, -10, 500);
    s.w.solids = new SolidGrid([{ c: vec(0, -1, 0), h: vec(100, 1, 100), tag: 'ground' }, { c: vec(6, 3, -8), h: vec(1, 3, 8), tag: 'wall' }]);
    aim(s, vec(5, 3, -6));
    pull(s);
    wait(s, 2);
    expect(lost(t)).toBeGreaterThan(0);
  });
  it('throws you into the air when fired at your feet, without hurting you', () => {
    // The one test that moves the pilot, so it goes through the real controller.
    const { w, pilot } = scene();
    giveGun(w, 'grenade');
    for (let i = 0; i < 40; i++) stepWorld(w, NO_INPUT);
    let top = 0;
    for (let i = 0; i < 90; i++) {
      stepWorld(w, { ...NO_INPUT, pitch: -1.5, held: i < 3 ? Btn.fire : 0, pressed: i === 0 ? Btn.fire : 0 });
      top = Math.max(top, pilot.pos.y);
    }
    expect(top).toBeGreaterThan(2.5);
    expect(lost(pilot)).toBe(0);
  });
});

describe('Explosive Bow', () => {
  it('a quick tap is a weak arrow that never explodes', () => {
    const s = arm('bow'), t = soldier(s.w, 0, -10, 200), beside = soldier(s.w, 2, -10, 200);
    aim(s, middle(t));
    pull(s, 0);
    wait(s, 2);
    expect(lost(t)).toBeLessThan(25);
    expect(lost(beside)).toBe(0);
  });
  it('a full draw sticks, then explodes where its victim has got to', () => {
    const s = arm('bow'), t = soldier(s.w, 0, -20, 500), there = soldier(s.w, 12, -20, 200);
    aim(s, middle(t));
    pull(s);
    wait(s, 0.4);
    expect(lost(t)).toBe(50);
    t.pos = vec(10, 0, -20);
    wait(s, 1);
    expect(lost(t)).toBe(150);
    expect(lost(there)).toBe(100);
  });
  it('a full draw into the floor still goes off among them', () => {
    const s = arm('bow'), t = soldier(s.w, 2, -12, 200);
    aim(s, vec(0, 0, -12));
    pull(s);
    wait(s, 0.3);
    expect(lost(t)).toBe(0);
    wait(s, 1.2);
    expect(lost(t)).toBe(100);
  });
});

describe('Rocket Launcher', () => {
  it('flies straight, and hits what it is aimed at from far off', () => {
    const s = arm('rpg'), t = soldier(s.w, 0, -60, 500);
    aim(s, middle(t));
    pull(s);
    const start = { ...s.w.shots[0].vel };
    wait(s, 0.5);
    expect(s.w.shots[0].vel).toEqual(start);
    wait(s, 1.5);
    expect(lost(t)).toBeCloseTo(95 * 1.4, 5);
  });
  it('clears a whole group with one rocket', () => {
    const s = arm('rpg'), group = [soldier(s.w, 0, -14, 45), soldier(s.w, 3, -14, 45), soldier(s.w, -3, -16, 45)];
    aim(s, middle(group[0]));
    pull(s);
    wait(s, 1);
    expect(group.map((a) => a.alive)).toEqual([false, false, false]);
  });
  it('does not hurt whoever fires it at a wall in front of them', () => {
    const s = arm('rpg');
    s.w.solids = new SolidGrid([{ c: vec(0, -1, 0), h: vec(100, 1, 100), tag: 'ground' }, { c: vec(0, 3, -3), h: vec(5, 3, 1), tag: 'wall' }]);
    aim(s, vec(0, 1.6, -2));
    pull(s);
    wait(s, 1);
    expect(s.w.shots.length).toBe(0);
    expect(lost(s.pilot)).toBe(0);
  });
});

it('a gun of a higher mark hits harder', () => {
  const s = arm('burst'), t = soldier(s.w, 0, -20, 500);
  s.gun.mark = 3;
  aim(s, middle(t));
  pull(s);
  wait(s, 0.3);
  expect(lost(t)).toBeCloseTo(17 * 1.5 * 0.53 * 3, 5);
});
