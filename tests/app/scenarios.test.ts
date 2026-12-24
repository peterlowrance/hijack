import { describe, expect, it } from 'vitest';
import { readAsk, SCENARIOS, stage, startOf } from '../../src/app/scenarios';
import { looseParts } from '../../src/game/boss/loose';
import { tearOff } from '../../src/game/boss/weak';
import { CAPS } from '../../src/game/core/tuning';
import type { Kind } from '../../src/game/core/types';
import { NO_INPUT } from '../../src/game/input';
import { newSave } from '../../src/game/run/save';
import { Session } from '../../src/game/run/session';

function open(query: string, ticks = 0) {
  const ask = readAsk(query), game = new Session(newSave());
  game.begin(startOf(ask, ask.seed ?? 1));
  const every = stage(ask, game);
  const input = { ...NO_INPUT, yaw: game.world.player.pilot.yaw };
  const go = (n: number): void => { for (let i = 0; i < n; i++) { game.step(input); every?.(game.world); } };
  go(ticks);
  return { go, game, w: game.world, count: (kind: Kind) => game.world.actors.filter((a) => a.alive && a.kind === kind).length };
}

describe('scenarios', () => {
  it.each(SCENARIOS.filter((s) => s !== 'title' && s !== 'clear'))('%s starts and keeps running', (s) => {
    const { w, game } = open(`?scenario=${s}`, 120);
    expect(w.tick).toBe(120);
    expect(game.phase).toBe(s === 'sprint' ? 'sprint' : 'fight');
  });

  it('opens the sprint and the order of places the address asks for', () => {
    const { game, w } = open('?scenario=sprint&sprint=shipyard.launch&order=skycity,shipyard');
    expect(w.sprint.id).toBe('shipyard.launch');
    expect(game.run.order).toEqual(['skycity', 'shipyard', 'refinery', 'graveyard']);
    expect(game.run.room).toBe(7);
  });

  it('opens the arena, room, guns and upgrades the address asks for', () => {
    const { game } = open('?arena=shipyard.drydock&gun=machinegun&give=gun.shock:3,gun.fire&seed=9');
    expect(game.run).toMatchObject({ arena: 'shipyard.drydock', guns: [{ id: 'machinegun', mark: 1 }], seed: 9 });
    expect(game.run.upgrades).toEqual([{ id: 'gun.shock', level: 3 }, { id: 'gun.fire', level: 1 }]);
    expect(game.world.player.holder.owned.find((o) => o.def.id === 'gun.shock').level).toBe(3);
  });

  it('makes the titan you asked for an elite, with its own special', () => {
    const { w } = open('?scenario=titan&titan=furnace&elite=1', 5);
    expect(w.actors.find((a) => a.fitted.length)).toMatchObject({ def: 'furnace', fitted: [{ def: { id: 'furnace.scorched-earth' } }] });
  });
  it('puts you in the seat of the titan you asked for', () => {
    const { w } = open('?scenario=cockpit&titan=minigun', 5);
    expect(w.player.mode.k).toBe('titan');
    expect(w.player.pilot.seat.def).toBe('minigun');
  });

  it('loose: in front of a boss with its first part hanging loose, and the next one once that is off', () => {
    for (const boss of ['icebreaker', 'distiller', 'stormcaller:stormcaller.skyfall,icebreaker.harpoon,icebreaker.encore']) {
      const { w, game, go } = open(`?scenario=loose&boss=${boss}`, 3), body = w.actors.find((a) => a.boss), { parts, weak } = body.boss;
      expect(game.phase).toBe('fight');
      expect(new Set(looseParts(w).map((l) => l.part)), boss).toEqual(new Set([parts[0].id]));
      const apart = Math.hypot(body.pos.x - w.player.pilot.pos.x, body.pos.z - w.player.pilot.pos.z);
      expect(apart, boss).toBeGreaterThan(14);
      expect(apart, boss).toBeLessThan(22);
      tearOff(body, weak.find((p) => p.part === parts[0].id));
      go(3);
      expect(looseParts(w)[0].part, boss).toBe(parts[1].id);
    }
  });

  it('fills every cap in the stress scene, and keeps it full', () => {
    const { count } = open('?scenario=stress', 240);
    for (const kind of ['trooper', 'swarm', 'drone', 'titan', 'boss'] as const) expect(count(kind), kind).toBeGreaterThan(CAPS[kind] * 0.8);
  });

  it('clear leads straight to the cards, to the wreck of a boss, and to the end of the run', () => {
    expect(open('?scenario=clear', 400).game.phase).toBe('cards');
    expect(open('?scenario=clear&room=3', 200).game.phase).toBe('wreck');
    const { game, w } = open('?scenario=clear&room=15', 400), boss = w.actors.find((a) => a.boss);
    expect(game.phase).toBe('wreck');
    expect(boss.boss.wreck).toHaveLength(3);
    game.quit();
    expect(game.results, 'whoever leaves from its wreck has still won').toMatchObject({ won: true, quit: false });
  });

  it('says what is wrong with an id that does not exist', () => {
    expect(() => open('?arena=shipyard.nowhere')).toThrow('shipyard.nowhere');
  });
});
