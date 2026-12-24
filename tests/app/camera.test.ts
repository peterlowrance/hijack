import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { newBossRig } from '../../src/game/boss/rig';
import { CameraRig } from '../../src/render/camera';
import type { Frame } from '../../src/render/part';
import { takeTitan } from '../../src/game/core/holder';
import { vec } from '../../src/game/core/vec';
import { createWorld, spawn, type World } from '../../src/game/core/world';
import { setMode } from '../../src/game/player/mode';

const STILL = { yaw: 0, pitch: 0 };
function setup() {
  const w = createWorld({ seed: 1 }), rig = new CameraRig();
  const frame = (alpha: number, dt = 1 / 60, look = STILL) =>
    rig.sync({ w: w as unknown as Frame['w'], alpha, dt, gameDt: dt, time: 0, camera: rig.camera }, look);
  return { w, rig, frame, pilot: w.player.pilot };
}
const titan = (w: World) => spawn(w, { kind: 'titan', def: 'minigun', team: 'enemy', at: vec(0, 0, -5), hp: 900 });

describe('camera', () => {
  it('moves smoothly between ticks but turns with the mouse at once', () => {
    const { rig, frame, pilot } = setup();
    pilot.pos.x = 1;
    frame(0.25);
    expect(rig.camera.position.x).toBeCloseTo(0.25, 2);
    frame(0.75, 1 / 60, { yaw: 1.2, pitch: 0.3 });
    expect(rig.camera.position.x).toBeCloseTo(0.75, 2);
    expect(rig.camera.rotation.y).toBeCloseTo(1.2, 2);
    expect(rig.camera.rotation.x).toBeCloseTo(0.3, 2);
  });

  it('stays glued to a walking titan while hanging on to it', () => {
    const { w, rig, frame, pilot } = setup(), t = titan(w);
    setMode(w, { k: 'latched', titan: t, rip: 0, need: 36, sure: false });
    // The pilot only has a current position; blending it separately would jitter by half a step.
    Object.assign(t.prev, vec(0, 0, -5)); Object.assign(t.pos, vec(2, 0, -5));
    Object.assign(pilot.pos, vec(2, 3, -4)); Object.assign(pilot.prev, vec(-9, 3, -4));
    for (const alpha of [0.1, 0.5, 0.9]) {
      frame(alpha);
      expect(rig.camera.position.x).toBeCloseTo(2 * alpha, 1);
    }
  });

  it('glides into a new place instead of jumping, and gets there', () => {
    const { w, rig, frame, pilot } = setup(), t = titan(w);
    frame(1);
    const from = rig.camera.position.clone();
    Object.assign(pilot.pos, vec(0, 3, -3.4)); Object.assign(pilot.prev, pilot.pos);
    setMode(w, { k: 'latched', titan: t, rip: 0, need: 36, sure: false });
    frame(1);
    expect(rig.camera.position.distanceTo(from)).toBeLessThan(0.8);
    for (let i = 0; i < 30; i++) frame(1);
    expect(rig.camera.position.z).toBeCloseTo(-3.4, 1);
  });

  it('looks out from the eye that shots start from once seated', () => {
    const { w, rig, frame } = setup(), t = titan(w);
    t.grounded = false;
    takeTitan(w, t);
    setMode(w, { k: 'titan', titan: t, code: null });
    for (let i = 0; i < 60; i++) frame(1);
    const { x, y, z } = rig.camera.position;
    expect([x, y, z].map((n) => +n.toFixed(2))).toEqual([t.pos.x, t.pos.y + t.eye, t.pos.z]);
  });

  it('does not shake, tilt or kick when shake is turned off, except to dip', () => {
    const { rig, frame } = setup();
    rig.shake = 0;
    frame(1);
    const { x, z } = rig.camera.position;
    rig.addTrauma(1);
    for (let i = 0; i < 10; i++) {
      frame(1);
      expect(rig.camera.position.x).toBe(x);
      expect(rig.camera.position.z).toBe(z);
      expect(rig.camera.rotation.z).toBeCloseTo(0);
    }
  });

  it('knows which side a blow came from', () => {
    const { rig, frame } = setup();
    frame(1);
    expect(rig.bearing({ x: 0, z: -10 })).toBeCloseTo(0);
    expect(rig.bearing({ x: 10, z: 0 })).toBeCloseTo(Math.PI / 2);
    expect(rig.bearing({ x: -10, z: 0 })).toBeCloseTo(-Math.PI / 2);
  });
});

describe('hanging on to a loose part of a boss', () => {
  const IN = { yaw: Math.PI, pitch: 0 };
  function tearing() {
    const { w, rig, frame, pilot } = setup();
    const boss = spawn(w, { kind: 'boss', def: 'icebreaker', team: 'enemy', at: vec(), hp: 1000 }), at = vec(0, 7, -3), volume = { a: vec(0, 6, -3), b: vec(0, 8, -3), r: 1 };
    const point = { at: [volume] }, lock = { code: 'WASD', typed: 0, from: 0, until: 240, lockedUntil: 0, hitAt: -Infinity, missedAt: -Infinity, openAt: null };
    boss.boss = newBossRig();
    Object.assign(pilot.pos, vec(0, 7 - pilot.eye, -5.4)); Object.assign(pilot.prev, pilot.pos);
    setMode(w, { k: 'ripPart', boss, part: 'icebreaker.harpoon', at, rip: 0, need: 0, point: point as never, spot: 0, turn: 0, lock });
    return { w, rig, frame, boss, pilot };
  }
  const ahead = (rig: CameraRig) => rig.camera.getWorldDirection(new THREE.Vector3());

  it('looks at the part, a little under it, and lets the mouse turn the head only so far', () => {
    const { rig, frame } = tearing();
    for (let i = 0; i < 60; i++) frame(1, 1 / 60, IN);
    expect(ahead(rig).z).toBeGreaterThan(0.9);
    for (let i = 0; i < 60; i++) frame(1, 1 / 60, { yaw: 0, pitch: 1.4 });
    expect(ahead(rig).z).toBeGreaterThan(0.75);
  });

  it('goes along when the boss throws the part about, but not into a wall', () => {
    const { w, rig, frame } = tearing(), thrown = new THREE.Vector3(1.5, 7, -3);
    rig.partAt = (_, __, ___, out) => { out.copy(thrown); return true; };
    for (let i = 0; i < 90; i++) frame(1, 1 / 60, IN);
    expect(rig.camera.position.x).toBeGreaterThan(1.2);
    w.solids = { ...w.solids, ray: (_: unknown, way: { x: number; y: number; z: number }) => ({ dist: 0.5, normal: vec(-way.x, -way.y, -way.z) }) } as never;
    for (let i = 0; i < 90; i++) frame(1, 1 / 60, IN);
    expect(rig.camera.position.distanceTo(new THREE.Vector3(0, 7, -5.4))).toBeLessThan(0.35);
  });

  it('keeps still through all of it when shake is turned off', () => {
    const { w, rig, frame } = tearing(), tear = { t: 'tear', boss: 1, part: 'icebreaker.harpoon', slot: 'arm', key: 'W', at: vec() } as const;
    rig.shake = 0;
    for (let i = 0; i < 60; i++) frame(1, 1 / 60, IN);
    const { x, z } = rig.camera.position, { x: pitch, y: yaw } = rig.camera.rotation;
    for (const stage of ['key', 'wrong'] as const) for (let i = 0; i < 12; i++) {
      if (!i) rig.event({ ...tear, stage, typed: 1 }, w as never);
      frame(1, 1 / 60, IN);
      expect([rig.camera.position.x, rig.camera.position.z, rig.camera.rotation.z].map((n, k) => Math.abs(n - [x, z, 0][k]) < 0.01)).toEqual([true, true, true]);
      expect(Math.abs(rig.camera.rotation.x - pitch) + Math.abs(rig.camera.rotation.y - yaw)).toBeLessThan(0.05);
    }
  });

  it('says where the head points, so that the view does not jump when you let go, and draws nothing between you and the part', () => {
    const { w, rig, frame } = tearing();
    for (let i = 0; i < 60; i++) frame(1, 1 / 60, IN);
    expect(rig.camera.near).toBeGreaterThan(0.5);
    expect(rig.camera.near).toBeLessThan(rig.camera.position.distanceTo(new THREE.Vector3(0, 7, -3)) - 1);
    for (let i = 0; i < 10; i++) frame(1, 1 / 60, { yaw: IN.yaw - 1, pitch: 0 });
    const { held } = rig, before = ahead(rig);
    setMode(w, { k: 'foot' });
    frame(1, 1 / 60, held);
    expect(ahead(rig).angleTo(before)).toBeLessThan(0.06);
    expect(rig.held).toBeNull();
    expect(rig.camera.near).toBeLessThan(0.1);
  });

  it('is level again at once when the part comes off', () => {
    const { w, rig, frame } = tearing(), tear = { t: 'tear', boss: 1, part: 'icebreaker.harpoon', slot: 'arm', key: 'W', at: vec() } as const;
    for (let typed = 1; typed < 4; typed++) { rig.event({ ...tear, stage: 'key', typed }, w as never); frame(1, 1 / 60, IN); frame(1, 1 / 60, IN); }
    expect(Math.abs(rig.camera.rotation.z)).toBeGreaterThan(0.005);
    rig.event({ ...tear, stage: 'torn', typed: 4 }, w as never);
    setMode(w, { k: 'foot' });
    rig.trauma = 0;
    frame(1, 1 / 60, IN);
    expect(rig.camera.rotation.z).toBeCloseTo(0, 3);
  });
});
