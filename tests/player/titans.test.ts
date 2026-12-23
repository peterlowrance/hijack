import { describe, expect, it } from 'vitest';
import { strike } from '../../src/game/core/damage';
import { newWeapon } from '../../src/game/core/firing';
import { Content } from '../../src/game/core/registry';
import { applyStatus } from '../../src/game/core/status';
import { give, own } from '../../src/game/core/triggers';
import type { Actor } from '../../src/game/core/types';
import { TUNING } from '../../src/game/core/tuning';
import { len, sub, vec, type Vec } from '../../src/game/core/vec';
import { spawn } from '../../src/game/core/world';
import type { CodeKey } from '../../src/game/input';
import { findHook, giveGun, hatchOf } from '../../src/game/player';
import { PILOT } from '../../src/game/player/tuning';
import { hear, play, stunned, titan, trooper, type Pad } from './pad';

const type = (p: Pad, letters: string, gap = 3): Pad => { for (const k of letters) p.key(k as CodeKey).tick(gap); return p; };
/** Hook, rip and climb in. */
function steal(p: Pad, t: Actor): Pad {
  stunned(p, t);
  p.look(hatchOf(t)).tap('alt').tick();
  p.until(() => p.p.mode.k === 'latched', 3);
  p.down('use').until(() => p.p.mode.k === 'titan', 4);
  return p.up('use').tick();
}
const elite = (t: Actor): Actor => { t.fitted.push(own(Content.upgrades.get('icebreaker.encore'))); return t; };

describe('the grapple', () => {
  it('says so when there is nothing to catch', () => {
    const p = play();
    p.pitch = 1.2; p.tap('alt').tick(3);
    expect(p.p.mode.k).toBe('foot');
    expect(p.saw('grappleMiss')).toHaveLength(1);
    expect(p.saw('grappleMiss')[0].at.y).toBeGreaterThan(20);
  });
  it('pulls you to a point on a wall and leaves you with speed', () => {
    const p = play([{ c: vec(0, 10, -25), h: vec(5, 10, 1), tag: 'wall' }]).look(vec(0, 12, -24)).tap('alt').tick();
    expect(p.p.mode.k).toBe('hooked');
    p.until(() => p.p.mode.k === 'foot', 2);
    expect(len(sub(p.me.pos, vec(0, 11, -23)))).toBeLessThan(3);
    expect(p.me.vel.y).toBeGreaterThan(4);
  });
  it('pulls you to a soldier, and finishes one that is staggering, which heals', () => {
    const p = play(), foe = trooper(p, vec(3, 0, -22), 30);
    strike(p.w, p.p.holder, foe, 22, { action: 'gun' }); p.tick(2);
    p.me.hp = 50;
    p.look(vec(3, 1, -22)).tap('alt').tick(3).tap('melee');
    p.until(() => !foe.alive, 2);                      // pressed on the way there
    expect(len(sub(p.me.pos, foe.pos))).toBeLessThan(3);
    expect(p.tick(1).me.hp).toBe(50 + TUNING.gloryHeal);
  });
  it('prefers a hatch near the crosshair to the soldier under it, and never reaches too far', () => {
    const p = play(), t = titan(p, vec(0, 0, -20));
    trooper(p, vec(0.6, 0, -8));
    p.look(vec(0.3, 4.4, -20)).tick();
    expect(findHook(p.w)).toBe(t);
    titan(p, vec(60, 0, 0)); p.look(vec(60, 4, 0)).tick();
    expect(findHook(p.w)).toBe(null);
    p.tap('alt').tick();
    expect(p.p.mode.k).toBe('foot');
  });
  it('goes round to a hatch on the far side, and Space lets go early', () => {
    const p = play(), t = titan(p, vec(0, 0, -20));    // facing away from us
    p.look(vec(0, 4, -20)).tap('alt').tick();
    p.until(() => p.p.mode.k === 'latched', 3);
    expect(p.tick(10).me.pos.z).toBeLessThan(t.pos.z - 1);
    const q = play();
    titan(q, vec(0, 0, -28));
    q.look(vec(0, 4, -28)).tap('alt').tick(20).tap('jump').tick();
    expect(q.p.mode.k).toBe('foot');
    expect(q.speed).toBeGreaterThan(12);
  });
  it('catches a titan that is running away', () => {
    const p = play(), t = titan(p, vec(0, 0, -20));
    p.look(hatchOf(t)).tap('alt');
    p.until(() => p.p.mode.k === 'latched', 3, () => { t.pos.z -= 0.35; t.vel = vec(0, 0, -21); });
  });
});

describe('ripping the hatch', () => {
  it('only works on a stunned titan: one that is up throws you off, unharmed, and cannot be grabbed again at once', () => {
    for (const foe of [titan, (p: Pad, at: Vec) => elite(titan(p, at))]) {
      const p = play(), t = foe(p, vec(0, 0, -15));
      p.look(hatchOf(t)).tap('alt').until(() => p.p.mode.k === 'latched', 3);
      const at = p.w.tick;
      p.down('use').until(() => p.p.mode.k === 'foot', 2);
      expect(p.w.tick - at).toBeLessThanOrEqual(PILOT.buckTicks + 1);
      expect(p.saw('shrugged')).toMatchObject([{ titan: t.id }]);
      expect(p.saw('hatch')).toHaveLength(0);
      expect(p.tick(30).p.mode.k).toBe('foot');
      expect(len(sub(p.me.pos, t.pos))).toBeGreaterThan(5);
      expect(p.me.hp).toBe(100);
    }
  });
  it('a titan that is frozen or out of hull is stunned like any other', () => {
    const p = play(), cold = titan(p, vec(0, 0, -15)), done = titan(p, vec(20, 0, -15));
    applyStatus(p.w, p.p.holder, cold, 'frozen');
    strike(p.w, p.p.holder, done, 5000, { action: 'titan' });
    p.tick(2);
    expect(p.saw('kneel').map((e) => e.titan).sort()).toEqual([cold.id, done.id].sort());
    expect(done.kneelUntil).toBeGreaterThanOrEqual(done.doomAt);
    p.look(hatchOf(done)).down('alt', 'use').until(() => p.p.mode.k === 'titan', 4);
    expect(p.p.holder.body).toBe(done);
  });
  /** On its knees, with the player right in front of it. */
  const kneeling = (upgrade?: string) => {
    const p = play([], vec(0, 0, -11)), t = titan(p, vec(0, 0, -15));
    if (upgrade) give(p.p.holder, Content.upgrades.get(upgrade));
    strike(p.w, p.p.holder, t, 500, { action: 'gun' }); p.tick(20);
    expect(t.kneelUntil).toBeGreaterThan(p.w.tick);
    return { p, t };
  };
  /** Ticks from the press to the hatch coming off, and to sitting inside. */
  const timed = (p: Pad) => {
    const from = p.w.tick;
    p.tap('use').until(() => p.p.mode.k === 'boarding', 2);
    const torn = p.w.tick - from;
    p.until(() => p.p.mode.k === 'titan', 2);
    return { torn, all: p.w.tick - from };
  };
  it('cannot be done from the ground while the titan stands', () => {
    const p = play([], vec(0, 0, -11));
    titan(p, vec(0, 0, -15));
    p.tap('use').tick(12);
    expect(p.p.mode.k).toBe('foot');
  });
  it('takes one press on a kneeling titan, from the ground: up over the knee, on to the hatch, and in', () => {
    const { p } = kneeling(), { torn, all } = timed(p);
    expect(torn).toBeGreaterThanOrEqual(PILOT.climbTicks + PILOT.rip * 60);
    expect(torn).toBeLessThan(PILOT.climbTicks + PILOT.rip * 60 + 4);
    expect(all - torn).toBe(PILOT.boardTicks);
    expect(p.saw('climb').map((e) => e.stage)).toEqual(['knee', 'hatch']);
    expect(p.p.holder.chain).toBe(1);
    // In order: it strains, it gives, the pilot goes out, and only then are you in.
    expect(p.saw('hatch').map((e) => e.stage)).toEqual(['ripping', 'open', 'thrown']);
    expect(p.saw('hatch')[0].ticks).toBe(PILOT.rip * 60);
  });
  it('Hot Wire skips the pulling: the hatch is off at once', () => {
    const { p } = kneeling('steal.overdrive'), { torn, all } = timed(p);
    expect(torn).toBeLessThanOrEqual(PILOT.climbTicks + 3);
    expect(all).toBeLessThanOrEqual(timed(kneeling().p).all - 12);
  });
  it('the climb never goes through the titan, wherever you start, and nothing can stop it', () => {
    for (const from of [vec(0, 0, -11), vec(0, 0, -19), vec(3.6, 0, -15), vec(-3, 0, -17.5)]) {
      const p = play([], from), t = titan(p, vec(0, 0, -15));
      stunned(p, t); t.kneelUntil = p.w.tick + 5;
      p.tap('use').tick(2);
      expect(p.p.mode).toMatchObject({ k: 'latched', sure: true });
      let near = Infinity, high = 0;
      p.until(() => p.p.mode.k === 'latched' && !p.p.mode.climb, 1, () => { near = Math.min(near, Math.hypot(p.me.pos.x, p.me.pos.z + 15)); high = Math.max(high, p.me.pos.y); });
      expect(near, JSON.stringify(from)).toBeGreaterThan(t.radius * 0.5);
      expect(high).toBeGreaterThan(2);
      p.until(() => p.p.mode.k === 'titan', 2);
    }
  });
  it('a titan about to get up, or to blow up, cannot do either once you pull', () => {
    const { p, t } = kneeling(), foe = titan(p, vec(60, 0, 60));
    foe.team = foe.holder.team = 'player';
    t.kneelUntil = p.w.tick + 4;
    t.doomAt = p.w.tick + 6;
    p.tap('use').tick(8);
    const { mode } = p.p;
    expect(mode).toMatchObject({ k: 'latched', need: PILOT.rip * 60 });
    const hp = p.me.hp;
    strike(p.w, foe.holder, t, 5000); strike(p.w, foe.holder, p.me, 500);
    p.until(() => p.p.mode.k === 'titan', 2);
    expect([p.me.alive, p.me.hp, t.alive]).toEqual([true, hp, true]);
    expect(t.doomAt - p.w.tick).toBeGreaterThan(150);
  });
  it('falling onto a titan grabs it; Space kicks off and does not grab it straight back', () => {
    const p = play([], vec(0, 14, -15)), t = titan(p, vec(0, 0, -15.5));
    p.until(() => p.p.mode.k === 'latched', 3);
    p.tick(5).tap('jump').tick(20);
    expect(p.p.mode.k).toBe('foot');
    expect(t.titan.hatch).toBe('closed');
    // Pressed against a wall, it lets go upwards, not through the wall.
    const q = play([{ c: vec(0, 10, -18.2), h: vec(10, 10, 0.4), tag: 'wall' }], vec(0, 14, -15));
    titan(q, vec(0, 0, -15.6));
    q.until(() => q.p.mode.k === 'latched', 3);
    q.tick(12).tap('jump').tick(40);
    expect(q.me.pos.z).toBeGreaterThan(-17.8);
  });
  it('a titan dying under your hands drops you, unharmed', () => {
    const p = play(), t = titan(p, vec(0, 0, -15)), foe = titan(p, vec(60, 0, 60));
    p.look(hatchOf(t)).tap('alt').until(() => p.p.mode.k === 'latched', 3);
    foe.team = foe.holder.team = 'player';
    strike(p.w, foe.holder, t, 5000, { action: 'titan' });
    p.until(() => p.p.mode.k === 'foot', 7);
    expect(p.me.alive).toBe(true);
  });
});

describe('driving', () => {
  it('walks, dashes and stomps from the same keys, and carries the pilot along', () => {
    const p = play(), t = titan(p, vec(0, 0, -15));
    steal(p, t);
    const { z } = t.pos;
    p.pitch = 0; p.yaw = 0;
    p.go(0, 1).tick(60);
    expect(t.pos.z).toBeLessThan(z - 3);
    expect(len(sub(p.me.pos, t.pos))).toBeLessThan(7);
    p.tap('dash').tick(2);
    expect(Math.hypot(t.vel.x, t.vel.z)).toBeGreaterThan(18);
    p.go(0, 0).tick(60).tap('jump').tick(20);
    expect(p.saw('stomp')).toHaveLength(1);
    expect(p.tick(90).saw('stomp')).toHaveLength(1);   // one press, one stomp
  });
  it('nobody can hit the pilot inside, and the build comes along', () => {
    const p = play(), t = titan(p, vec(0, 0, -15)), foe = titan(p, vec(50, 0, 0));
    steal(p, t);
    strike(p.w, foe.holder, p.me, 90); p.tick(2);
    expect(p.me.hp).toBe(100);
    expect(p.p.holder.body).toBe(t);
  });
  it('a steal gives your moves back and a dying titan time for its code', () => {
    const p = play(), t = titan(p, vec(0, 0, -15)), foe = titan(p, vec(60, 0, 60));
    foe.team = foe.holder.team = 'player';
    strike(p.w, foe.holder, t, 5000, { action: 'titan' });
    p.tick(170);
    steal(p, t);
    expect(t.doomAt - p.w.tick).toBeGreaterThan(150);
    p.down('code');
    type(p, 'WWSD').until(() => p.saw('ult').length === 1, 8);
  });
  it('with hovering legs Space stomps on letting go', () => {
    const p = play(), t = titan(p, vec(0, 0, -15));
    give(p.p.holder, { ...Content.parts.get('icebreaker.encore'), id: 'hover', slot: 'legs', change: {}, holdsJump: true } as never);
    steal(p, t);
    p.down('jump').tick(30);
    expect(p.saw('stomp')).toHaveLength(0);
    p.up('jump').tick(20);
    expect(p.saw('stomp')).toHaveLength(1);
  });
});

describe('the code', () => {
  const seated = () => { const p = play(), t = titan(p, vec(0, 0, -15)); return { p: steal(p, t), t }; };
  it('a wrong key starts it over after a short lock, and WASD does not walk while typing', () => {
    const { p, t } = seated(), at = { ...t.pos };
    p.go(0, 1).down('code');
    type(p, 'WD', 1); type(p, 'W', 1);
    expect(p.saw('code').map((e) => e.result)).toEqual(['key', 'wrong']);
    p.tick(14); type(p, 'WWS');
    expect(p.p.mode).toMatchObject({ k: 'titan', code: { typed: 3, open: true } });
    expect(t.titan.braced).toBe(true);
    expect(len(sub(t.pos, at))).toBeLessThan(0.5);
    type(p, 'D').until(() => p.saw('eject').length === 1, 8);
  });
  it('letting go of Q keeps the letters for a second', () => {
    for (const [wait, typed] of [[40, 3], [80, 1]]) {
      const { p } = seated();
      p.down('code'); type(p, 'WW');
      p.up('code').tick(wait).down('code');
      type(p, wait < 60 ? 'S' : 'W');
      expect(p.p.mode).toMatchObject({ code: { typed } });
    }
  });
  it('keys pressed without Q are only steps', () => {
    const { p } = seated();
    type(p, 'WWSD').tick(5);
    expect(p.saw('code')).toHaveLength(0);
  });
  it('an elite wants six', () => {
    const p = play(), t = titan(p, vec(0, 0, -15));
    steal(p, t);
    elite(t); p.down('code');
    expect(type(p, 'WWSD').tick(4).saw('eject')).toHaveLength(0);
    expect(type(p, 'AD').modes).toContain('ult');
    p.until(() => p.saw('eject').length === 1, 8);
  });
});

describe('getting out', () => {
  it('an eject flies high with every move ready, then the wreck blows with the build listening', () => {
    const p = play(), t = titan(p, vec(0, 0, -15));
    steal(p, t);
    const heard = [hear(p, 'eject'), hear(p, 'crash')] as const;
    p.p.dashes = 3; p.p.jumps = 1;
    p.down('code'); type(p, 'WWSD', 1); p.up('code');
    p.until(() => p.p.mode.k === 'foot', 8);
    expect([p.p.dashes, p.p.jumps]).toEqual([0, 0]);
    const foe = trooper(p, vec(t.pos.x + 4, 0, t.pos.z), 1e4);
    let top = 0;
    p.tick(75, () => { top = Math.max(top, p.me.pos.y); });
    expect(top).toBeGreaterThan(18); expect(top).toBeLessThan(24);
    expect(heard.map((h) => h.length)).toEqual([1, 1]);
    expect(heard[1][0].struck).toContain(foe);
    expect(t.alive).toBe(false);
  });
  it('a grapple to the wrong thing between two titans is ready again at once, but on the ground it rests', () => {
    const wall = { c: vec(0, 20, -45), h: vec(20, 20, 1), tag: 'wall' as const }, rest = (p: Pad): number => {
      p.look(vec(p.me.pos.x, p.me.pos.y + 4, -44)).tap('alt').until(() => p.p.mode.k === 'hooked', 1);
      p.until(() => p.p.mode.k === 'foot', 3);
      return p.p.hookReadyAt - p.w.tick;
    };
    const p = play([wall]);
    steal(p, titan(p, vec(0, 0, -15))).down('code');
    type(p, 'WWSD', 1); p.up('code').until(() => p.p.mode.k === 'foot', 8);
    expect(rest(p.tick(20))).toBeLessThanOrEqual(PILOT.hookRestMiss);
    expect(rest(play([wall], vec(0, 0, -20)))).toBeGreaterThan(PILOT.hookRestMiss * 2);
  });
  it('Big Air goes higher and slows time until you act', () => {
    const p = play(), t = titan(p, vec(0, 0, -15));
    give(p.p.holder, Content.upgrades.get('eject.overdrive'));
    steal(p, t).down('code');
    type(p, 'WWSD', 1); p.up('code').until(() => p.p.mode.k === 'foot', 8);
    p.tick(2);
    expect(p.w.timeScale).toBeLessThan(0.5);
    expect(p.tap('dash').tick(2).w.timeScale).toBe(1);
    expect(p.saw('eject')[0].vel.y ** 2 / (2 * PILOT.launchGravity)).toBeGreaterThan(PILOT.launchHeight * 1.15);
  });
  it('holding E climbs out, a tap does not, and no eject bonus is paid', () => {
    const p = play(), t = titan(p, vec(0, 0, -15));
    steal(p, t);
    const ejects = hear(p, 'eject');
    p.down('use').tick(10).up('use').tick(30);
    expect(p.p.mode.k).toBe('titan');
    p.down('use').until(() => p.p.mode.k === 'foot', 2);
    p.up('use').tick(40);
    expect(t.alive).toBe(false);
    expect(ejects).toHaveLength(0);
    expect(p.me.hp).toBe(100);
  });
  it('a titan destroyed under you throws you out, lower and hurt, never dead', () => {
    for (const hp of [100, 5]) {
      const p = play(), t = titan(p, vec(0, 0, -15)), foe = titan(p, vec(60, 0, 60));
      steal(p, t);
      p.me.hp = hp;
      strike(p.w, foe.holder, t, 5000);
      p.until(() => p.p.mode.k === 'foot', 7);
      p.tick(3);
      expect(p.me.hp).toBeCloseTo(Math.max(1, hp - PILOT.thrownHurt), 6);
      expect(p.me.alive).toBe(true);
      let top = 0;
      p.tick(60, () => { top = Math.max(top, p.me.pos.y); });
      expect(top).toBeGreaterThan(10); expect(top).toBeLessThan(18);
    }
  });
});

describe('a boss wreck', () => {
  it('gives one part, and the others go dark', () => {
    const p = play([], vec(0, 0, -7)), at: Vec = vec(0, 1.5, -9);
    const boss = spawn(p.w, { kind: 'boss', def: 'icebreaker', team: 'enemy', at: vec(0, 0, -12), hp: 10 });
    boss.alive = false; boss.hp = 0;
    boss.boss.wreck = [{ part: 'icebreaker.harpoon', slot: 'arm', at }, { part: 'icebreaker.encore', slot: 'core', at: vec(30, 2, -12) }];
    p.look(at).down('use').until(() => p.p.mode.k === 'ripPart', 1);
    p.until(() => p.p.mode.k === 'foot', 2);
    expect(p.p.holder.owned.map((o) => o.def.id)).toEqual(['icebreaker.harpoon']);
    expect(p.saw('partRipped')).toMatchObject([{ part: 'icebreaker.harpoon', slot: 'arm' }]);
    expect(boss.boss.wreck).toEqual([]);
  });
  it('gives the part you look at, when two are in reach', () => {
    for (const [i, x] of [-1.2, 1.2].entries()) {
      const p = play([], vec(0, 0, -7)), boss = spawn(p.w, { kind: 'boss', def: 'icebreaker', team: 'enemy', at: vec(0, 0, -12), hp: 10 });
      boss.alive = false; boss.hp = 0;
      boss.boss.wreck = [{ part: 'icebreaker.harpoon', slot: 'arm', at: vec(-1.2, 1.5, -9) }, { part: 'icebreaker.encore', slot: 'core', at: vec(1.2, 1.5, -9) }];
      const [a, b] = boss.boss.wreck;
      p.look(vec(x, 1.5, -9)).tap('use').tick(2);
      expect(p.p.mode).toMatchObject({ k: 'ripPart', part: [a, b][i].part });
    }
  });
  it('the grapple hangs you on a part high up', () => {
    const p = play(), at: Vec = vec(0, 9, -15);
    const boss = spawn(p.w, { kind: 'boss', def: 'icebreaker', team: 'enemy', at: vec(0, 0, -17), hp: 10 });
    boss.alive = false; boss.hp = 0;
    boss.boss.wreck = [{ part: 'icebreaker.encore', slot: 'core', at }];
    p.look(at).tap('alt').tick();
    p.until(() => p.p.mode.k === 'ripPart', 3);
    p.tick(40);
    expect(p.me.pos.y).toBeGreaterThan(6);
    p.down('use').until(() => p.p.mode.k === 'foot', 2);
    expect(p.p.holder.owned).toHaveLength(1);
  });
});

describe('being dragged', () => {
  it('a harpoon breaks your grapple and moves you, and you get control back after', () => {
    const p = play([{ c: vec(0, 10, -25), h: vec(5, 10, 1), tag: 'wall' }]), foe = titan(p, vec(20, 0, 0));
    p.look(vec(0, 12, -24)).tap('alt').tick(10);
    p.me.tow = { to: foe, speed: 24, stopAt: 5, until: p.w.tick + 90 };
    p.tick(3);
    expect(p.p.mode.k).toBe('foot');
    p.until(() => !p.me.tow, 2);
    expect(p.me.pos.x).toBeGreaterThan(12);
    p.until(() => p.me.grounded, 3);
    p.yaw = 0;
    expect(p.go(0, 1).tick(20).speed).toBeGreaterThan(9);
  });
});

describe('guns', () => {
  it('carries two, swaps, and the one put away finishes reloading', () => {
    const p = play();
    giveGun(p.w, 'machinegun'); p.tick(20);
    p.p.guns.push(newWeapon('machinegun', 45));
    p.down('fire').tick(60).up('fire').tap('reload').tick(2);
    expect(p.p.guns[0].reloadUntil).toBeGreaterThan(p.w.tick);
    const load = p.saw('reload');
    expect(load).toMatchObject([{ who: p.me.id, weapon: 'machinegun' }]);
    expect(load[0].seconds).toBeGreaterThan(0.5);
    const shots = p.saw('fired').length;
    expect(shots).toBeGreaterThan(8);
    p.tap('swap').down('fire').tick(6);
    expect(p.p.hand).toBe(1);
    expect(p.saw('swap').at(-1)).toMatchObject({ weapon: 'machinegun' });
    expect(p.saw('fired')).toHaveLength(shots);        // still coming up
    p.tick(90);
    expect(p.saw('fired').length).toBeGreaterThan(shots);
    expect(p.p.guns[0].ammo).toBe(60);
  });
  it('1 and 2 pick a gun outright, and picking the one in hand does nothing', () => {
    const p = play();
    giveGun(p.w, 'shotgun'); giveGun(p.w, 'machinegun'); p.tick(20);
    p.tap('gun1').tick(20);
    expect(p.p.hand).toBe(0);
    const swaps = p.saw('swap').length;
    p.tap('gun1').tick(20);
    expect(p.saw('swap')).toHaveLength(swaps);
    p.tap('gun2').tick(20);
    expect(p.p.hand).toBe(1);
  });
  it('an empty gun clicks and stays empty until you press reload', () => {
    const p = play();
    giveGun(p.w, 'shotgun'); p.tick(20);
    p.p.guns[0].ammo = 1;
    p.down('fire').tick(120).up('fire').tick(2);
    expect(p.saw('fired')).toHaveLength(1);
    expect(p.p.guns[0]).toMatchObject({ ammo: 0, reloadUntil: 0 });
    expect(p.saw('dry')).toHaveLength(0);              // held down since the last shot
    p.tap('fire').tick(2);
    expect(p.saw('dry')).toHaveLength(1);
    p.tap('reload').tick(120);
    expect(p.saw('reload')).toHaveLength(1);
    expect(p.p.guns[0].ammo).toBe(6);
  });
  it('a third gun replaces the one in hand', () => {
    const p = play();
    p.p.guns = [newWeapon('shotgun'), newWeapon('burst')]; p.p.hand = 1;
    giveGun(p.w, 'machinegun');
    expect(p.p.guns.map((g) => g.id)).toEqual(['shotgun', 'machinegun']);
  });
});

describe('dying', () => {
  const killed = (revives: number) => {
    const p = play(), foe = trooper(p, vec(4), 1e4);
    p.p.revives = revives; p.p.holder.chain = 2;
    applyStatus(p.w, foe.holder, p.me, 'burning');
    strike(p.w, foe.holder, p.me, 500); p.tick(3);
    return { p, foe };
  };
  it('without a revive it is over, and the keys do nothing', () => {
    const { p } = killed(0), at = { ...p.me.pos };
    p.go(0, 1).down('jump', 'alt').tick(200);
    expect(p.p.mode.k).toBe('dead');
    expect(len(sub(p.me.pos, at))).toBeLessThan(0.5);
  });
  it('with one you get up with half your health, safe for a moment, and enemies are knocked back', () => {
    const { p, foe } = killed(1);
    p.until(() => p.p.mode.k === 'foot', 3);
    expect([p.me.alive, p.me.hp, p.p.revives]).toEqual([true, 50, 0]);
    expect(p.saw('revived')).toHaveLength(1);
    strike(p.w, foe.holder, p.me, 40); p.tick(2);
    expect(p.me.hp).toBe(50);
    strike(p.w, foe.holder, p.me, 500); p.tick(200);
    expect(p.me.alive).toBe(true);
  });
});
