// The moments between two modes, where a press or a shot is easiest to lose.
import { describe, expect, it } from 'vitest';
import type { SolidDef } from '../../src/game/collision/solids';
import { destroy } from '../../src/game/core/damage';
import type { Actor } from '../../src/game/core/types';
import { vec, type Vec } from '../../src/game/core/vec';
import { codeOf, hatchOf } from '../../src/game/player';
import type { CodeKey } from '../../src/game/input';
import { Content } from '../../src/game/core/registry';
import { spawn } from '../../src/game/core/world';
import type { Fortress } from '../../src/game/boss/rig';
import { PILOT } from '../../src/game/player/tuning';
import { stepFoot } from '../../src/game/player/foot';
import { spawnTitan } from '../../src/game/titan/spawn';
import { play, titan, type Pad } from './pad';

/** Hook on to it and start tearing: E stays down. */
function climbOn(p: Pad, t: Actor): void {
  p.look(hatchOf(t)).down('alt', 'use');
  p.until(() => p.p.mode.k === 'latched', 3, () => p.look(hatchOf(t)));
  p.up('alt');
}
function steal(p: Pad, t: Actor): void {
  climbOn(p, t);
  p.until(() => p.p.mode.k === 'boarding', 3);
  p.up('use');
}
function type(p: Pad, t: Actor): void {
  p.down('code');
  for (const k of codeOf(t)) p.key(k as CodeKey).tick(4);
  p.up('code');
}

describe('presses made while climbing in', () => {
  it('a dash asked for just before the seat works in every titan, not only the first', () => {
    const p = play(), first = titan(p, vec(0, 0, -15));
    steal(p, first);
    p.until(() => p.p.mode.k === 'titan', 1);
    p.down('dash').tick(2).up('dash').tick(40);          // its dash is now recharging
    type(p, first);
    p.until(() => !p.me.seat, 4);
    const second = titan(p, vec(p.me.pos.x, 0, p.me.pos.z - 25));
    steal(p, second);
    p.tick(PILOT.boardTicks - 4);
    expect(p.p.mode.k).toBe('boarding');
    p.tap('dash').tick(8);
    expect(second.titan.dashUntil).toBeGreaterThan(0);
  });

  it('a code typed while climbing in counts', () => {
    const p = play(), t = titan(p, vec(0, 0, -15));
    steal(p, t);
    type(p, t);
    p.until(() => p.saw('eject').length > 0, 4);
    expect(p.saw('code').some((e) => e.result === 'wrong')).toBe(false);
  });
});

describe('a Space pressed a moment too early', () => {
  /** In the air with both jumps used up, so the next press has nothing to do. */
  const spent = (): Pad => {
    const p = play();
    p.tap('jump').tick(12).tap('jump').tick(6);
    expect(p.p.jumps).toBe(1);
    return p;
  };
  it('does not cancel the grapple fired right after it', () => {
    const p = spent(), t = titan(p, vec(0, 0, -20));
    p.look(hatchOf(t)).tap('jump').tick(2).tap('alt');
    p.until(() => p.p.mode.k === 'latched', 2);
  });
  it('does not kick you off a titan you fall on to', () => {
    const p = spent(), t = titan(p, vec(0, 0, -20));
    p.me.pos = vec(0, t.height + 0.3, -20);
    p.me.vel = vec(0, -4);
    p.tap('jump').tick(1);
    p.until(() => p.p.mode.k === 'latched', 1);
    p.tick(10);
    expect(p.p.mode.k).toBe('latched');
    p.tap('jump').tick(1);
    expect(p.p.mode.k).toBe('foot');
  });
});

describe('taking a titan in the middle of something', () => {
  const railgun = (p: Pad): Actor => {
    const t = spawnTitan(p.w, 'railgun', vec(0, 0, -20));
    p.until(() => t.titan.weapon.charge > 0.5, 30, () => { p.me.hp = p.me.maxHp; });
    return t;
  };
  it('a half-charged railgun does not go off because somebody grabbed the hatch', () => {
    const p = play(), t = railgun(p);
    p.me.pos = vec(hatchOf(t).x, hatchOf(t).y - 1, hatchOf(t).z - 1.5);
    const from = p.w.tick;
    p.tap('use').tick(1);
    expect(p.p.mode.k).toBe('latched');
    p.events = [];
    p.tick(20);
    expect(p.saw('fired').filter((e) => e.by === t.id), `latched at ${from}`).toHaveLength(0);
  });
  it('and not because you sat down either', () => {
    const p = play(), t = railgun(p);
    p.me.pos = vec(hatchOf(t).x, hatchOf(t).y - 1, hatchOf(t).z - 1.5);
    t.kneelUntil = p.w.tick + 2;                          // ripped before it gets up
    p.down('use');
    p.until(() => p.p.mode.k === 'boarding', 1);
    p.events = [];
    p.tick(60);
    expect(p.saw('fired').filter((e) => e.by === t.id)).toHaveLength(0);
  });
  it('a stomp it had started is not yours to finish', () => {
    const p = play(), t = titan(p, vec(0, 0, -15));
    climbOn(p, t);
    p.until(() => p.p.mode.k === 'latched' && p.p.mode.rip > p.p.mode.need - 4, 3);
    t.intent.stomp = true;
    p.tick(1);
    expect(t.titan.stompAt).not.toBeNull();
    p.until(() => p.p.mode.k === 'boarding', 1);
    p.events = [];
    p.up('use').tick(40);
    expect(p.saw('stomp')).toHaveLength(0);
  });
});

describe('hanging on a hatch', () => {
  /** Grab the hatch from the air right in front of it. */
  const grab = (p: Pad, t: Actor): void => {
    const h = hatchOf(t);
    p.me.pos = vec(h.x - Math.sin(t.yaw) * 1.2, h.y - 1, h.z - Math.cos(t.yaw) * 1.2);
    p.tap('use').tick(1);
    expect(p.p.mode.k).toBe('latched');
  };
  it('a titan that dashes does not run over whoever hangs on it', () => {
    for (const def of ['duelist', 'bulwark']) {
      const p = play(), t = titan(p, vec(0, 0, -14), 900, def);
      t.intent.yaw = Math.PI;
      p.tick(60);
      grab(p, t);
      t.intent.dash = true; t.intent.moveX = 1;
      p.tick(1);
      t.intent.dash = false;
      p.tick(25);
      expect(p.me.hp, def).toBe(p.me.maxHp);
    }
  });
  it('grabbing one in the middle of its power stops the rest of it', () => {
    for (const def of ['railgun', 'bulwark', 'bomber', 'artillery']) {
      const p = play([], vec(0, 0, 2)), t = spawnTitan(p.w, def, vec(0, 0, -18));
      p.until(() => t.titan.powerReadyAt > 0, 60, () => { t.titan.mind.nextPower = 0; p.me.hp = p.me.maxHp; });
      p.me.hp = p.me.maxHp;
      grab(p, t);
      p.tick(72);
      // At most what was already in the air. It used to be 22 to 60, with no way to dodge.
      expect(p.me.hp, def).toBeGreaterThan(p.me.maxHp - 15);
    }
  });
});

describe('a titan with its face to a wall', () => {
  const WALL: SolidDef = { c: vec(0, 6, -20), h: vec(20, 6, 0.4), tag: 'wall' };
  const facing = (): { p: Pad; t: Actor } => {
    const p = play([WALL]), t = titan(p, vec(0, 0, -17.9));
    p.look(vec(0, 5.8, -17.9)).down('alt');
    p.until(() => p.p.mode.k === 'latched', 3);
    p.up('alt').tick(20);
    return { p, t };
  };
  const thisSide = (at: Vec): boolean => at.z > -19.6;
  it('backs away, so you are not left hanging inside the wall', () => {
    const p = play([WALL]), t = spawnTitan(p.w, 'minigun', vec(0, 0, -17.9));
    t.titan.mind.nextStomp = Infinity;
    p.look(vec(0, 5.8, -17.9)).down('alt');
    p.until(() => p.p.mode.k === 'latched', 3, () => { t.intent.yaw = t.yaw = t.titan.torsoYaw = 0; });
    p.up('alt').tick(45);
    expect(p.p.mode.k).toBe('latched');
    const eye = { ...p.me.pos, y: p.me.pos.y + p.me.eye };
    expect(p.w.solids.query(eye, eye)).toHaveLength(0);
  });
  it('does not leave you behind it when the titan blows up', () => {
    const { p, t } = facing();
    destroy(p.w, t, p.p.holder);
    p.tick(60);
    expect(p.p.mode.k).toBe('foot');
    expect(thisSide(p.me.pos), JSON.stringify(p.me.pos)).toBe(true);
  });
  it('or when you jump off', () => {
    const { p } = facing();
    p.tap('jump').tick(15);
    expect(p.p.mode.k).toBe('foot');
    p.tick(100);
    expect(p.p.mode.k).toBe('foot');
    expect(thisSide(p.me.pos), JSON.stringify(p.me.pos)).toBe(true);
  });
});

it('you can run under the Colossus while it stands', () => {
  const p = play([], vec(0, 0, 12)), beast = Content.bosses.get('colossus');
  const a = spawn(p.w, { kind: 'boss', def: 'colossus', team: 'enemy', at: vec(), hp: beast.hp, volumes: beast.volumes, shape: { radius: 4.5, height: 14 } });
  a.boss.fortress = {} as Fortress;                    // only its presence matters here
  p.go(0, 1);
  for (let i = 0; i < 180 && p.me.pos.z > -8; i++) { stepFoot(p.w); p.me.intent.moveZ = -1; }
  expect(p.me.pos.z).toBeLessThan(-7);
  expect(Math.abs(p.me.pos.x)).toBeLessThan(0.5);
});
