// A flat world, plus the walls and cover a test asks for.
import { layoutArena } from '../../src/game/arena/layout';
import { SolidGrid, type SolidDef } from '../../src/game/collision/solids';
import { Content } from '../../src/game/core/registry';
import { takeTitan } from '../../src/game/core/holder';
import { stepWorld } from '../../src/game/core/step';
import type { SimEvent } from '../../src/game/core/events';
import type { Actor, Intent } from '../../src/game/core/types';
import { vec, type Vec } from '../../src/game/core/vec';
import { createWorld, drain, spawn, type World } from '../../src/game/core/world';
import { NO_INPUT, type InputFrame } from '../../src/game/input';
import { spawnTitan } from '../../src/game/titan';

export const ground = (hx = 100, hz = 100): SolidDef => ({ c: vec(0, -1, 0), h: vec(hx, 1, hz), tag: 'ground' });
export const box = (x: number, z: number, w: number, high: number, d: number, hp?: number): SolidDef =>
  ({ c: vec(x, high / 2, z), h: vec(w / 2, high / 2, d / 2), tag: hp === undefined ? 'wall' : 'cover', hp });

export function flat(pilotAt = vec(60, 0, 60), solids: SolidDef[] = [ground()]): World {
  const w = createWorld({ seed: 5, pilotAt });
  w.solids = new SolidGrid(solids);
  return w;
}
export function dock(seed: number, pilotAt = vec(0, 0, 18)): World {
  return createWorld({ seed, arena: layoutArena(Content.arenas.get('shipyard.drydock')), pilotAt });
}
/** An enemy titan with nobody in it that obeys whatever `intent` the test writes. */
export function machine(w: World, at: Vec = vec(), def = 'minigun', hp = 900): Actor {
  const t = spawn(w, { kind: 'titan', def, team: 'enemy', at, hp, volumes: Content.titans.get(def).volumes });
  run(w, 0.2);
  return t;
}
/** A titan of the player's, driven by writing its intent: `keep` stops the keyboard from overwriting it. */
export function mine(w: World, at: Vec = vec(), def = 'minigun'): Actor {
  const t = machine(w, at, def);
  t.team = 'player'; t.holder.team = 'player';
  return t;
}
export function stolen(w: World, at: Vec = vec(), def = 'minigun'): Actor {
  const t = spawnTitan(w, def, at);
  stepWorld(w, NO_INPUT);
  takeTitan(w, t);
  return t;
}
export function order(t: Actor, i: Partial<Intent>): void { Object.assign(t.intent, i); }
export const trooper = (w: World, at: Vec, hp = 30): Actor => spawn(w, { kind: 'trooper', def: 'grunt', team: 'enemy', at, hp });

export function run(w: World, seconds: number, each?: (i: number) => Partial<InputFrame> | void): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    stepWorld(w, { ...NO_INPUT, ...(each?.(i) ?? {}) });
    all.push(...drain(w));
  }
  return all;
}
export const speed = (a: Actor): number => Math.hypot(a.vel.x, a.vel.z);
export const flatGap = (a: Actor, b: Actor): number => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
