// Runs over every content file, so a new file is checked without writing a test.
import { describe, expect, it } from 'vitest';
import { arenaProblems, layoutArena } from '../../src/game/arena/layout';
import { boon, duo, gamble, per } from '../../src/game/core/define';
import { cardText, Content, register } from '../../src/game/core/registry';
import { newWeapon, stepWeapon } from '../../src/game/core/firing';
import { own } from '../../src/game/core/triggers';
import { TICK_RATE } from '../../src/game/core/tuning';
import { pitchOf, sub, vec, yawOf } from '../../src/game/core/vec';
import { STATS } from '../../src/game/core/vocab';
import { eyeOf, spawn } from '../../src/game/core/world';
import { lost, run, scene } from './scene';

describe('every content file', () => {
  it('upgrades: the card prints at levels 1 to 8', () => {
    for (const def of Content.upgrades.all) {
      expect(def.name, def.id).toBeTruthy();
      for (let level = 1; level <= 8; level++) expect(cardText(def, own(def, level).v), def.id).not.toMatch(/[{}]|NaN|Infinity/);
    }
  });
  it('parts: arms have a weapon and an ai block, and names match their boss', () => {
    for (const p of Content.parts.all) {
      expect(p.id.split('.')[0], p.id).toBe(p.boss);
      expect(!!p.weapon, p.id).toBe(p.slot === 'arm');
      if (p.slot === 'arm') expect(p.ai, p.id).toBeTruthy();
    }
  });
  it('titans: codes are four and six letters of WASD, and no two are alike', () => {
    const codes = Content.titans.all.flatMap((t) => [t.code, t.eliteCode]);
    for (const t of Content.titans.all) {
      expect(t.code, t.id).toMatch(/^[WASD]{4}$/);
      expect(t.eliteCode, t.id).toMatch(/^[WASD]{6}$/);
      expect(t.volumes.some((v) => v.part === 'hatch'), t.id).toBe(true);
    }
    expect(new Set(codes).size).toBe(codes.length);
  });
  it('elites: every titan has one, which says what to look out for in a few words', () => {
    const elites = Content.upgrades.all.filter((u) => u.kind === 'elite');
    for (const t of Content.titans.all) expect(elites.some((u) => u.id.startsWith(`${t.id}.`)), t.id).toBe(true);
    for (const u of elites) { expect(u.trick, u.id).toBeTruthy(); expect(u.trick.split(' ').length, u.id).toBeLessThanOrEqual(10); }
  });
  it('enemies: the first state exists', () => {
    for (const e of Content.enemies.all) expect(e.brain[e.start], e.id).toBeTruthy();
  });
  it('bosses: every one can hurt you with no arm fitted', () => {
    for (const def of Content.bosses.all) {
      const { w, pilot } = scene(), boss = spawn(w, { kind: 'boss', def: def.id, team: 'enemy', at: vec(0, 0, -20), hp: def.hp, volumes: def.volumes });
      const to = sub(eyeOf(pilot), eyeOf(boss));
      Object.assign(boss.intent, { yaw: yawOf(to), pitch: pitchOf(to) });
      const s = newWeapon(def.id, def.weapon.mag);
      for (let i = 0; i < 120; i++) { stepWeapon(w, boss, s, def.weapon, true); run(w, 1 / 60); }
      expect(lost(pilot), def.id).toBeGreaterThan(0);
    }
  });
  it('weapons: slow enough that every fire-rate upgrade still counts', () => {
    const weapons = [
      ...Content.weapons.all.map((d) => [d.id, d] as const),
      ...[...Content.titans.all, ...Content.bosses.all, ...Content.parts.all].map((d) => [d.id, d.weapon] as const),
    ];
    for (const [id, weapon] of weapons) if (weapon) expect(weapon.rate, id).toBeLessThanOrEqual(TICK_RATE / STATS['titan.fireRate'].max);
  });
  it('arenas: nothing that would spoil a fight', () => {
    for (const a of Content.arenas.all) {
      expect(arenaProblems(layoutArena(a)), a.id).toEqual([]);
      expect(a.id.split('.')[0], a.id).toBe(a.biome);
    }
  });
});

describe('registry', () => {
  const card = { name: 'x', text: '', values: {} };
  const load = (path: string, def?: { id: string }) => () => register({ [`../content/${path}.ts`]: { default: def } });
  it('fills in the id from the file name', () => {
    expect([...register({ '../content/gambles/glass-hull.ts': { default: gamble(card) } }).gambles.values()][0].id).toBe('glass-hull');
  });
  it('finds the examples without a list', () => {
    expect(Content.upgrades.all.map((u) => u.id)).toEqual(expect.arrayContaining(['gun.shock', 'magnet.shock', 'icebreaker.encore', 'icebreaker.harpoon']));
  });
  it('names the file when something is wrong', () => {
    expect(load('boons/gun.fire', boon('gun', 'shock', card))).toThrow(/gun\.fire.*must be called gun\.shock/);
    expect(load('duos/shock.magnet', duo('shock', 'magnet', card))).toThrow(/must be called magnet\.shock/);
    expect(load('boons/gun.fire')).toThrow(/default export/);
    expect(load('bosses/nobody', { id: '' })).toThrow(/must start with one of icebreaker/);
    expect(load('gun/x', { id: '' })).toThrow(/no content folder/);
  });
});

// Mistakes an author might make. `npm run typecheck` fails if any of these stops being an error.
describe('typecheck catches', () => {
  it('misspellings, and acting inside a plan', () => {
    const values = { jumps: per(1) };
    // @ts-expect-error no such value
    boon('gun', 'shock', { name: '', text: '', values, on: { hit(c) { c.v.jump; } } });
    // @ts-expect-error a plan can only be edited; it cannot cause anything
    boon('gun', 'shock', { name: '', text: '', values, change: { ult(c) { c.do.heal(1); } } });
    // @ts-expect-error no such stat
    boon('gun', 'shock', { name: '', text: '', values, stats: () => ({ 'gun.speed': { mul: 2 } }) });
    // @ts-expect-error no such fact
    boon('gun', 'shock', { name: '', text: '', values, on: { hitt() {} } });
    // @ts-expect-error no such tag
    boon('gun', 'shock', { name: '', text: '', values, needs: ['frosen'] });
    // @ts-expect-error no such element
    boon('gun', 'acid', { name: '', text: '', values });
  });
});
