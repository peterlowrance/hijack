// The first fight a player ever sees: everything comes in the order it is learned.
import { describe, expect, it } from 'vitest';
import { Bot, Keyboard, type BotKind } from '../../src/game/bot';
import type { SimEvent } from '../../src/game/core/events';
import { stat } from '../../src/game/core/stats';
import { eyeOf } from '../../src/game/core/world';
import { OPENING } from '../../src/game/director/opening';
import { PILOT } from '../../src/game/player/tuning';
import { NO_INPUT } from '../../src/game/input';
import { newSave } from '../../src/game/run/save';
import { Session } from '../../src/game/run/session';

const ARENAS = ['shipyard.drydock', 'shipyard.harbour', 'shipyard.slipway', 'shipyard.stacks'];
const first = (arena: string, seed = 3): Session => {
  const g = new Session(newSave());
  g.begin({ seed, from: { arena } });
  return g;
};

/** A bot plays until the ordinary waves begin. Returns the second each step began, and what was sent when. */
function play(kind: BotKind, arena: string, seed: number, most = 240) {
  const g = first(arena, seed), bot = new Bot(kind, seed), keys = new Keyboard(), w = g.world, steps: Record<string, number> = {}, pods: { step: string; titan: boolean; away: number; seen: boolean }[] = [];
  let events: readonly SimEvent[] = [], sent: number[] = [];
  keys.yaw = w.player.pilot.yaw;
  for (let i = 0; i < 60 * most && g.phase === 'fight' && w.fight.opening; i++) {
    const { step } = w.fight.opening;
    steps[step] ??= w.tick / 60;
    for (const e of bot.play(g, events, keys.yaw, keys.pitch)) keys.push(e);
    events = g.step(keys.frame());
    const { pilot } = w.player;
    sent = [...new Set([...sent, ...w.fight.pods.map((p) => p.squad.length)])];
    for (const ev of events) if (ev.t === 'pod') pods.push({ step, titan: ev.titan, away: Math.hypot(ev.at.x - pilot.pos.x, ev.at.z - pilot.pos.z), seen: w.solids.clear(eyeOf(pilot), { ...ev.at, y: ev.at.y + 3 }) });
  }
  return { g, w, steps, pods, sent, seconds: w.tick / 60 };
}

describe.each(ARENAS)('the first fight in %s', (arena) => {
  it('starts empty, then sends soldiers, then a titan, then one to eject into, and goes on as usual', () => {
    for (const seed of [1, 2, 3]) {
      const { g, w, steps, pods, sent, seconds } = play('novice', arena, seed);
      expect(Object.keys(steps).slice(0, 2)).toEqual(['move', 'shoot']);
      expect(pods.filter((p) => p.step === 'move')).toEqual([]);
      expect(pods.find((p) => p.titan)?.step).toBe('steal');
      expect(pods.filter((p) => p.titan)[0].away).toBeLessThan(60);
      expect(g.phase).toBe('fight');
      expect(w.player.pilot.seat?.def).toBe('minigun');
      expect(seconds).toBeLessThan(100);
      expect(stat(w.player.holder, 'taken')).toBe(0.6);
      // Somebody to stomp, right in front of the seat.
      expect(sent).toContain(OPENING.reward);
      // The second titan comes down while the first is healthy, near enough for an eject to stun it.
      const next = w.fight.pods.find((p) => p.titan), { body } = w.player.holder;
      expect(body.hp).toBeGreaterThan(body.maxHp * 0.5);
      expect(Math.hypot(next.at.x - body.pos.x, next.at.z - body.pos.z)).toBeLessThan(PILOT.ejectStun);
    }
  });
});

it('waits for someone who does nothing, and then the soldiers come anyway', () => {
  const g = first(ARENAS[0]), enemies = () => g.world.actors.filter((a) => a.team === 'enemy').length;
  for (let i = 0; i < 60 * (OPENING.idle - 1); i++) g.step(NO_INPUT);
  expect(enemies()).toBe(0);
  for (let i = 0; i < 60 * 25; i++) g.step(NO_INPUT);
  expect(enemies()).toBe(2);
  expect(g.world.player.pilot.hp).toBeLessThan(100);
  expect(g.world.player.pilot.alive).toBe(true);
});

it('belongs to the first run only', () => {
  const save = newSave(), g = new Session(save);
  g.begin({ seed: 3 });
  expect(g.world.fight.opening?.step).toBe('move');
  g.quit();
  g.begin({ seed: 3 });
  expect(g.world.fight.opening).toBeNull();
  expect(g.world.actors.filter((a) => a.team === 'enemy').length).toBeGreaterThan(3);
});
