// Whole boss rooms of a real run, played by the average bot with the keyboard:
// how long they take, and that every one of them ends with a part in hand.
import { describe, expect, it } from 'vitest';
import { Bot, Keyboard } from '../../src/game/bot';
import type { SimEvent } from '../../src/game/core/events';
import { newSave } from '../../src/game/run/save';
import { Session } from '../../src/game/run/session';

/** About what a run has picked up by each boss. */
const BUILD = [
  ['gun.shock', 'stomp.fire', 'titan.shock'],
  ['gun.fire', 'move.frost', 'steal.shock', 'eject.fire', 'icebreaker.harpoon'],
  ['titan.fire', 'stomp.shock', 'gun.overdrive', 'steal.fire', 'eject.frost', 'move.shock', 'icebreaker.broadside', 'distiller.acid-mortar'],
  ['titan.fire', 'stomp.shock', 'gun.overdrive', 'steal.fire', 'eject.frost', 'move.shock', 'titan.shock', 'gun.fire', 'icebreaker.broadside', 'distiller.acid-mortar', 'stormcaller.skyfall'],
];

function play(biome: number, seed: number): { seconds: number; ripped: number } {
  const game = new Session(newSave()), bot = new Bot('average', seed), keys = new Keyboard(), room = biome * 4 + 3;
  game.begin({ seed, from: { room, guns: [{ id: 'machinegun', mark: 1 }, { id: 'shotgun', mark: 1 }], upgrades: BUILD[biome].map((id) => ({ id, level: 1 })) } });
  const { world: w } = game;
  // Whether it survives is luck; how long the fight lasts is what this asks.
  w.player.revives = 99;
  keys.yaw = w.player.pilot.yaw;
  let events: readonly SimEvent[] = [], seconds = 0, ripped = 0;
  while (w.tick < 60 * 420 && game.phase !== 'cards' && game.phase !== 'doors' && game.phase !== 'results') {
    for (const e of bot.play(game, events, keys.yaw, keys.pitch)) keys.push(e);
    events = game.step(keys.frame());
    if (!seconds && w.fight.stage === 'clear') seconds = w.tick / 60;
    if (events.some((e) => e.t === 'partRipped')) ripped = w.tick / 60 - seconds;
  }
  return { seconds, ripped };
}
const middle = (xs: number[]): number => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];

describe('a boss room played for real', () => {
  it.each([['icebreaker', 0], ['distiller', 1], ['stormcaller', 2]] as const)('%s takes a bot one to two and a half minutes, and its wreck gives up a part soon after', (_, biome) => {
    const all = [1, 2, 3].map((seed) => play(biome, seed));
    for (const { seconds, ripped } of all) { expect(seconds).toBeGreaterThan(40); expect(ripped).toBeGreaterThan(0); expect(ripped).toBeLessThan(35); }
    expect(middle(all.map((f) => f.seconds))).toBeGreaterThan(60);
    expect(middle(all.map((f) => f.seconds))).toBeLessThan(150);
  }, 120000);
  it('the Colossus takes two to four and a half', () => {
    const all = [1, 2, 3].map((seed) => play(3, seed).seconds);
    expect(Math.min(...all)).toBeGreaterThan(60);
    expect(middle(all)).toBeGreaterThan(110);
    expect(middle(all)).toBeLessThan(270);
  }, 120000);
});
