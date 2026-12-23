// The password on an elite's hatch: what it takes, what it costs, and that nothing goes wrong around it.
import { describe, expect, it } from 'vitest';
import { strike } from '../../src/game/core/damage';
import { Content } from '../../src/game/core/registry';
import { applyStatus } from '../../src/game/core/status';
import { give, own } from '../../src/game/core/triggers';
import type { Actor } from '../../src/game/core/types';
import { vec, type Vec } from '../../src/game/core/vec';
import { Bot, Keyboard, type BotKind } from '../../src/game/bot';
import type { CodeKey } from '../../src/game/input';
import { hatchOf } from '../../src/game/player';
import { passwordOf } from '../../src/game/player/lock';
import { PILOT } from '../../src/game/player/tuning';
import { newSave } from '../../src/game/run/save';
import { Session } from '../../src/game/run/session';
import { spawnTitan } from '../../src/game/titan/spawn';
import { createWorld } from '../../src/game/core/world';
import { play, titan, trooper, type Pad } from './pad';

const SPECIAL = () => Content.upgrades.get('minigun.overspin');
const elite = (p: Pad, at: Vec = vec(0, 0, -15)): Actor => { const t = titan(p, at); t.fitted.push(own(SPECIAL())); return t; };
const lockOf = (p: Pad) => (p.p.mode.k === 'latched' ? p.p.mode.lock : null);
/** Hangs on the hatch of a stunned elite, with the clock running. */
function hang(stun = 360) {
  const p = play(), t = elite(p);
  t.kneelUntil = p.w.tick + stun;
  p.look(hatchOf(t)).tap('alt').until(() => !!lockOf(p), 3);
  p.until(() => p.w.tick >= lockOf(p).from, 1);
  return { p, t, code: lockOf(p).code, up: t.kneelUntil };
}
const type = (p: Pad, letters: string, gap = 6): Pad => { for (const k of letters) p.key(k as CodeKey).tick(gap); return p; };
const other = (k: string): string => (k === 'W' ? 'S' : 'W');

describe('the password of an elite titan', () => {
  it('is four or five arrows from the seed, one for each titan, and never three alike in a row', () => {
    const codes = (seed: number, stage: number) => {
      const w = createWorld({ seed });
      w.fight = { spec: { stage } } as never;
      return Array.from({ length: 4 }, (_, i) => passwordOf(w, spawnTitan(w, 'furnace', vec(i * 10), { elite: SPECIAL() })));
    };
    expect(codes(5, 0)).toEqual(codes(5, 0));
    expect(codes(5, 0)).not.toEqual(codes(6, 0));
    expect(new Set(codes(5, 0)).size).toBeGreaterThan(1);
    for (let seed = 0; seed < 60; seed++) for (const stage of [0, 1, 2, 3]) for (const c of codes(seed, stage)) {
      expect(c).toMatch(stage < 2 ? /^[WASD]{4}$/ : /^[WASD]{5}$/);
      expect(c).not.toMatch(/(.)\1\1/);
    }
  });
  it('opens the hatch, and the titan is ready and hits harder until you leave it', () => {
    const { p, t, code } = hang();
    t.titan.powerReadyAt = p.w.tick + 900;
    type(p, code);
    expect(p.saw('password').map((e) => e.stage)).toEqual(['asks', 'key', 'key', 'key', 'open']);
    p.until(() => p.p.mode.k === 'titan', 2);
    expect(p.saw('hatch').map((e) => e.stage)).toEqual(['ripping', 'open', 'thrown']);
    expect(t.titan.powerReadyAt).toBeLessThanOrEqual(p.w.tick);
    const hit = (foe: Actor): number => { const hp = foe.hp; strike(p.w, p.p.holder, foe, 100, { action: 'titan' }); p.tick(1); return hp - foe.hp; };
    // One titan in a row is worth 10% as well.
    expect(hit(trooper(p, vec(0, 0, 30), 5000))).toBeCloseTo(100 * 1.1 * (1 + PILOT.lockDamage));
    p.down('use').until(() => p.p.mode.k === 'foot', 2);
    p.up('use').tick(60);
    p.p.holder.chain = 0;
    expect(hit(trooper(p, vec(0, 0, 30), 5000))).toBeCloseTo(100);
  });
  it('takes E for nothing, and ordinary titans ask for no password', () => {
    const { p } = hang();
    p.down('use').tick(60);
    expect(p.p.mode).toMatchObject({ k: 'latched', rip: 0 });
    expect(p.saw('hatch')).toHaveLength(0);
    const q = play(), plain = titan(q, vec(0, 0, -15));
    plain.kneelUntil = q.w.tick + 400;
    q.look(hatchOf(plain)).down('alt', 'use').until(() => q.p.mode.k === 'titan', 4);
    expect(q.saw('password')).toHaveLength(0);
    expect(plain.fitted).toHaveLength(0);
  });
  it('a wrong key starts the arrows again, not the clock', () => {
    const { p, code } = hang(), { until } = lockOf(p);
    type(p, code.slice(0, 2)); type(p, other(code[2]), 1);
    expect(lockOf(p)).toMatchObject({ typed: 0, until });
    // For a moment keys do nothing, so that a hand in full swing does not fail twice.
    type(p, code[0], 1);
    expect(lockOf(p).typed).toBe(0);
    p.tick(PILOT.codeLock);
    type(p, code).until(() => p.p.mode.k === 'titan', 2);
    expect(p.saw('password').filter((e) => e.stage === 'wrong')).toHaveLength(1);
  });
  it('keys pressed before there was anything to read are no guesses', () => {
    const p = play(), t = elite(p);
    t.kneelUntil = p.w.tick + 400;
    p.look(hatchOf(t)).tap('alt').until(() => !!lockOf(p), 3);
    type(p, 'WASD', 1);
    expect(p.saw('password').map((e) => e.stage)).toEqual(['asks']);
  });
  it('too slow: it throws you off, unharmed, and is stunned not a moment longer than it would have been', () => {
    const { p, t, up, code } = hang(400);
    expect(up).toBeGreaterThan(p.w.tick);
    p.until(() => p.p.mode.k === 'foot', 5);
    expect(p.saw('password').at(-1)).toMatchObject({ stage: 'late' });
    expect(p.saw('shrugged')).toHaveLength(1);
    expect(t.kneelUntil).toBe(up);
    expect(p.tick(40).me.hp).toBe(100);
    expect(Math.hypot(p.me.pos.x, p.me.pos.z + 15)).toBeGreaterThan(6);
    // The same titan, the same password.
    expect(passwordOf(p.w, t)).toBe(code);
    // One whose stun ran out meanwhile gets up at once.
    const q = hang(60);
    q.p.until(() => q.p.p.mode.k === 'foot', 5);
    expect(q.t.kneelUntil).toBeLessThanOrEqual(q.p.w.tick + 2);
  });
  it('gives about four seconds', () => {
    const { p } = hang(), at = p.w.tick;
    p.until(() => p.p.mode.k === 'foot', 6);
    expect((p.w.tick - at) / 60).toBeGreaterThan(3.9);
    expect((p.w.tick - at) / 60).toBeLessThan(4.2);
  });
  it('Space lets go at any time', () => {
    const { p, t, code } = hang();
    type(p, code.slice(0, 2)).tap('jump').tick(3);
    expect(p.p.mode.k).toBe('foot');
    expect(p.saw('password').some((e) => e.stage === 'late')).toBe(false);
    expect(t.titan.hatch).toBe('closed');
  });
  it('nobody can hurt you, or the titan, while you type', () => {
    const { p, t, code } = hang(), foe = trooper(p, vec(5, 0, 5));
    for (const k of code) {
      strike(p.w, foe.holder, p.me, 60); strike(p.w, p.p.holder, t, 5000, { action: 'titan' });
      type(p, k, 20);
    }
    p.until(() => p.p.mode.k === 'titan', 2);
    expect([p.me.hp, t.alive, t.doomAt]).toEqual([100, true, null]);
  });
  it('one about to blow up waits for the end of it, either way', () => {
    for (const right of [true, false]) {
      const { p, t, code } = hang();
      t.hp = 0; t.doomAt = p.w.tick + 30; t.lastBlow = null;
      strike(p.w, p.p.holder, trooper(p, vec(9, 0, 9)), 1); p.tick(60);
      expect(t.alive).toBe(true);
      if (right) { type(p, code).until(() => p.p.mode.k === 'titan', 2); expect(t.doomAt - p.w.tick).toBeGreaterThan(120); continue; }
      t.lastBlow = p.w.actors.find((a) => a.kind === 'trooper').lastBlow;
      p.until(() => p.p.mode.k === 'foot', 5);
      expect(t.doomAt).toBeGreaterThan(p.w.tick + 20);
      expect(p.me.alive).toBe(true);
    }
  });
  it('a frozen one can be typed at like any other, thawing or not', () => {
    const p = play(), t = elite(p);
    applyStatus(p.w, p.p.holder, t, 'frozen');
    p.tick(2).look(hatchOf(t)).tap('alt').until(() => !!lockOf(p), 3);
    p.tick(PILOT.lockReads + 100);
    type(p, lockOf(p).code).until(() => p.p.mode.k === 'titan', 2);
  });
  it('if the titan is gone all of a sudden, you are simply in the air', () => {
    const { p, t } = hang();
    t.alive = false;
    p.tick(3);
    expect(p.p.mode.k).toBe('foot');
    expect(p.me.alive).toBe(true);
  });
  it('from the ground the climb comes first, then the password', () => {
    const p = play([], vec(0, 0, -11)), t = elite(p);
    t.kneelUntil = p.w.tick + 5;
    p.tap('use').until(() => !!lockOf(p), 2);
    p.tick(PILOT.lockReads);
    type(p, lockOf(p).code).until(() => p.p.mode.k === 'titan', 2);
    expect(p.saw('climb').map((e) => e.stage)).toEqual(['knee', 'hatch']);
  });
  it('Hot Wire takes the pulling away, not the password', () => {
    const p = play(), t = elite(p);
    give(p.p.holder, Content.upgrades.get('steal.overdrive'));
    t.kneelUntil = p.w.tick + 400;
    p.look(hatchOf(t)).tap('alt').until(() => !!lockOf(p), 3);
    p.tick(60);
    expect(p.p.mode.k).toBe('latched');
    type(p, lockOf(p).code);
    expect(['boarding', 'titan']).toContain(p.p.mode.k);
  });
});

describe('bots and passwords', () => {
  /** Share of elites hacked at the first try, of 40. */
  const share = (kind: BotKind, stage: number): number => {
    let won = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const game = new Session(newSave()), bot = new Bot(kind, seed), keys = new Keyboard();
      game.begin({ seed, opening: false, noSprints: true, from: { room: stage * 4 } } as never);
      const w = game.world, me = w.player.pilot, t = spawnTitan(w, 'minigun', { ...me.pos }, { elite: SPECIAL() });
      w.player.mode = { k: 'latched', titan: t, rip: 0, need: 18, sure: false };
      t.kneelUntil = w.tick + 400;
      for (let i = 0; i < 400 && w.player.mode.k === 'latched'; i++) {
        for (const e of bot.play(game, [], keys.yaw, keys.pitch)) keys.push(e);
        game.step(keys.frame());
      }
      if ((w.player.mode.k as string) !== 'foot') won++;
    }
    return won / 40;
  };
  // One test each: a bot plays 80 fights here, and all three together ran out of time on a busy machine.
  it('a beginner fails now and then', () => {
    for (const n of [share('novice', 0), share('novice', 2)]) { expect(n).toBeGreaterThan(0.25); expect(n).toBeLessThan(0.95); }
  });
  it('most people make it', () => {
    for (const n of [share('average', 0), share('average', 2)]) expect(n).toBeGreaterThan(0.85);
  });
  it('an expert always does', () => {
    expect([share('expert', 0), share('expert', 2)]).toEqual([1, 1]);
  });
});
