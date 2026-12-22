import { describe, expect, it } from 'vitest';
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
