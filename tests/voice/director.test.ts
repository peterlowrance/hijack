import { describe, expect, it } from 'vitest';
import { Bot, Keyboard } from '../../src/game/bot';
import type { SimEvent } from '../../src/game/core/events';
import type { Actor } from '../../src/game/core/types';
import { BIOMES, BOSSES, ELEMENTS, TITANS, ACTIONS } from '../../src/game/core/vocab';
import { spawn, type World } from '../../src/game/core/world';
import { Content } from '../../src/game/core/registry';
import { Rng } from '../../src/game/random';
import { Session, type News } from '../../src/game/run/session';
import { newSave } from '../../src/game/run/save';
import { spawnTitan } from '../../src/game/titan/spawn';
import { vec } from '../../src/game/core/vec';
import { LATE, VoiceDirector } from '../../src/voice/director';
import { LINES, type Line } from '../../src/voice/lines';
import { LEVEL, MOMENTS, ruleOf } from '../../src/voice/moments';
import { linesOf, spoken } from '../../src/voice/spoken';
import { TALKS } from '../../src/voice/talks';
import { newCareer } from '../../src/game/run/state';
import { add, scene } from '../game/scene';

const at = { x: 0, y: 0, z: 0 };
const stolen = (titan: Actor, chain = 1): SimEvent => ({ t: 'stolen', titan: titan.id, def: titan.def, chain });
const START: News = { t: 'room', room: 0, biome: 'shipyard', boss: null, elite: false };

/** A director with nothing to tell, an empty world, and a stopwatch. Lines take `length` seconds to say. */
function radio(o: { runs?: number; seed?: number; length?: number } = {}) {
  const { w, pilot } = scene(), d = new VoiceDirector(new Rng(o.seed ?? 1, 'voice'), { career: { ...newCareer(), runs: o.runs ?? 0 }, talks: [] }), length = o.length ?? 4;
  let now = 100, over = 0, saying: Line | null = null;
  const r = {
    d, w, pilot, log: [] as { line: Line; at: number; cut: Line | null }[],
    get now() { return now; },
    get saying() { return now < over ? saying : null; },
    /** One frame. Returns what was started. */
    frame(events: SimEvent[] = [], news: News[] = [], dt = 0.05): Line | null {
      now += dt;
      d.hear(events, w, now);
      d.news(news, now);
      const line = d.next(now, now < over);
      if (line) { r.log.push({ line, at: now, cut: r.saying }); saying = line; over = now + length; }
      return line;
    },
    wait(seconds: number): Line[] {
      const from = r.log.length;
      for (let i = 0; i < seconds * 20; i++) r.frame();
      return r.log.slice(from).map((l) => l.line);
    },
    /** In the seat, as if it had just been stolen. */
    board(def = 'furnace'): Actor {
      if (pilot.seat) w.actors.splice(w.actors.indexOf(pilot.seat), 1);
      const t = spawnTitan(w, def, vec(0, 0, -10));
      t.team = 'player';
      pilot.seat = t;
      return t;
    },
  };
  return r;
}
const moment = (l: Line | null) => l?.moment ?? null;

describe('the lines', () => {
  it('have ids of their own and stay short', () => {
    const all = spoken();
    expect(new Set(all.map((l) => l.id)).size).toBe(all.length);
    for (const l of all) expect(l.text.split(/\s+/).length, l.id).toBeLessThanOrEqual(16);
  });
  it('are about hacking, not stealing', () => {
    expect(spoken().filter((l) => /\b(steal|stole|stolen)\b/i.test(l.text)).map((l) => l.id)).toEqual([]);
  });
  it('are each for a moment that exists, and a duo has whole arguments', () => {
    expect(LINES.filter((l) => !MOMENTS.includes(l.moment)).map((l) => l.id)).toEqual([]);
    expect(new Set(MOMENTS).size).toBe(MOMENTS.length);
    for (const m of MOMENTS.filter((x) => x.startsWith('duo-'))) {
      const lines = LINES.filter((l) => l.moment === m);
      expect(lines.length % 2, m).toBe(0);
      for (let i = 0; i < lines.length; i += 2) expect(lines[i].speaker, m).not.toBe(lines[i + 1].speaker);
    }
  });
  it('talks are short, belong to somebody, and the story can begin', () => {
    for (const t of TALKS) {
      expect(t.lines.length, t.id).toBeGreaterThanOrEqual(1);
      expect(t.lines.length, t.id).toBeLessThanOrEqual(4);
      expect(t.of === null, t.id).toBe(t.kind === 'chapter');
      if (t.of) expect(t.lines.some((l) => l.speaker === t.of), t.id).toBe(true);
    }
    const first = TALKS.find((t) => t.kind === 'chapter');
    expect(first).toMatchObject({ when: 'start' });
    expect(first.needs).toBeUndefined();
  });
  it('cover every titan, boss, place, mod and duo there is', () => {
    const have = new Set(LINES.map((l) => l.moment));
    const want = [
      ...TITANS.map((t) => `steal-${t}`), ...BIOMES.map((b) => `enter-${b}`),
      ...BOSSES.flatMap((b) => [`${b}-appears`, `${b}-half`, `${b}-beaten`]),
      ...ELEMENTS.flatMap((e) => ACTIONS.map((a) => `mod-${e}-${a}`)),
      ...Content.upgrades.all.filter((u) => u.kind === 'duo').map((u) => `duo-${u.id.replace('.', '-')}`),
      ...['arm', 'core', 'legs'].map((s) => `rip-${s}`),
    ];
    expect(want.filter((m) => !have.has(m))).toEqual([]);
  });
});

describe('what gets said', () => {
  it('nothing, when nothing happens', () => {
    expect(radio().wait(30)).toEqual([]);
  });
  it('the first steal of a run, then the titan by name, then nothing for a while', () => {
    const r = radio();
    expect(moment(r.frame([stolen(r.board())]))).toBe('first-steal');
    r.wait(30);
    expect(moment(r.frame([stolen(r.board('tesla'))]))).toBe('steal-tesla');
    r.wait(10);
    expect(r.frame([stolen(r.board('bomber'))])).toBeNull();
    // A new run starts over.
    r.wait(30);
    r.frame([], [START]);
    r.wait(10);
    expect(moment(r.frame([stolen(r.board('bomber'))]))).toBe('first-steal');
  });
  it('a chain of steals', () => {
    const r = radio();
    r.frame([stolen(r.board())]); r.wait(30);
    expect(moment(r.frame([stolen(r.board('tesla'), 2)]))).toBe('steal-second');
    r.wait(30);
    expect(moment(r.frame([stolen(r.board('tesla'), 3)]))).toBe('steal-chain');
  });
  it('the first ult ever is explained, later ones are not, and enemies using theirs are nobody\'s business', () => {
    const r = radio(), t = r.board();
    r.wait(1);
    const ult = (titan: number): SimEvent => ({ t: 'ult', titan, def: 'furnace', at, strike: 0 });
    expect(r.frame([ult(999)])).toBeNull();
    r.pilot.seat = null;
    expect(moment(r.frame([ult(t.id), { t: 'eject', at, vel: at }]))).toBe('ult-first');
    r.wait(60);
    const again = r.board();
    r.wait(1);
    r.pilot.seat = null;
    expect(['ult', 'eject']).toContain(moment(r.frame([ult(again.id), { t: 'eject', at, vel: at }])));
  });
  it('being thrown out, but only if the code was not finished', () => {
    for (const done of [false, true]) {
      const r = radio(), t = r.board();
      r.wait(1);
      r.frame([{ t: 'doomed', titan: t.id, seconds: 5 }]);
      if (done) r.frame([{ t: 'code', result: 'done', typed: 4 }]);
      r.wait(6);
      r.pilot.seat = null;
      expect(moment(r.frame([{ t: 'mode', from: 'titan', to: 'foot' }]))).toBe(done ? null : 'thrown-out');
    }
  });
  it('a boss is introduced once and mocked once', () => {
    const r = radio(), b = add(r.w, 'boss', vec(0, 0, -30), 1000);
    r.w.tick = 10; expect(r.wait(1)).toEqual([]);
    r.w.tick = 90; expect(r.wait(8).map(moment)).toEqual(['icebreaker-appears']);
    b.hp = 400; expect(r.wait(20).map(moment)).toEqual(['icebreaker-half']);
  });
  it('on the way to a boss the crew keeps quiet about it, and about killing somebody to heal', () => {
    const r = radio();
    add(r.w, 'boss', vec(0, 0, -30), 1000);
    r.w.sprint = {} as never;
    r.w.tick = 90;
    r.pilot.hp = 20;
    expect(r.wait(8)).toEqual([]);
  });
  it('elites, climbers, rockets and snipers', () => {
    const r = radio();
    spawnTitan(r.w, 'tesla', vec(20, 0, 0), { elite: Content.upgrades.all.find((u) => u.kind === 'elite') });
    // The very first one has to be explained; the others are only news.
    expect(r.wait(70).map(moment)).toEqual(['elite-first']);
    spawnTitan(r.w, 'tesla', vec(-20, 0, 0), { elite: Content.upgrades.all.find((u) => u.kind === 'elite') });
    expect(r.wait(30).map(moment)).toEqual(['elite-titan']);
    const rocket = spawn(r.w, { kind: 'trooper', def: 'rocket', team: 'enemy', at: vec(9), hp: 9 });
    const sniper = spawn(r.w, { kind: 'trooper', def: 'sniper', team: 'enemy', at: vec(12), hp: 9 });
    const warn = (who: number): SimEvent => ({ t: 'warn', who, seconds: 1, at, aim: at, radius: 0 });
    // Rocket troopers are only a worry for whoever sits in a titan.
    expect(r.frame([warn(rocket.id)])).toBeNull();
    const seat = r.board();
    expect(moment(r.frame([warn(rocket.id)]))).toBe('rocket-troopers');
    r.wait(10);
    expect(moment(r.frame([warn(sniper.id)]))).toBe('sniper-aim');
    r.wait(10);
    for (let i = 0; i < 4; i++) spawn(r.w, { kind: 'swarm', def: 'climber', team: 'enemy', at: vec(), hp: 5 }).troop.clingTo = seat.id;
    expect(moment(r.frame())).toBe('climbers');
  });
  it('low health on foot, and the kill that saves you', () => {
    const r = radio();
    r.pilot.hp = 20;
    expect(moment(r.frame())).toBe('foot-low');
    r.wait(15);
    const heal = (source: string | null): SimEvent => ({ t: 'heal', amount: 12, by: r.pilot.id, source, element: null });
    expect(r.frame([heal('popsicle')])).toBeNull();
    expect(moment(r.frame([heal('glory')]))).toBe('close-kill-save');
  });
  it('new mods, not second copies; a gamble; both halves of a duo in order', () => {
    const took = (id: string, kind: 'boon' | 'duo' | 'gamble' | 'glue', level = 1): News => ({ t: 'took', id, kind, level });
    const r = radio();
    expect(moment(r.frame([], [took('stomp.frost', 'boon')]))).toBe('mod-frost-stomp');
    r.wait(10);
    expect(r.frame([], [took('stomp.fire', 'boon', 2)])).toBeNull();
    expect(r.frame([], [took('chisel', 'glue')])).toBeNull();
    expect(moment(r.frame([], [took('glass-hull', 'gamble')]))).toBe('gamble');
    r.wait(10);
    expect(r.frame([], [took('fire.frost', 'duo')])?.id).toBe('duo-fire-frost-cinder');
    expect(r.wait(6).map((l) => l.id)).toEqual(['duo-fire-frost-whiteout']);
  });
  it('the end of a run, but no speech for giving up', () => {
    const r = radio();
    r.frame();
    expect(r.frame([], [{ t: 'over', won: false }])).toBeNull();
    r.pilot.alive = false;
    r.frame();
    expect(moment(r.frame([], [{ t: 'over', won: false }]))).toBe('death');
    expect(moment(radio().frame([], [{ t: 'over', won: true }]))).toBe('win');
  });
  it('a new run is only new to someone who has had one', () => {
    expect(moment(radio().frame([], [START]))).toBeNull();
    expect(moment(radio({ runs: 3 }).frame([], [START]))).toBe('new-run');
    const r = radio();
    r.frame([], [START]);
    r.w.tick = 40;
    expect(r.wait(2).map(moment)).toEqual(['enter-shipyard']);
  });
});

describe('manners', () => {
  it('a line that had to wait too long is never said', () => {
    const r = radio();
    r.frame([], [{ t: 'revived', left: 0 }]);
    r.wait(4 - LATE - 0.3);
    r.frame([], [{ t: 'took', id: 'gun.fire', kind: 'boon', level: 1 }]);
    expect(r.wait(10)).toEqual([]);
    // Just in time: the other one finishes within the limit, and there is a breath in between.
    r.frame([], [{ t: 'took', id: 'gun.fire', kind: 'boon', level: 1 }]);
    r.wait(3.8);
    r.frame([], [{ t: 'took', id: 'gun.frost', kind: 'boon', level: 1 }]);
    expect(r.wait(3).map(moment)).toEqual(['mod-frost-gun']);
  });
  it('a warning cuts off a joke; a joke cuts off nothing', () => {
    const r = radio(), t = r.board();
    r.frame([stolen(t)]);
    r.wait(1);
    const line = r.frame([{ t: 'doomed', titan: t.id, seconds: 5 }]);
    expect(moment(line)).toBe('titan-doomed');
    expect(r.log.at(-1).cut.moment).toBe('first-steal');
    r.wait(1);
    expect(r.frame([{ t: 'ult', titan: t.id, def: t.def, at, strike: 0 }])).toBeNull();
  });
  it('of two things at once, the warning is said', () => {
    const r = radio(), t = r.board();
    expect(moment(r.frame([stolen(t), { t: 'doomed', titan: t.id, seconds: 5 }]))).toBe('titan-doomed');
  });
  it('a warning about a titan is worthless once you are out of it', () => {
    const r = radio(), t = r.board();
    r.pilot.hp = 20;
    r.frame();
    r.pilot.seat = null;
    expect(moment(r.frame([{ t: 'doomed', titan: t.id, seconds: 5 }]))).toBe('foot-low');
  });
  it('finishing the code calls off the order to type it', () => {
    const r = radio(), t = r.board();
    r.wait(1);
    expect(r.frame([{ t: 'doomed', titan: t.id, seconds: 5 }, { t: 'code', result: 'done', typed: 4 }])).toBeNull();
  });
  it('an argument stops for a real warning', () => {
    const r = radio();
    r.frame([], [{ t: 'took', id: 'fire.frost', kind: 'duo', level: 1 }]);
    r.pilot.hp = 10;
    expect(r.wait(10).map(moment)).toEqual(['foot-low']);
  });
  it('the same world and seed give the same words', () => {
    const say = () => {
      const r = radio({ seed: 5 });
      for (let i = 0; i < 12; i++) { r.frame([stolen(r.board(TITANS[i % 8]), i % 4)]); r.wait(20); }
      return r.log.map((l) => l.line.id);
    };
    expect(say()).toEqual(say());
  });
});

it('keeps its manners through a whole run played by a bot', () => {
  const seed = 11;
  const save = newSave(), game = new Session(save), bot = new Bot('average', seed), keys = new Keyboard();
  const d = new VoiceDirector(new Rng(seed, 'voice'), { career: save.career }), log: { line: Line; at: number; until: number }[] = [];
  const talks = new Set(TALKS.map((t) => t.id));
  game.begin({ seed });
  let events: readonly SimEvent[] = [], world: World | null = null, now = 0, over = 0;
  for (let i = 0; i < 60 * 60 * 6 && game.phase !== 'results'; i++) {
    if (game.world !== world) { world = game.world; keys.yaw = world.player.pilot.yaw; keys.pitch = 0; events = []; }
    for (const e of bot.play(game, events, keys.yaw, keys.pitch)) keys.push(e);
    if (game.running) events = game.step(keys.frame());
    now += 1 / 60;
    d.hear(events, world, now);
    d.news(game.takeNews(), now, game.results);
    const line = d.next(now, now < over), last = log.at(-1);
    if (d.cut) { over = now; last.until = now; }
    if (!line) continue;
    // A talk begins where it is quiet. What follows its first line may be said anywhere.
    if (line.id === linesOf(TALKS.find((t) => t.id === line.moment) ?? TALKS[0])[0].id) expect(game.phase === 'doors' || !!world.fight?.opening, line.id).toBe(true);
    if (last && now < last.until) {
      expect(ruleOf(line.moment).level).toBeGreaterThan(ruleOf(last.line.moment).level);
      expect(ruleOf(line.moment).level).toBeGreaterThanOrEqual(LEVEL.warning);
      last.until = now;
    }
    const before = log.filter((l) => l.line.id === line.id).at(-1);
    if (before && !talks.has(line.moment)) expect(now - before.at, line.id).toBeGreaterThanOrEqual(30);
    over = now + 4;
    log.push({ line, at: now, until: over });
  }
  expect(log.length).toBeGreaterThan(3);
  // The hook of the story, whole, in the first minute of a first run.
  const hook = log.filter((l) => l.line.moment === TALKS[0].id);
  // A line cut off by a warning is said again.
  expect(hook.map((l) => l.line.text).filter((t, i, all) => t !== all[i - 1])).toEqual(TALKS[0].lines.map((l) => l.text));
  expect(hook.at(-1).until).toBeLessThan(60);
  // Mostly quiet: the crew talks for less than half of the time.
  const talking = log.reduce((s, l) => s + l.until - l.at, 0);
  expect(talking / now).toBeLessThan(0.5);
}, 120_000);
