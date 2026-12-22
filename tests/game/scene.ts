// Shared by the simulation tests: a flat, empty world with dummies to hit.
import { SolidGrid } from '../../src/game/collision/solids';
import { settle } from '../../src/game/core/damage';
import { NO_INPUT } from '../../src/game/input';
import { Content } from '../../src/game/core/registry';
import { stepWorld } from '../../src/game/core/step';
import { give } from '../../src/game/core/triggers';
import type { Actor, Kind, Team } from '../../src/game/core/types';
import { vec, type Vec } from '../../src/game/core/vec';
import { createWorld, spawn, type World } from '../../src/game/core/world';

export function scene(...upgrades: (string | [id: string, level: number])[]) {
  const w = createWorld({ seed: 7 });
  w.solids = new SolidGrid([{ c: vec(0, -1, 0), h: vec(100, 1, 100), tag: 'ground' }]);
  const me = w.player.holder;
  for (const u of upgrades) typeof u === 'string' ? give(me, Content.upgrades.get(u)) : give(me, Content.upgrades.get(u[0]), u[1]);
  return { w, me, pilot: w.player.pilot };
}
export const add = (w: World, kind: Kind, at: Vec, hp = 200, team: Team = 'enemy'): Actor =>
  spawn(w, { kind, def: kind === 'boss' ? 'icebreaker' : kind === 'titan' ? 'minigun' : 'grunt', team, at, hp });
/** A row of soldiers 4 m apart along x, starting at x = 5. */
export const row = (w: World, n: number, hp = 200): Actor[] => Array.from({ length: n }, (_, i) => add(w, 'trooper', vec(5 + i * 4), hp));
export const run = (w: World, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds * 60); i++) stepWorld(w, NO_INPUT);
};
export const lost = (a: Actor): number => +(a.maxHp - a.hp).toFixed(6);
export { settle };
