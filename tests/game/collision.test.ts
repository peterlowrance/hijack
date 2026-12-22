import { describe, expect, it } from 'vitest';
import { cast } from '../../src/game/collision/cast';
import { moveCapsule } from '../../src/game/collision/capsule';
import { SolidGrid, type SolidDef } from '../../src/game/collision/solids';
import { Content } from '../../src/game/core/registry';
import type { Capsule } from '../../src/game/core/types';
import { vec, type Vec } from '../../src/game/core/vec';
import { spawn } from '../../src/game/core/world';
import { Rng } from '../../src/game/random';
import { add, scene } from './scene';

const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, yaw = 0, pitch = 0): SolidDef =>
  ({ c: vec(x, y, z), h: vec(hx, hy, hz), yaw, pitch, tag: 'wall' });
const body = (pos: Vec, radius = 0.4, height = 1.8, step = 0.45): Capsule =>
  ({ pos, prev: vec(), vel: vec(), radius, height, step, grounded: false, groundTicks: 0, airTicks: 0, groundNormal: vec(), wall: null, lip: null });
const FLOOR = box(0, -0.5, 0, 60, 0.5, 60);
const go = (g: SolidGrid, b: Capsule, x: number, z = 0): void => { b.vel.x = x; b.vel.z = z; b.vel.y -= 24 / 60; moveCapsule(g, b); };

describe('moving a capsule', () => {
  it('runs over box seams without a bump', () => {
    const tiles = Array.from({ length: 40 }, (_, i) => [-2, 0, 2].map((z) => box(i * 2, -0.5, z, 1, 0.5, 1))).flat();
    const g = new SolidGrid(tiles), b = body(vec(1));
    for (let i = 0; i < 360; i++) { go(g, b, 10, 0.3 * Math.sin(i / 9)); expect(b.grounded).toBe(true); expect(Math.abs(b.pos.y)).toBeLessThan(0.001); }
    expect(b.pos.x).toBeCloseTo(61, 1);
  });
  it('never passes through a thin wall, at any speed or angle', () => {
    for (const speed of [20, 45, 80, 120]) for (let k = 0; k < 50; k++) {
      const yaw = k * 0.02, g = new SolidGrid([FLOOR, box(10, 3, 0, 0.1, 3, 20, yaw)]), b = body(vec(0, 0.01));
      for (let i = 0; i < 120; i++) {
        go(g, b, speed);
        // Across and along the wall. Past its end the body may walk round it.
        const dx = b.pos.x - 10, across = Math.cos(yaw) * dx - Math.sin(yaw) * b.pos.z, along = Math.sin(yaw) * dx + Math.cos(yaw) * b.pos.z;
        if (Math.abs(along) > 19) break;
        expect(across, `${speed} m/s at ${yaw}`).toBeLessThan(0);
      }
    }
  });
  it('climbs stairs and ramps, and is blocked by a 1 m ledge', () => {
    const stairs = new SolidGrid([FLOOR, ...Array.from({ length: 10 }, (_, i) => box(5 + i * 0.6, (i + 1) * 0.15, 0, 0.3, (i + 1) * 0.15, 3))]);
    const a = body(vec());
    for (let i = 0; i < 200 && a.pos.x < 10.4; i++) { go(stairs, a, 10); expect(a.grounded, `at x ${a.pos.x}`).toBe(true); }
    expect(a.pos.y).toBeCloseTo(3, 1);
    const ledge = new SolidGrid([FLOOR, box(6, 0.5, 0, 1, 0.5, 5)]), b = body(vec());
    for (let i = 0; i < 120; i++) go(ledge, b, 10);
    expect(b.pos.x).toBeLessThan(5);
    const ramp = new SolidGrid([FLOOR, box(0, 0, -10, 3, 0.3, 8, 0, Math.PI / 6)]), c = body(vec(0, 0, 2));
    let top = 0;
    for (let i = 0; i < 130; i++) { go(ramp, c, 0, -10); if (c.pos.z > -16) expect(c.grounded).toBe(true); top = Math.max(top, c.pos.y); }
    expect(top).toBeGreaterThan(4);
  });
  it('walks everything up a ledge it is tall enough for, however slowly and from any angle, without bouncing', () => {
    const sizes = [
      { name: 'soldier', radius: 0.4, height: 1.8, step: 0.45, speeds: [1, 5.5, 10], ledges: [0.1, 0.2, 0.3, 0.45] },
      { name: 'titan', radius: 1.6, height: 6, step: 1.2, speeds: [2, 8], ledges: [0.3, 0.5, 0.8, 1.2] },
      { name: 'tesla walker', radius: 1.6, height: 6, step: 2.4, speeds: [8], ledges: [0.8, 1.6, 2.4] },
    ];
    for (const { name, radius, height, step, speeds, ledges } of sizes) for (const speed of speeds) for (const high of ledges) for (const angle of [0, 0.6, 1.1]) {
      const g = new SolidGrid([FLOOR, box(105, high / 2, 0, 100, high / 2, 90)]), b = body(vec(5 - radius - 0.5, 0, -20), radius, height, step), what = `${name} at ${speed} m/s, ${high} m, ${angle}`;
      let top = 0, drops = 0;
      for (let i = 0; i < 60 * (3 + (radius * 4) / speed / Math.cos(angle)); i++) {
        go(g, b, speed * Math.cos(angle), speed * Math.sin(angle));
        if (b.pos.y < top - 0.05) drops++;
        top = Math.max(top, b.pos.y);
        expect(b.grounded, what).toBe(true);
      }
      expect(b.pos.x, what).toBeGreaterThan(5 + radius);
      expect(b.pos.y, what).toBeCloseTo(high, 1);
      expect(drops, what).toBe(0);
    }
  });
  it('does not climb a ledge that is too tall, or one it only walks along', () => {
    const tall = new SolidGrid([FLOOR, box(20, 0.7, 0, 15, 0.7, 60)]), a = body(vec(0), 1.6, 6, 1.2);
    for (let i = 0; i < 120; i++) go(tall, a, 8);
    expect(a.pos.y).toBeCloseTo(0, 1);
    const kerb = new SolidGrid([FLOOR, box(20, 0.15, 0, 15, 0.15, 60)]), b = body(vec(4.6, 0, -20));
    for (let i = 0; i < 120; i++) go(kerb, b, 0, 8);
    expect(b.pos.y).toBeCloseTo(0, 1);
  });
  it('keeps 65 bodies inside a cluttered arena, the same way twice', () => {
    const play = () => {
      const r = new Rng(7, 'fuzz'), around = (n: number) => r.range(-n, n);
      const g = new SolidGrid([FLOOR, box(60, 10, 0, 1, 12, 60), box(-60, 10, 0, 1, 12, 60), box(0, 10, 60, 60, 12, 1), box(0, 10, -60, 60, 12, 1),
        ...Array.from({ length: 600 }, () => box(around(55), r.range(0, 6), around(55), r.range(0.5, 3.5), r.range(0.5, 3.5), r.range(0.5, 3.5), r.range(0, 6.28), r.next() < 0.2 ? 0.5 : 0))]);
      const all = Array.from({ length: 65 }, (_, i) => (i < 4 ? body(vec(around(50), 16, around(50)), 1.6, 6, 1.2) : body(vec(around(50), 12, around(50)))));
      for (let t = 0; t < 1200; t++) for (const b of all) {
        if (r.next() < 0.02) { b.vel = vec(around(25), r.next() < 0.4 ? 11 : b.vel.y, around(25)); }
        go(g, b, b.vel.x, b.vel.z);
      }
      return all.map((b) => b.pos);
    };
    const once = play();
    for (const p of once) expect(Math.max(Math.abs(p.x), Math.abs(p.z), -p.y * 600)).toBeLessThan(60);
    expect(play()).toEqual(once);
  });
});

describe('casting', () => {
  it('meets the nearest target first and stops at walls', () => {
    const { w } = scene(), far = add(w, 'trooper', vec(20)), near = add(w, 'trooper', vec(10));
    const shot = (o = {}) => cast(w, vec(0, 1, 0), vec(50, 1, 0), { team: 'player', ...o }).map((h) => h.target?.id ?? 'wall');
    expect(shot()).toEqual([near.id]);
    expect(shot({ pierce: 5 })).toEqual([near.id, far.id]);
    w.solids.add([box(15, 2, 0, 0.1, 2, 5)]);
    expect(shot({ pierce: 5 })).toEqual([near.id, 'wall']);
    expect(shot({ not: new Set([near.id]) })).toEqual(['wall']);
  });
  it('a slow shot finds the weak spot it was aimed at, not the body around it', () => {
    const { w } = scene(), def = Content.titans.get('minigun'), hatch = def.volumes.find((v) => v.part === 'hatch');
    const foe = spawn(w, { kind: 'titan', def: 'minigun', team: 'enemy', at: vec(0, 0, 0), hp: 900, volumes: def.volumes }), y = (hatch.a.y + hatch.b.y) / 2;
    for (const metres of [0.05, 0.3, 1, 20]) for (const radius of [0, 0.35, 0.8]) {
      let hit = null;
      for (let z = -12; z < 0 && !hit; z += metres) [hit] = cast(w, vec(hatch.a.x, y, z), vec(hatch.a.x, y, z + metres), { team: 'player', radius });
      expect([hit?.target, hit?.part], `${metres} m a tick, ${radius} wide`).toEqual([foe, 'hatch']);
    }
    // From straight above, it is whatever sticks up.
    expect(cast(w, vec(0, 20, 0), vec(0, 0, 0), { team: 'player' })[0].at.y).toBeCloseTo(Math.max(...def.volumes.filter((v) => Math.hypot(v.a.x, v.a.z) < v.r).map((v) => v.b.y + v.r)), 0);
  });
  it('a fat shot is generous to targets but cannot reach behind a wall', () => {
    const { w } = scene(), mob = add(w, 'trooper', vec(10, 0, 1));
    const shot = () => cast(w, vec(0, 1, 0), vec(50, 1, 0), { team: 'player', radius: 1 })[0]?.target ?? null;
    expect(shot()).toBe(mob);
    w.solids.add([box(9.3, 2, 0, 0.1, 2, 5)]);
    expect(shot()).toBe(null);
    w.solids.remove(1);
    expect(shot()).toBe(mob);
    // Nor through one that runs alongside.
    w.solids.add([box(10, 2, 0.4, 5, 2, 0.05)]);
    expect(shot()).toBe(null);
  });
});
