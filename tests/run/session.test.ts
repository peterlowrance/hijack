import { describe, expect, it } from 'vitest';
import { Bot, Keyboard, type BotKind } from '../../src/game/bot';
import { destroy } from '../../src/game/core/damage';
import { hashWorld } from '../../src/game/core/hash';
import { stat } from '../../src/game/core/stats';
import { Content } from '../../src/game/core/registry';
import type { SimEvent } from '../../src/game/core/events';
import { copy } from '../../src/game/core/vec';
import { Btn, NO_INPUT, type InputFrame } from '../../src/game/input';
import { MODES } from '../../src/game/run/modes';
import { ROOMS } from '../../src/game/run/rooms';
import { newSave, readSave, writeSave, type Save } from '../../src/game/run/save';
import { Session, type Start } from '../../src/game/run/session';

const open = (o: Partial<Start> = {}, save: Save = newSave(), store?: (t: string) => void): Session => {
  const g = new Session(save, store);
  g.begin({ seed: 3, ...o });
  return g;
};
const step = (g: Session, n: number, input: InputFrame = NO_INPUT): void => { for (let i = 0; i < n; i++) g.step(input); };
/** Keeps the pilot alive and kills everyone, until something other than the fight is going on. */
function beat(g: Session): void {
  for (let i = 0; i < 60 * 240 && (g.phase === 'fight' || g.phase === 'won'); i++) {
    const w = g.world;
    w.player.pilot.safeUntil = Infinity;
    if (i % 20 === 19) for (const a of [...w.actors]) if (a.alive && a.team === 'enemy') destroy(w, a, w.player.holder);
    g.step(NO_INPUT);
  }
}
/** Walks into a door. */
function through(g: Session, i = 0): void {
  g.step(NO_INPUT);
  Object.assign(g.world.player.pilot.pos, copy(g.world.arena.doors[i].at));
  g.step(NO_INPUT);
}
/** Holds E on the wreck until something comes off. */
function rip(g: Session): void {
  for (let i = 0; i < 1200 && g.phase === 'wreck'; i++) {
    const boss = g.world.actors.find((a) => a.boss), part = boss.boss.wreck?.[0];
    if (part && g.world.player.mode.k === 'foot') Object.assign(g.world.player.pilot.pos, part.at);
    g.step({ ...NO_INPUT, held: Btn.use, pressed: i % 30 ? 0 : Btn.use });
  }
}
/** A bot at the keys, for up to `most` seconds. */
function play(kind: BotKind, seed: number, most = 150): { g: Session; hash: number } {
  const g = open({ seed }), bot = new Bot(kind, seed), keys = new Keyboard();
  let events: readonly SimEvent[] = [], w = null, hash = 0;
  for (let i = 0; i < 60 * most && g.phase !== 'results'; i++) {
    if (g.world !== w) { w = g.world; keys.yaw = w.player.pilot.yaw; events = []; }
    for (const e of bot.play(g, events, keys.yaw, keys.pitch)) keys.push(e);
    if (g.running) events = g.step(keys.frame());
    if (i % 60 === 0) hash = (Math.imul(hash, 31) + hashWorld(g.world)) >>> 0;
  }
  return { g, hash };
}

describe('a run', () => {
  it('leaves the player alone in the first room until they touch something, and then it starts', () => {
    const g = open({ opening: false }), hp = () => g.world.player.pilot.hp;
    step(g, 60 * 18);
    expect(hp()).toBe(100);
    const h = open({ opening: false });
    step(h, 1, { ...NO_INPUT, moveZ: 1 });
    step(h, 60 * 18);
    expect(h.world.player.pilot.hp).toBeLessThan(100);
  });

  it('goes from the title through fights, cards, doors, bosses and torn-off parts to a win', () => {
    let saved = '';
    const g = open({}, newSave(), (t) => { saved = t; }), rooms: number[] = [], phases = new Set<string>();
    let last = '';
    for (let n = 0; n < 400 && g.phase !== 'results'; n++) {
      phases.add(g.phase); last ||= g.phase;
      if (g.phase === 'fight') { rooms.push(g.run.room); beat(g); }
      else if (g.phase === 'cards') { const had = g.run.upgrades.length + g.run.guns.length; expect(g.cards.length).toBeGreaterThan(0); g.choose(0); expect(g.run.upgrades.length + g.run.guns.length).toBeGreaterThanOrEqual(had); }
      else if (g.phase === 'doors') {
        if (g.gate) {
          step(g, 240);
          const prize = g.world.actors.find((a) => a.kind === 'titan' && a.alive);
          expect(prize && g.world.tick < prize.kneelUntil, 'a titan waits to wear the new part').toBe(true);
        }
        through(g, g.doors.length - 1);
      }
      else if (g.phase === 'wreck') { rip(g); last = ''; }
      else if (g.phase === 'sprint') { Object.assign(g.world.player.pilot.pos, copy(g.world.sprint.ways.at(-1).at)); step(g, 90); }
      else step(g, 1);
    }
    expect(rooms).toEqual(Array.from({ length: ROOMS }, (_, i) => i));
    expect([...phases]).toEqual(expect.arrayContaining(['fight', 'cards', 'doors', 'wreck']));
    expect(g.results).toMatchObject({ won: true, cleared: ROOMS, killedBy: null });
    expect(last, 'from the wreck of the last boss straight to the results').toBe('won');
    // Three bosses, three parts carried on.
    expect(g.run.upgrades.filter((u) => Content.parts.has(u.id)).reduce((n, u) => n + u.level, 0)).toBe(3);
    const save = readSave(saved);
    expect(save.career).toMatchObject({ runs: 1, wins: 1, deepest: ROOMS - 1 });
    expect(save.opened).toBe(1);
    expect(g.results.openedMode).toBe(MODES[1].name);

    // The Colossus part comes along once, and only once.
    expect(save.trophy).toBeTruthy();
    const trophy = save.trophy, next = new Session(save);
    next.begin({ seed: 4 });
    expect(next.run.upgrades).toContainEqual({ id: trophy, level: 1 });
    expect(next.world.player.holder.owned.some((o) => o.def.id === trophy)).toBe(true);
    next.quit(); next.begin({ seed: 5 });
    expect(next.run.upgrades).toEqual([]);
  }, 120_000);

  it('a boss that died right on the gate does not shut you in: from on top of its wreck counts', () => {
    const g = open({ from: { room: 3 } });
    beat(g); rip(g);
    for (let i = 0; i < 600 && g.phase !== 'doors'; i++) { if (g.phase === 'cards') g.choose(0); step(g, 1); }
    expect(g.phase).toBe('doors');
    step(g, 1);
    const { at } = g.world.arena.doors[0], { room } = g.run;
    for (let i = 0; i < 5 && g.run.room === room; i++) { Object.assign(g.world.player.pilot.pos, { x: at.x, y: at.y + 5, z: at.z }); step(g, 1); }
    expect(g.run.room).toBe(room + 1);
  });
  it('a card works at once and is still there in the next room', () => {
    const g = open();
    beat(g);
    expect(g.phase).toBe('cards');
    const { id } = g.cards[0], tick = g.world.tick;
    step(g, 30);
    expect(g.world.tick, 'the world stands still while you read').toBe(tick);
    g.choose(0);
    const has = (): boolean => g.world.player.holder.owned.some((o) => o.def.id === id);
    expect(has()).toBe(true);
    const before = g.world;
    through(g);
    expect(g.world).not.toBe(before);
    expect(has()).toBe(true);
  });
  it('a door is walked through without a key, but never by somebody who only happened to stand in it', () => {
    const g = open(), into = (i: number): void => { Object.assign(g.world.player.pilot.pos, copy(g.world.arena.doors[i].at)); };
    beat(g); into(0); g.choose(0);
    const before = g.world, { at, yaw } = before.arena.doors[1];
    step(g, 60);
    expect(g.world, 'still there: it opened round you').toBe(before);
    // Three metres in front of it, reading the sign.
    Object.assign(g.world.player.pilot.pos, { x: at.x + Math.sin(yaw) * -3, y: at.y, z: at.z + Math.cos(yaw) * -3 });
    step(g, 30);
    expect(g.world).toBe(before);
    into(1); step(g, 1);
    expect(g.world).not.toBe(before);
  });
  it('a reroll deals different cards and runs out', () => {
    const g = open();
    beat(g);
    const first = g.cards.map((c) => c.id);
    expect(g.reroll()).toBe(true);
    expect(g.cards.some((c) => !first.includes(c.id))).toBe(true);
    while (g.reroll()) { /* spend them all */ }
    expect(g.run.rerolls).toBe(0);
  });
  it('a gamble counts from the For the whole run its door', () => {
    const gamble = Content.upgrades.all.find((u) => u.kind === 'gamble');
    if (!gamble) return;
    const g = open();
    beat(g); g.choose(0);
    g.doors[0] = { ...g.doors[0], elite: false, reward: { kind: 'gamble', id: gamble.id } };
    expect(g.doorText(0).text).toMatch(/For the whole run/);
    through(g);
    expect(g.world.player.holder.owned.some((o) => o.def === gamble)).toBe(true);
    beat(g);
    expect(g.phase, 'and pays nothing more').toBe('doors');
  });
  it('an elite fight has an elite in it and pays a passive on top', () => {
    const g = open({ from: { room: 5, elite: true, reward: { kind: 'boon', element: 'fire' }, upgrades: [{ id: 'gun.fire', level: 1 }, { id: 'gun.shock', level: 1 }, { id: 'gun.frost', level: 1 }] } });
    beat(g);
    expect(g.cards.every((c) => c.elements.includes('fire') || c.kind === 'glue')).toBe(true);
    g.choose(0);
    expect(g.phase).toBe('cards');
    expect(g.offer).toEqual({ kind: 'glue' });
  });
  it('health is carried on, and a healing room gives some back', () => {
    const g = open({ from: { room: 1, hp: 30, reward: { kind: 'heal' } } });
    expect(g.world.player.pilot.hp).toBe(30);
    beat(g);
    expect(g.phase).toBe('doors');
    expect(g.run.hp).toBeGreaterThanOrEqual(80);
  });
});

describe('dying', () => {
  const kill = (g: Session): void => { g.world.player.pilot.safeUntil = 0; g.world.player.pilot.hp = 0.001; };
  it('without a revive it ends the run and says what did it', () => {
    const g = open();
    for (let i = 0; i < 60 * 600 && g.phase !== 'results'; i++) g.step(NO_INPUT);
    expect(g.results).toMatchObject({ won: false, cleared: 0 });
    expect(g.results.killedBy).toBeTruthy();
    expect(g.save.career.runs).toBe(1);
  });
  it('with one you get back up, once', () => {
    const save = newSave();
    save.career.runs = 1;
    const g = open({ boosts: ['second-wind'] }, save);
    expect(g.run.revives).toBe(1);
    for (let i = 0; i < 60 * 600 && g.run.revives; i++) { if (g.world.player.pilot.alive) kill(g); g.step(NO_INPUT); }
    expect(g.phase).toBe('fight');
    expect(g.world.player.pilot.alive).toBe(true);
    expect(g.takeNews().some((n) => n.t === 'revived')).toBe(true);
    for (let i = 0; i < 60 * 600 && (g.phase as string) !== 'results'; i++) { kill(g); g.step(NO_INPUT); }
    expect(g.results.won).toBe(false);
  });
});

describe('leaving early', () => {
  it('giving up keeps what the run earned, and a new run starts clean', () => {
    const g = open();
    beat(g);
    g.choose(0);
    g.quit();
    expect(g.results).toMatchObject({ won: false, quit: true, killedBy: null, cleared: 1 });
    expect(g.save.career).toMatchObject({ runs: 1, wins: 0 });
    expect(Object.values(g.save.career.boonsTaken).reduce((a, b) => a + b, 0)).toBe(1);
    expect(g.step(NO_INPUT)).toEqual([]);
    g.begin({ seed: 8 });
    expect(g.run).toMatchObject({ room: 0, cleared: 0, upgrades: [], hp: 100 });
    g.toTitle();
    expect(g.phase).toBe('title');
    expect(g.save.career.runs).toBe(2);
  });
  it('giving up on the run up to a boss does not count as having reached it', () => {
    const g = open({ from: { room: 3, sprint: Content.sprints.all[0].id } });
    expect(g.phase).toBe('sprint');
    g.quit();
    expect(g.results).toMatchObject({ room: 3, reached: 2 });
    expect(g.save.career.deepest).toBe(2);
    expect(g.results.unlocked.map((u) => u.id)).not.toContain('spare-gun');
    const there = open({ from: { room: 3 } });
    there.quit();
    expect(there.save.career.deepest).toBe(3);
  });
  it('finishing a first run opens the first boost and says so', () => {
    const g = open();
    g.quit();
    expect(g.results.unlocked.map((u) => u.id)).toContain('second-wind');
  });
  it('dying in the same moment the last enemy does still opens the doors after a revive', () => {
    const save = newSave();
    save.career.runs = 1;
    const g = open({ boosts: ['second-wind'], from: { reward: { kind: 'heal' } } }, save);
    for (let i = 0; i < 60 * 240 && g.phase === 'fight'; i++) {
      const w = g.world, { pilot } = w.player;
      pilot.safeUntil = Infinity;
      if (i % 20 === 19) for (const a of [...w.actors]) if (a.alive && a.team === 'enemy') destroy(w, a, w.player.holder);
      const fight = w.fight;
      if (i % 20 === 19 && fight.wave === fight.waves.length - 1 && fight.purse <= 0 && !fight.owed && !fight.pods.length) pilot.alive = false;
      g.step(NO_INPUT);
    }
    expect(g.phase).toBe('down');
    for (let i = 0; i < 60 * 60 && (g.phase as string) !== 'doors' && (g.phase as string) !== 'results'; i++) {
      g.world.player.pilot.safeUntil = Infinity;
      if (i % 20 === 19) for (const a of [...g.world.actors]) if (a.alive && a.team === 'enemy') destroy(g.world, a, g.world.player.holder);
      g.step(NO_INPUT);
    }
    expect(g.phase).toBe('doors');
  });
});

describe('boosts and modes', () => {
  it('cannot bring a boost or a mode that is not open yet', () => {
    const g = open({ boosts: ['second-wind', 'loaded-dice', 'spare-gun'], mode: 4 });
    expect(g.run).toMatchObject({ mode: 0, revives: 0, boosts: [] });
  });
  it('brings two at most', () => {
    const save = newSave();
    Object.assign(save.career, { runs: 9, deepest: 15 });
    expect(open({ boosts: ['second-wind', 'loaded-dice', 'spare-gun'] }, save).run.boosts).toHaveLength(2);
  });
  it('the hardest mode hurts more, on foot and in titans', () => {
    const save = newSave();
    save.opened = MODES.length - 1;
    const g = open({ mode: MODES.length - 1 }, save), easy = open();
    expect(stat(g.world.player.holder, 'taken')).toBeGreaterThan(stat(easy.world.player.holder, 'taken') * 1.2);
    expect(g.run.upgrades).toEqual([]);
  });
});

describe('the save', () => {
  it('comes back as it went', () => {
    const s = newSave();
    s.career.wins = 2; s.career.stolen.minigun = 7; s.settings = { fov: 95 }; s.heard = ['a'];
    expect(readSave(writeSave(s))).toEqual(s);
  });
  it('anything missing, broken or from another version is a fresh start', () => {
    for (const text of [null, '', 'nope', '{}', '[]', 'null', JSON.stringify({ ...newSave(), version: 99 }), JSON.stringify({ ...newSave(), career: { runs: 3 } })]) {
      expect(readSave(text)).toEqual(newSave());
    }
  });
});

describe('bots', () => {
  it('the same seed plays the same run, tick for tick', () => {
    const a = play('average', 11), b = play('average', 11);
    expect(a.hash).toBe(b.hash);
    expect(a.g.tally).toEqual(b.g.tally);
  }, 120_000);
  it('doing nothing always loses the first fight', () => {
    for (let seed = 1; seed <= 6; seed++) expect(play('idle', seed, 600).g.results).toMatchObject({ won: false, cleared: 0 });
  }, 120_000);
  it('the average player steals titans and fires their ults with the code', () => {
    let stolen = 0, ults = 0;
    for (let seed = 1; seed <= 4; seed++) { const { tally } = play('average', seed, 270).g; ults += tally.ults; stolen += Object.values(tally.stolen).reduce((a, b) => a + b, 0); }
    expect(stolen).toBeGreaterThan(4);
    expect(ults).toBeGreaterThan(1);
  }, 120_000);
});
