import { expect, it } from 'vitest';
import { stun } from '../../src/game/core/stun';
import { vec } from '../../src/game/core/vec';
import { hatchOf } from '../../src/game/player/steal';
import { spawnTitan } from '../../src/game/titan/spawn';
import { pitchOf, sub, yawOf } from '../../src/game/core/vec';
import { eyeOf } from '../../src/game/core/world';
import { aimsAt, leapDue } from '../../src/ui/hud/leap';
import { scene } from '../game/scene';

function flight() {
  const { w, pilot } = scene(), t = spawnTitan(w, 'bulwark', vec(0, 0, -18));
  w.tick = 600;
  stun(w, t, w.tick + 360);
  Object.assign(pilot, { pos: vec(0, 14, 0), prev: vec(0, 14, 0), vel: vec(0, 6, 0), grounded: false, yaw: 0, pitch: 0 });
  return { w, pilot, t, launched: w.tick - 60 };
}
it('stops the picture on the second flight, not the first, and only once', () => {
  const { w, t, launched } = flight();
  expect(leapDue(w, launched, { launch: 1 })).toBeNull();
  expect(leapDue(w, launched, { launch: 2 })).toBe(t);
  expect(leapDue(w, launched, { launch: 3 })).toBe(t);
  expect(leapDue(w, launched, { launch: 3, leap: 1 })).toBeNull();
  // Somebody who has done it already does not need it.
  expect(leapDue(w, launched, { launch: 3, stayup: 1 })).toBeNull();
});
it('only with a stunned titan in reach, in the air, and once the wreck has gone off', () => {
  const { w, pilot, t, launched } = flight(), due = () => leapDue(w, launched, { launch: 2 });
  expect(leapDue(w, w.tick - 10, { launch: 2 })).toBeNull();
  t.kneelUntil = 0; expect(due()).toBeNull();
  t.kneelUntil = w.tick + 20; expect(due()).toBeNull();
  t.kneelUntil = w.tick + 360; expect(due()).toBe(t);
  t.pos.z = -60; expect(due()).toBeNull();
  t.pos.z = -18; pilot.grounded = true; expect(due()).toBeNull();
});
it('waits for the top of the flight when that titan is behind you', () => {
  const { w, pilot, t, launched } = flight(), due = () => leapDue(w, launched, { launch: 2 });
  pilot.yaw = Math.PI; expect(due()).toBeNull();
  pilot.vel.y = 0; expect(due()).toBe(t);
  pilot.vel.y = -14; expect(due()).toBeNull();
});
it('lets go when the grapple would really catch it', () => {
  const { w, pilot, t } = flight(), to = sub(hatchOf(t), eyeOf(pilot));
  expect(aimsAt(w, t, yawOf(to), pitchOf(to))).toBe(true);
  expect(aimsAt(w, t, yawOf(to) + 0.5, pitchOf(to))).toBe(false);
});
