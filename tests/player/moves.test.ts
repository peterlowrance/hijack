import { describe, expect, it } from 'vitest';
import { give } from '../../src/game/core/triggers';
import { glue } from '../../src/game/core/define';
import { applyStatus } from '../../src/game/core/status';
import type { UpgradeDef } from '../../src/game/core/types';
import { vec } from '../../src/game/core/vec';
import { PILOT } from '../../src/game/player/tuning';
import { hear, play, titan, trooper, type Pad } from './pad';

const RIGHT = -Math.PI / 2;
const wall = (x: number, y: number, z: number, hx: number, hy: number, hz: number) => ({ c: vec(x, y, z), h: vec(hx, hy, hz), tag: 'wall' as const });
const highest = (p: Pad, ticks: number): number => { let top = -99; p.tick(ticks, () => { top = Math.max(top, p.me.pos.y); }); return top; };

describe('running', () => {
  it('is at full speed almost at once, stops short, and follows the view', () => {
    const p = play().go(0, 1).tick(10);
    expect(p.speed).toBeCloseTo(PILOT.run, 1);
    p.yaw = RIGHT; p.tick(20);
    expect(p.me.vel.x).toBeCloseTo(10, 1); expect(p.me.vel.z).toBeCloseTo(0, 1);
    expect(p.go(0, 0).tick(12).speed).toBe(0);
  });
  it('a crowd slows you and never stops you; a titan is solid', () => {
    const p = play();
    for (let i = 0; i < 12; i++) trooper(p, vec((i % 3) - 1, 0, -4 - i), 1e5);
    p.go(0, 1).tick(120);
    expect(p.me.pos.z).toBeLessThan(-14);
    const q = play();
    titan(q, vec(0, 0, -8));
    q.go(0, 1).tick(120);
    expect(q.me.pos.z).toBeGreaterThan(-6.2);
  });
  it('every jump is told to the build and the view, and says what kind it was', () => {
    const p = play(), jumps = hear(p, 'jump');
    p.down('jump').tick(12).up('jump').tick(2).down('jump').tick(3);
    expect(jumps.map((j) => j.what)).toEqual(['jump', 'double']);
    const q = play([wall(4, 6, 0, 0.5, 6, 30)], vec(3)), kicks = hear(q, 'jump');
    q.yaw = RIGHT / 2; q.go(0, 1).down('jump').tick(12).up('jump').tick(8).down('jump').tick(3);
    expect(kicks.map((j) => j.what)).toEqual(['jump', 'wall']);
    expect(q.saw('move').filter((e) => e.what === 'jump')).toHaveLength(2);
  });
  it('frozen feet do not move', () => {
    const p = play(), foe = trooper(p, vec(80), 1e5);
    p.go(0, 1).tick(10);
    const { z } = p.me.pos;
    applyStatus(p.w, foe.holder, p.me, 'frozen');
    p.tick(10);
    expect(p.me.pos.z).toBeCloseTo(z, 1);
  });
});

describe('jumping', () => {
  it('holding Space jumps higher than a tap, and a second press jumps again, once', () => {
    const full = highest(play().down('jump'), 60), tap = highest(play().tap('jump'), 60);
    expect(full).toBeGreaterThan(1.6); expect(full).toBeLessThan(2.1);
    expect(tap).toBeLessThan(full * 0.75);
    const p = play().down('jump').tick(20).up('jump').tick().down('jump');
    expect(highest(p, 60)).toBeGreaterThan(2.8);
    const q = play().down('jump').tick(20).up('jump').tick().tap('jump').tick(5).tap('jump').tick(5).tap('jump').tick(5);
    expect(q.saw('move').filter((e) => e.what === 'double')).toHaveLength(1);
  });
  it('forgives a jump just after the edge and just before the landing', () => {
    const p = play([wall(0, 1.5, 0, 3, 1.5, 3)], vec(0, 3, 0)).go(0, 1);
    p.until(() => !p.me.grounded, 2);
    p.tick(3).down('jump').tick(2);
    expect(p.saw('move').map((e) => e.what)).toContain('jump');
    expect(p.p.jumps).toBe(0);
    p.up('jump').until(() => p.me.vel.y < 0, 2);
    p.tap('jump').tick();                              // the double jump, spent
    p.until(() => p.me.vel.y < 0 && p.me.pos.y < 0.8, 3);
    const jumps = p.saw('move').filter((e) => e.what === 'jump').length;
    p.down('jump').tick(8);
    expect(p.saw('move').filter((e) => e.what === 'jump')).toHaveLength(jumps + 1);
  });
  it('a double jump turns your speed to where you push', () => {
    const p = play().go(0, 1).tick(20).down('jump').tick(20).up('jump').tick().go(1, 0).down('jump').tick();
    expect(p.me.vel.x).toBeGreaterThan(6);
    expect(p.speed).toBeGreaterThan(9);
  });
});

describe('momentum', () => {
  it('a slide is faster than a run, and jumping out of it keeps the speed until you land', () => {
    const p = play().go(0, 1).tick(20).down('slide').tick(2);
    expect(p.speed).toBeGreaterThan(12);
    expect(p.me.height).toBe(PILOT.low);
    p.down('jump').tick(1).up('slide');
    const fast = p.speed;
    p.tick(30);
    expect(p.me.grounded).toBe(false);
    expect(p.speed).toBeCloseTo(fast, 1);
    expect(p.me.height).toBe(PILOT.tall);
    p.until(() => p.me.grounded, 2);
    expect(p.tick(3).speed).toBeGreaterThan(11);       // it fades on the ground, it does not vanish
    expect(p.tick(40).speed).toBeCloseTo(10, 1);
  });
  it('sliding downhill speeds up, and landing with C held slides', () => {
    const p = play([{ c: vec(0, 8, -40), h: vec(6, 0.5, 40), pitch: 0.35, tag: 'ground' }], vec(0, 20, -65));
    p.until(() => p.me.grounded, 3);
    p.yaw = Math.PI;
    const down = p.me.groundNormal.z > 0 ? 1 : -1;
    p.go(0, down).tick(20).down('slide').tick(40);
    expect(p.speed).toBeGreaterThan(14);              // on the flat it would have dropped under 11
    const q = play([], vec(0, 6, 0)).go(0, 1).down('slide');
    q.until(() => q.p.sliding > 0, 3);
    expect(q.me.grounded).toBe(true);
  });
  it('stays low under a low ceiling and crawls out', () => {
    const p = play([wall(0, 1.8, -9, 3, 0.5, 5)]).go(0, 1).tick(15).down('slide').tick(12);
    expect(p.me.pos.z).toBeLessThan(-4.2);
    p.up('slide').tick(40);
    expect(p.me.height).toBe(PILOT.low);
    p.until(() => p.me.pos.z < -15, 6);
    expect(p.me.height).toBe(PILOT.tall);
  });
  it('a dash is a burst that tells the build who it passed, and must recharge on the ground', () => {
    const p = play(), dashes = hear(p, 'dash'), near = trooper(p, vec(1, 0, -2.5), 1e5);
    trooper(p, vec(12, 0, -3), 1e5);
    p.go(0, 1).tap('dash').tick(PILOT.dashTicks + 2);
    expect(p.me.pos.z).toBeLessThan(-3);
    expect(dashes).toHaveLength(1);
    expect(dashes[0].passed).toEqual([near]);
    p.tap('dash').tick(12);
    expect(dashes).toHaveLength(1);
    p.tick(40).tap('dash').tick(12);
    expect(dashes).toHaveLength(2);
  });
  it('an air dash does not fall, and comes out faster than a run', () => {
    const p = play([], vec(0, 20, 0)).go(0, 1), { y } = p.me.pos;
    p.tap('dash').tick(PILOT.dashTicks);
    expect(p.me.pos.y).toBeCloseTo(y, 1);
    expect(p.tick(6).speed).toBeGreaterThan(12);
  });
});

describe('walls', () => {
  const alley = () => play([wall(-3, 6, -40, 0.4, 6, 40)], vec(-2, 0, -2));
  const onWall = (p: Pad) => {
    p.yaw = 0.1; p.go(0, 1).tick(10).down('jump').tick(12).up('jump');
    p.until(() => !!p.p.wall, 1);
    return p;
  };
  it('runs along one for a good stretch without dropping', () => {
    const p = onWall(alley()), from = { ...p.me.pos }, steps = hear(p, 'step');
    const ticks = p.until(() => !p.p.wall, 3);
    expect(ticks / 60).toBeGreaterThan(1.6); expect(ticks / 60).toBeLessThan(1.8);
    expect(from.z - p.me.pos.z).toBeGreaterThan(17);
    expect(p.me.pos.y).toBeGreaterThan(from.y - 0.6);
    expect(steps.filter((s) => s.mode === 'wallrun').length).toBeGreaterThan(8);
  });
  it('jumps off it, keeps going forwards, and cannot climb the same wall again', () => {
    const p = onWall(alley()).tick(20).down('jump').tick(2);
    expect(p.me.vel.x).toBeGreaterThan(5);
    expect(p.me.vel.z).toBeLessThan(-9);
    expect(p.me.vel.y).toBeGreaterThan(6);
    p.up('jump'); p.yaw = 0.9;
    p.until(() => p.me.grounded, 4, () => { expect(p.p.wall).toBe(null); });
  });
  it('bounces between two walls', () => {
    const p = onWall(play([wall(-3, 9, -40, 0.4, 9, 40), wall(3, 9, -40, 0.4, 9, 40)], vec(-2, 0, -2))), first = p.p.wall.solid;
    p.tick(10).tap('jump').tick(2);
    p.yaw = -0.6;
    p.until(() => p.p.wall && p.p.wall.solid !== first, 2);
  });
  it('pulls up onto a ledge by itself and keeps moving', () => {
    const p = play([wall(0, 1.4, -10, 6, 1.4, 4)]).go(0, 1).tick(20).down('jump');
    p.until(() => p.me.grounded && p.me.pos.y > 2.7, 3);
    expect(p.speed).toBeGreaterThan(5);
    expect(p.saw('move').filter((e) => e.what === 'mantle')).toHaveLength(1);
    // One too high to reach stays a wall.
    const q = play([wall(0, 3, -10, 6, 3, 4)]).go(0, 1).tick(20).down('jump');
    expect(highest(q, 120)).toBeLessThan(2.2);
  });
});

describe('landing', () => {
  it('ends the chain after ten ticks on the ground, but not for a bounce', () => {
    const p = play([], vec(0, 12, 0));
    p.p.holder.chain = 3;
    p.until(() => p.me.grounded, 3);
    p.tick(5).down('jump').tick(3);
    expect(p.p.holder.chain).toBe(3);
    p.up('jump').until(() => p.me.grounded, 3);
    p.tick(12);
    expect(p.p.holder.chain).toBe(0);
    expect(p.saw('chainLost')).toMatchObject([{ count: 3 }]);
  });
  it('Road Runner spares it only for as long as you keep the speed up', () => {
    const p = play([], vec(0, 3, 0));
    p.p.holder.chain = 2;
    give(p.p.holder, glue({ name: '', text: '', values: {}, change: { touch(c, t) { if (c.find.speed() > 9) t.breaksChain = false; } } }) as UpgradeDef);
    p.go(0, 1).tick(120);
    expect(p.p.holder.chain).toBe(2);
    p.go(0, 0).tick(30);
    expect(p.p.holder.chain).toBe(0);
  });
  it('falling off the world costs health and puts you back', () => {
    const p = play();
    p.w.solids.remove(0);
    p.w.solids.add([{ c: vec(0, -1, 0), h: vec(5, 1, 5), tag: 'ground' }]);
    p.tick(20).go(0, 1);
    p.until(() => p.me.pos.y < -20, 5);
    p.go(0, 0).until(() => p.me.pos.y > -1, 2);
    p.tick(30);
    expect(p.me.grounded).toBe(true);
    expect(p.me.hp).toBe(100 - PILOT.pitHurt);
  });
});
