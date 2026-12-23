import { describe, expect, it } from 'vitest';
import { strike } from '../../src/game/core/damage';
import { newWeapon } from '../../src/game/core/firing';
import { TUNING } from '../../src/game/core/tuning';
import type { Actor } from '../../src/game/core/types';
import { vec } from '../../src/game/core/vec';
import { spawn } from '../../src/game/core/world';
import { PILOT } from '../../src/game/player/tuning';
import { play, titan, trooper, type Pad } from './pad';

const wear = (p: Pad, foe: Actor): void => { strike(p.w, p.p.holder, foe, foe.maxHp * 0.75, { action: 'gun' }); p.tick(2); };

describe('melee', () => {
  it('two presses turn a healthy soldier into health: a punch that staggers, then a glory kill', () => {
    const p = play(), foe = trooper(p, vec(0, 0, -2));
    p.me.hp = 50;
    p.tap('melee').tick(2);
    expect(foe.alive).toBe(true);
    expect(foe.dazedUntil).toBeGreaterThan(p.w.tick);
    expect(p.me.hp).toBe(50);
    p.tick(PILOT.punchRest).tap('melee').tick(PILOT.gloryTicks + 1);
    expect(foe.alive).toBe(false);
    expect(p.me.hp).toBe(50 + TUNING.gloryHeal);
    expect(p.saw('died')).toMatchObject([{ target: foe.id, source: 'glory' }]);
  });
  it('leaps to somebody staggering, with nobody able to hurt you, and gives every move back', () => {
    const p = play(), foe = trooper(p, vec(0, 0, -4.8)), other = titan(p, vec(40, 0, 0));
    wear(p, foe);
    p.p.dashes = 1; p.p.jumps = 1; p.p.hookReadyAt = 1e9;
    p.tap('melee').tick(10);
    expect(p.p.glory).not.toBeNull();
    strike(p.w, other.holder, p.me, 60); p.tick(PILOT.gloryTicks);
    expect([foe.alive, p.me.hp, p.p.glory]).toEqual([false, 100, null]);
    expect([p.p.dashes, p.p.jumps, p.p.hookReadyAt]).toEqual([0, 0, 0]);
    expect(p.me.pos.z).toBeLessThan(-2.5);
  });
  it('does not go through walls, behind you, or on to a titan, and still swings', () => {
    const p = play([{ c: vec(0, 2, -1.5), h: vec(3, 2, 0.2), tag: 'wall' }]), hidden = trooper(p, vec(0, 0, -2.6)), behind = trooper(p, vec(0, 0, 2.2));
    titan(p, vec(3, 0, 0));
    p.tap('melee').tick(3);
    expect([hidden.hp, behind.hp]).toEqual([30, 30]);
    expect(p.saw('melee')).toMatchObject([{ glory: null }]);
  });
  it('looks different each time, stomps from above and tears drones apart, and always kills', () => {
    const p = play(), moves: (string | null)[] = [];
    for (let i = 0; i < 8; i++) {
      const foe = trooper(p, vec(p.me.pos.x, 0, p.me.pos.z - 2.5));
      foe.yaw = Math.PI;
      wear(p, foe);
      p.tap('melee').tick(PILOT.gloryTicks + 2);
      expect(foe.alive).toBe(false);
      p.until(() => p.me.grounded, 2);
    }
    const under = trooper(p, vec(p.me.pos.x, 0, p.me.pos.z - 2), 1000);
    wear(p, under);
    p.tap('jump').tick(8).tap('jump').tick(12);
    p.look({ ...under.pos, y: 1 }).tap('melee').tick(PILOT.gloryTicks + 2);
    expect(under.alive).toBe(false);
    for (const e of p.saw('melee')) moves.push(e.glory);
    expect(moves).toEqual(['punch', 'jack', 'uppercut', 'slam', 'throw', 'combo', 'backhand', 'punch', 'stomp']);
  });
  it('goes by where you both stand: from behind, and with his back to a wall', () => {
    const p = play([{ c: vec(0, 2, -4.5), h: vec(3, 2, 0.2), tag: 'wall' }]);
    for (const [yaw, move] of [[0, 'snap'], [Math.PI, 'wall']] as const) {
      const foe = trooper(p, vec(p.me.pos.x, 0, -3));
      foe.yaw = yaw;
      wear(p, foe);
      p.tap('melee').tick(PILOT.gloryTicks + 2);
      expect([foe.alive, p.saw('melee').at(-1).glory]).toEqual([false, move]);
      p.until(() => p.me.grounded, 2);
    }
  });
  it('holds the gun back while the fist is out', () => {
    const p = play();
    p.p.guns = [newWeapon('machinegun', 45)];
    p.tap('melee').down('fire').tick(PILOT.punchTicks - 2);
    expect(p.saw('fired')).toHaveLength(0);
    expect(p.tick(20).saw('fired').length).toBeGreaterThan(0);
  });
  it('finishes a drone in the air, off the grapple', () => {
    const p = play(), drone = spawn(p.w, { kind: 'drone', def: 'drone', team: 'enemy', at: vec(0, 6, -14), hp: 35 });
    p.me.hp = 40;
    wear(p, drone);
    p.look(drone.pos).tap('alt').tick(4).tap('melee').until(() => !drone.alive, 2);
    expect(p.tick(1).me.hp).toBe(40 + TUNING.gloryHeal);
    expect(p.saw('melee').at(-1).glory).toBe('tear');
  });
});
