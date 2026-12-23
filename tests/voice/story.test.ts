import { describe, expect, it, vi } from 'vitest';
import type { SimEvent } from '../../src/game/core/events';
import { vec } from '../../src/game/core/vec';
import { ACTIONS, BIOMES, BOSSES, ELEMENTS, TITANS, type BiomeId, type BossId } from '../../src/game/core/vocab';
import { spawn } from '../../src/game/core/world';
import { Content } from '../../src/game/core/registry';
import { Rng } from '../../src/game/random';
import type { News } from '../../src/game/run/session';
import { newCareer, type Career } from '../../src/game/run/state';
import { own } from '../../src/game/core/triggers';
import { spawnTitan } from '../../src/game/titan/spawn';
import { VoiceDirector } from '../../src/voice/director';
import type { Line, Speaker } from '../../src/voice/lines';
import { newMemory, type Memory } from '../../src/voice/memory';
import { MOMENTS } from '../../src/voice/moments';
import type { Talk } from '../../src/voice/talks';
import { scene } from '../game/scene';
import { ended } from './ended';

const at = { x: 0, y: 0, z: 0 };
const room = (n: number, biome: BiomeId = 'shipyard', boss: BossId | null = null): News => ({ t: 'room', room: n, biome, boss, elite: false });
const line = (moment: string, n = 0, speaker: Speaker = 'static'): Line => ({ id: `${moment}.${n}`, speaker, moment, situation: '', text: 'Words.', callback: false });
const talk = (id: string, o: Partial<Talk> = {}, n = 2): Talk =>
  ({ id, kind: o.of ? 'private' : 'chapter', of: null, when: 'doors', lines: Array.from({ length: n }, (_, i) => ({ speaker: i % 2 ? 'cinder' : 'static', text: 'Words.' })), ...o });

/** Run after run with made-up words. Every line takes two seconds. */
function crew(o: { lines?: Line[]; talks?: Talk[]; career?: Partial<Career>; memory?: Memory; seed?: number } = {}) {
  const career = { ...newCareer(), ...o.career }, memory = o.memory ?? newMemory(), keep = vi.fn();
  const d = new VoiceDirector(new Rng(o.seed ?? 1, 'voice'), { career, memory, keep, lines: o.lines ?? [], talks: o.talks ?? [] });
  let now = 100, over = 0, { w, pilot } = scene();
  const c = {
    d, career, memory, keep, log: [] as string[], cuts: 0,
    get w() { return w; }, get pilot() { return pilot; },
    frame(events: SimEvent[] = [], news: News[] = [], results = null): string | null {
      now += 0.05;
      d.hear(events, w, now);
      d.news(news, now, results);
      const said = d.next(now, now < over);
      if (d.cut) { over = now; c.cuts++; }
      if (said) { over = now + 2; c.log.push(said.id); }
      return said?.id ?? null;
    },
    wait(seconds: number): string[] {
      const from = c.log.length;
      for (let i = 0; i < seconds * 20; i++) c.frame();
      return c.log.slice(from);
    },
    /** A new room, with whoever plays standing still. */
    enter(n: number, biome?: BiomeId, boss?: BossId): string | null {
      ({ w, pilot } = scene());
      w.tick = 30;
      if (!n) pilot.safeUntil = 1200;
      return c.frame([], [room(n, biome, boss)]);
    },
    shot: (): string | null => c.frame([{ t: 'warn', who: 0, seconds: 1, at, aim: at, radius: 0 }]),
    doors: (): string | null => c.frame([], [{ t: 'doors' }]),
    die(o: Parameters<typeof ended>[0] = {}): string | null {
      pilot.alive = false;
      c.frame();
      const r = ended(o);
      career.runs++; career.deepest = Math.max(career.deepest, r.room);
      return c.frame([], [{ t: 'over', won: false }], r);
    },
    lesson(step: string): void { w.fight = { opening: { step } } as never; },
  };
  return c;
}

describe('the crew talks for longer', () => {
  it('one chapter at the start, one at the doors, each once and in order, over several runs', () => {
    const talks = [talk('a', { when: 'start' }), talk('b'), talk('c', { when: 'start' }), talk('d'), talk('e')], c = crew({ talks });
    c.enter(0); expect(c.wait(20)).toEqual(['a-0-static', 'a-1-cinder']);
    expect(c.log).toEqual(['a-0-static', 'a-1-cinder']);
    c.enter(1); expect(c.wait(10)).toEqual([]);
    c.doors(); expect(c.wait(20)).toEqual(['b-0-static', 'b-1-cinder']);
    c.enter(2); c.doors(); expect(c.wait(20)).toEqual([]);
    c.die(); c.log.length = 0;
    c.enter(0); c.wait(20);
    c.enter(1); c.doors(); c.wait(20);
    c.enter(2); c.doors(); c.wait(20);
    expect(c.log).toEqual(['c-0-static', 'c-1-cinder', 'd-0-static', 'd-1-cinder']);
    expect(c.memory.told).toEqual(['a', 'b', 'c', 'd']);
    expect(c.keep).toHaveBeenCalled();
  });
  it('a chapter whose time has not come holds back the later ones', () => {
    const talks = [talk('a', { needs: 'bossBeaten' }), talk('b')], c = crew({ talks });
    c.enter(1); c.doors(); expect(c.wait(9)).toEqual([]);
    c.career.bossKills.icebreaker = 1;
    c.enter(2); c.doors(); expect(c.wait(9)).toEqual(['a-0-static', 'a-1-cinder']);
    const won = crew({ talks: [talk('w', { needs: 'won' })], career: { wins: 1 } });
    won.enter(1); won.doors(); expect(won.wait(9)).toHaveLength(2);
    const far = crew({ talks: [talk('g', { needs: 'graveyard' })] });
    far.enter(8, 'skycity'); far.doors(); expect(far.wait(9)).toEqual([]);
    far.enter(12, 'graveyard'); far.doors(); expect(far.wait(9)).toHaveLength(2);
  });
  it('goes on through a fight and through a door: nobody has to stand still to hear it', () => {
    const c = crew({ talks: [talk('a', { when: 'start' }, 3), talk('b', {}, 3)], lines: [line('new-run')], career: { runs: 3 } });
    expect(c.enter(0)).toBe('new-run.0');
    c.pilot.safeUntil = 0; c.shot();
    expect(c.wait(5)).toEqual(['a-0-static']);
    c.shot(); expect(c.wait(9)).toEqual(['a-1-cinder', 'a-2-static']);
    c.doors(); expect(c.wait(2)).toEqual(['b-0-static']);
    c.enter(1); c.shot(); expect(c.wait(9)).toEqual(['b-1-cinder', 'b-2-static']);
    expect(c.cuts).toBe(0);
  });
  it('a boss ends it; what was not heard to the end comes again from the beginning in the next run', () => {
    const c = crew({ talks: [talk('b', {}, 3)] });
    c.enter(2); c.doors(); expect(c.wait(4)).toEqual(['b-0-static', 'b-1-cinder']);
    c.enter(3, 'shipyard', 'icebreaker'); expect(c.cuts).toBe(1); expect(c.wait(9)).toEqual([]); expect(c.memory.told).toEqual([]);
    c.frame([], [{ t: 'over', won: false }], ended({ quit: true })); c.enter(0); c.enter(1); c.doors();
    expect(c.wait(12)).toEqual(['b-0-static', 'b-1-cinder', 'b-2-static']);
  });
  it('counts as heard once its last line has begun', () => {
    const c = crew({ talks: [talk('b')] });
    c.enter(2); c.doors(); c.wait(3.7);
    expect(c.log.at(-1)).toBe('b-1-cinder');
    c.enter(3, 'shipyard', 'icebreaker'); expect(c.cuts).toBe(1); expect(c.memory.told).toEqual(['b']);
  });
  it('gives way to a warning, and then goes on', () => {
    const c = crew({ talks: [talk('b', {}, 3)], lines: [line('foot-low')] });
    c.enter(1); c.doors(); c.wait(1.6);
    c.pilot.hp = 10;
    expect(c.frame()).toBe('foot-low.0');
    expect(c.wait(12)).toEqual(['b-0-static', 'b-1-cinder', 'b-2-static']);
  });
  it('the results screen: a chapter for it, which the next run makes up for when nobody stayed', () => {
    const talks = [talk('r', { when: 'results' }), talk('b', { when: 'start' })], c = crew({ talks, lines: [line('death')] });
    expect(c.enter(0)).toBeNull(); c.doors(); expect(c.wait(9)).toEqual([]);
    expect(c.die()).toBe('death.0');
    expect(c.wait(9)).toEqual(['r-0-static', 'r-1-cinder']);
    const hasty = crew({ talks });
    hasty.enter(0); hasty.die();
    hasty.enter(0);
    expect(hasty.wait(9).slice(0, 2)).toEqual(['r-0-static', 'r-1-cinder']);
    expect(hasty.memory.owed).toBeNull();
  });
  it('nobody talks to somebody who gave up', () => {
    const c = crew({ talks: [talk('r', { when: 'results' })] });
    c.enter(0); c.frame([], [{ t: 'over', won: false }], ended({ quit: true })); expect(c.wait(9)).toEqual([]);
  });
  it('at most two private stories a run, each in order, from whoever has told the fewest', () => {
    const of = (who: Speaker, n: number): Talk => talk(`${who}${n}`, { of: who, lines: [{ speaker: who, text: 'Words.' }] });
    const c = crew({ talks: [of('static', 1), of('static', 2), of('cinder', 1), of('cinder', 2)] }), runs: string[][] = [];
    for (let r = 0; r < 2; r++) {
      const from = c.log.length;
      c.enter(0);
      for (let n = 1; n < 6; n++) { c.enter(n); c.doors(); c.wait(6); }
      runs.push(c.log.slice(from).sort());
      c.die();
    }
    expect(runs).toEqual([['cinder1-0-cinder', 'static1-0-static'], ['cinder2-0-cinder', 'static2-0-static']]);
  });
  it('a first run: over the quiet beginning and the first few soldiers, but not over the rest of the lesson', () => {
    const c = crew({ talks: [talk('a', { when: 'start' }, 3), talk('b', { when: 'start' })] });
    c.enter(0); c.log.length = 0; c.lesson('move');
    c.wait(1); c.lesson('shoot'); c.shot();
    expect(c.cuts).toBe(0);
    expect(c.wait(10)).toEqual(['a-0-static', 'a-1-cinder', 'a-2-static']);
    const late = crew({ talks: [talk('a', { when: 'start' }, 3)] });
    late.enter(0); late.lesson('move'); late.wait(2); late.lesson('grapple');
    late.frame(); expect(late.cuts).toBe(1); expect(late.wait(20)).toEqual([]);
  });
});

describe('hardly ever the same words', () => {
  const three = [line('gamble', 0), line('gamble', 1, 'cinder'), line('gamble', 2, 'redline')];
  const gamble: News = { t: 'took', id: 'glass-hull', kind: 'gamble', level: 1 };
  it('what was said least in all those runs, then what was said longest ago', () => {
    const memory = newMemory(), heard: string[] = [];
    // A new page every time: only the memory goes on.
    for (let i = 0; i < 6; i++) heard.push(crew({ lines: three, memory, seed: i }).frame([], [gamble]));
    expect(new Set(heard.slice(0, 3)).size).toBe(3);
    expect(heard.slice(3)).toEqual(heard.slice(0, 3));
    memory.said['gamble.1'][0] = 1;
    expect(crew({ lines: three, memory }).frame([], [gamble])).toBe('gamble.1');
  });
  it('somebody else than last time, if both are new', () => {
    for (let seed = 0; seed < 8; seed++) {
      const c = crew({ lines: [line('revive', 0), line('gamble', 0), line('gamble', 1, 'cinder')], seed });
      c.frame([], [{ t: 'revived', left: 0 }]); c.wait(4);
      expect(c.frame([], [gamble])).toBe('gamble.1');
    }
  });
  it('the particular remark first, and the plain one once that is worn out', () => {
    const c = crew({ lines: [line('back-killer-grunt'), line('new-run')], career: { runs: 1 } });
    const next = (): string => { c.die({ by: 'grunt', room: 5 }); c.memory.last.twice = false; c.wait(300); return c.enter(0); };
    expect([next(), next(), next()]).toEqual(['back-killer-grunt.0', 'new-run.0', 'back-killer-grunt.0']);
  });
});

/** What has to happen for each moment. Not one may be missing: a line for it would never be heard. */
describe('every moment there is can come up', () => {
  const one = (moment: string, memory?: Memory, career?: Partial<Career>) => crew({ lines: [line(moment)], memory, career });
  const titan = (c: ReturnType<typeof crew>, def = 'furnace') => { const t = spawnTitan(c.w, def, vec(0, 0, -10)); t.team = 'player'; c.pilot.seat = t; return t; };
  const stolen = (def: string, chain: number) => (m: string) => { const c = one(m); if (m !== 'first-steal') { c.frame([{ t: 'stolen', titan: titan(c).id, def, chain: 1 }]); c.wait(1); } return c.frame([{ t: 'stolen', titan: titan(c, def).id, def, chain }]); };
  const news = (n: News) => (m: string) => one(m).frame([], [n]);
  const back = (o: Parameters<typeof ended>[0], boss?: BossId, wins = 0) => (m: string) => {
    const c = one(m, undefined, { runs: 1, wins, deepest: 1 });
    c.enter(o.room ?? 0, o.biome, boss);
    if (o.won || o.quit) c.frame([], [{ t: 'over', won: !!o.won }], ended(o)); else c.die(o);
    return c.enter(0);
  };
  const troop = (def: string) => (m: string) => { const c = one(m); titan(c); const a = spawn(c.w, { kind: 'trooper', def, team: 'enemy', at: vec(9), hp: 9 }); return c.frame([{ t: 'warn', who: a.id, seconds: 1, at, aim: at, radius: 0 }]); };
  const boss = (id: BossId, hp: number, memory?: Memory, career?: Partial<Career>) => (m: string) => { const c = one(m, memory, career); c.w.tick = 90; spawn(c.w, { kind: 'boss', def: id, team: 'enemy', at: vec(0, 0, -30), hp: 100 }).hp = hp; return c.frame(); };
  const doom = (events: (t: number) => SimEvent[], out: boolean, first = false) => (m: string) => {
    const c = one(m), t = titan(c), ult: SimEvent = { t: 'ult', titan: t.id, def: t.def, at, strike: 0 };
    c.frame(first ? [] : [ult]); c.wait(1);
    if (out) { c.frame([{ t: 'doomed', titan: t.id, seconds: 5 }]); c.pilot.seat = null; }
    return c.frame(events(t.id));
  };
  const sprint = (b: BiomeId, boss: BossId, ev: SimEvent) => (m: string) => { const c = one(m); c.frame([], [{ t: 'sprint', name: '', goal: '', biome: b, boss }]); c.w.sprint = { boss } as never; return c.frame([ev]); };

  const how: Record<string, (m: string) => string | null> = {
    'new-run': back({ room: 5 }), 'back-chain': back({ room: 5, bestChain: 4 }), 'back-best': back({ room: 5 }), 'back-early': back({ room: 1 }), 'back-late': back({ room: 13, biome: 'graveyard' }),
    'back-won': back({ won: true, room: 15 }, 'colossus', 1), 'back-won-again': back({ won: true, room: 15 }, 'colossus', 2), 'back-quit': back({ quit: true }),
    'back-same': (m) => { const c = one(m); for (let i = 0; i < 2; i++) { c.enter(0); c.die({ by: 'drone' }); } return c.enter(0); },
    'back-killer-titan': back({ by: 'tesla' }), 'back-killer-acid': back({ by: 'arena' }),
    'sprint-fell': sprint('shipyard', 'icebreaker', { t: 'fell', at, over: false }),
    'first-steal': stolen('tesla', 1), steal: stolen('tesla', 1), 'steal-second': stolen('tesla', 2), 'steal-chain': stolen('tesla', 3),
    'titan-low': (m) => { const c = one(m); titan(c).hp = 1; return c.frame(); }, 'foot-low': (m) => { const c = one(m); c.pilot.hp = 9; return c.frame(); },
    'titan-doomed': doom((titan) => [{ t: 'doomed', titan, seconds: 5 }], false), 'ult-first': doom((titan) => [{ t: 'ult', titan, def: 'furnace', at, strike: 0 }], false, true), ult: doom((titan) => [{ t: 'ult', titan, def: 'furnace', at, strike: 0 }], false),
    eject: doom(() => [{ t: 'eject', at, vel: at }], true), 'thrown-out': doom(() => [{ t: 'mode', from: 'titan', to: 'foot' }], true),
    'close-kill-save': (m) => { const c = one(m); c.pilot.hp = 9; c.frame(); return c.frame([{ t: 'heal', amount: 9, by: c.pilot.id, source: 'glory', element: null }]); },
    'elite-first': (m) => how['elite-titan'](m), 'password-late': (m) => one(m).frame([{ t: 'password', titan: 1, stage: 'late', typed: 0, key: null }]),
    'password-open': (m) => { const c = one(m), t = titan(c); t.fitted = [own(Content.upgrades.all.find((u) => u.kind === 'elite'))]; return c.frame([{ t: 'stolen', titan: t.id, def: t.def, chain: 1 }]); },
    'elite-titan': (m) => { const c = one(m); spawnTitan(c.w, 'tesla', vec(20), { elite: Content.upgrades.all.find((u) => u.kind === 'elite') }); return c.frame(); },
    climbers: (m) => { const c = one(m), t = titan(c); for (let i = 0; i < 4; i++) spawn(c.w, { kind: 'swarm', def: 'climber', team: 'enemy', at: vec(), hp: 5 }).troop.clingTo = t.id; return c.frame(); },
    'rocket-troopers': troop('rocket'), 'sniper-aim': troop('sniper'),
    harpooned: (m) => { const c = one(m), t = titan(c), a = spawn(c.w, { kind: 'trooper', def: 'harpooner', team: 'enemy', at: vec(9), hp: 9 }); expect(c.frame()).toBeNull(); a.troop.state = 'haul'; a.troop.hooked = t.id; return c.frame(); },
    jetpack: (m) => { const c = one(m); expect(c.frame([{ t: 'jet', who: 5, stage: 'light' }])).toBeNull(); return c.frame([{ t: 'jet', who: 5, stage: 'up' }]); },
    gamble: news({ t: 'took', id: 'glass-hull', kind: 'gamble', level: 1 }), revive: news({ t: 'revived', left: 0 }), win: news({ t: 'over', won: true }), death: (m) => one(m).die(),
  };
  for (const { id } of Content.changes.all) how[`change-${id}`] = (m) => { const c = one(m); c.w.arena = { id } as never; return c.frame([{ t: 'change', stage: 'warn', at, seconds: 3 }]); };
  for (const slot of ['arm', 'core', 'legs'] as const) how[`rip-${slot}`] = (m) => one(m).frame([{ t: 'partRipped', part: '', slot }]);
  for (const e of Content.enemies.all) how[`back-killer-${e.id}`] = back({ by: e.id });
  for (const t of TITANS) { how[`back-titan-${t}`] = back({ stolen: { [t]: 2 } }); how[`steal-${t}`] = stolen(t, 1); }
  for (const e of ELEMENTS) for (const a of ACTIONS) how[`mod-${e}-${a}`] = news({ t: 'took', id: `${a}.${e}`, kind: 'boon', level: 1 });
  for (const u of Content.upgrades.all) if (u.kind === 'duo') how[`duo-${u.id.replace('.', '-')}`] = news({ t: 'took', id: u.id, kind: 'duo', level: 1 });
  BIOMES.forEach((b, i) => {
    const id = BOSSES[i];
    how[`enter-${b}`] = (m) => { const c = one(m); c.enter(4, b); return c.frame(); };
    how[`again-${b}`] = (m) => { const c = one(m); c.enter(4, b); c.die({ room: 4, biome: b }); c.enter(4, b); return c.frame(); };
    how[`sprint-start-${b}`] = (m) => { const c = one(m); c.frame([], [{ t: 'sprint', name: '', goal: '', biome: b, boss: id }]); c.w.tick = 30; return c.frame(); };
    how[`sprint-end-${b}`] = sprint(b, id, { t: 'sprintDone' });
    how[`sprint-boss-${id}`] = sprint(b, id, { t: 'cameo', who: 1, scene: 0, stage: 'enters', at });
    how[`${id}-appears`] = boss(id, 100); how[`${id}-half`] = boss(id, 40);
    how[`again-${id}-lost`] = boss(id, 100, { ...newMemory(), lost: [id] }, { bossKills: { [id]: 1 } }); how[`again-${id}-won`] = boss(id, 100, undefined, { bossKills: { [id]: 1 } });
    how[`back-boss-${id}`] = back({ room: 3 }, id);
    how[`${id}-beaten`] = news(id === 'colossus' ? { t: 'cards', reward: { kind: 'part', boss: id, parts: [] } } : { t: 'wreck', boss: id });
  });

  it('and nothing else is asked for here', () => expect(Object.keys(how).sort()).toEqual([...MOMENTS].sort()));
  it.each(MOMENTS)('%s', (m) => expect(how[m](m)).toBe(`${m}.0`));
});
