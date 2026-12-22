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
import { LEVEL, ruleOf } from '../../src/voice/moments';
import { add, scene } from '../game/scene';

const at = { x: 0, y: 0, z: 0 };
const stolen = (titan: Actor, chain = 1): SimEvent => ({ t: 'stolen', titan: titan.id, def: titan.def, chain });
const START: News = { t: 'room', room: 0, biome: 'shipyard', boss: null, elite: false };

/** A director, an empty world, and a stopwatch. Lines take `length` seconds to say. */
function radio(o: { runs?: number; seed?: number; length?: number } = {}) {
  const { w, pilot } = scene(), d = new VoiceDirector(new Rng(o.seed ?? 1, 'voice'), o), length = o.length ?? 4;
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
    expect(LINES).toHaveLength(120);
    expect(new Set(LINES.map((l) => l.id)).size).toBe(LINES.length);
    for (const l of LINES) expect(l.text.split(/\s+/).length, l.id).toBeLessThanOrEqual(15);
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
  it('elites, climbers, rockets and snipers', () => {
    const r = radio();
    spawnTitan(r.w, 'tesla', vec(20, 0, 0), { elite: Content.upgrades.all.find((u) => u.kind === 'elite') });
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
    expect(moment(r.frame([heal(null)]))).toBe('close-kill-save');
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
  const d = new VoiceDirector(new Rng(seed, 'voice')), log: { line: Line; at: number; until: number }[] = [];
  game.begin({ seed });
  let events: readonly SimEvent[] = [], world: World | null = null, now = 0, over = 0;
  for (let i = 0; i < 60 * 60 * 6 && game.phase !== 'results'; i++) {
    if (game.world !== world) { world = game.world; keys.yaw = world.player.pilot.yaw; keys.pitch = 0; events = []; }
    for (const e of bot.play(game, events, keys.yaw, keys.pitch)) keys.push(e);
    if (game.running) events = game.step(keys.frame());
    now += 1 / 60;
    d.hear(events, world, now);
    d.news(game.takeNews(), now);
    const line = d.next(now, now < over);
    if (!line) continue;
    const last = log.at(-1);
    if (last && now < last.until) {
      expect(ruleOf(line.moment).level).toBeGreaterThan(ruleOf(last.line.moment).level);
      expect(ruleOf(line.moment).level).toBeGreaterThanOrEqual(LEVEL.warning);
      last.until = now;
    }
    const before = log.filter((l) => l.line.id === line.id).at(-1);
    if (before) expect(now - before.at, line.id).toBeGreaterThanOrEqual(30);
    over = now + 4;
    log.push({ line, at: now, until: over });
  }
  expect(log.length).toBeGreaterThan(3);
  // Mostly quiet: the crew talks for less than half of the time.
  const talking = log.reduce((s, l) => s + l.until - l.at, 0);
  expect(talking / now).toBeLessThan(0.5);
}, 120_000);
