// A walled yard and a clock that runs only what enemies need, so these tests do
// not depend on how the player or titans are controlled.
import { SolidGrid, type SolidDef } from '../../src/game/collision/solids';
import { settle } from '../../src/game/core/damage';
import { stepEffects } from '../../src/game/core/effects';
import { takeTitan } from '../../src/game/core/holder';
import { Content } from '../../src/game/core/registry';
import { stepStatuses } from '../../src/game/core/status';
import type { Actor } from '../../src/game/core/types';
import { set, vec, yawOf, type Vec } from '../../src/game/core/vec';
import type { EnemyId } from '../../src/game/core/vocab';
import { createWorld, spawn, type World } from '../../src/game/core/world';
import { stepTroops, thinkEnemies } from '../../src/game/enemies';

/** A box by its footprint: middle, floor height, full size. */
export const box = (x: number, z: number, w: number, h: number, d: number, o: { y?: number; hp?: number } = {}): SolidDef =>
  ({ c: vec(x, (o.y ?? 0) + h / 2, z), h: vec(w / 2, h / 2, d / 2), tag: o.hp ? 'cover' : 'wall', hp: o.hp });
export const floor = (size = 100): SolidDef => ({ c: vec(0, -1, 0), h: vec(size / 2, 1, size / 2), tag: 'ground' });

export function yard(solids: SolidDef[] = [], o: { at?: Vec; hp?: number; seed?: number } = {}) {
  const w = createWorld({ seed: o.seed ?? 3, pilotAt: o.at ?? vec(), hp: o.hp ?? 100 });
  w.solids = new SolidGrid([floor(), ...solids]);
  const pilot = w.player.pilot;
  pilot.grounded = true;
  return { w, pilot };
}
export function deploy(w: World, id: EnemyId, at: Vec): Actor {
  const def = Content.enemies.get(id);
  const a = spawn(w, { kind: def.kind, def: id, team: 'enemy', at, hp: def.hp, volumes: def.volumes, start: def.start });
  a.yaw = yawOf(vec(-at.x, 0, -at.z));
  return a;
}
/** Seats the pilot in a titan at a point. */
export function board(w: World, at: Vec, hp = 900): Actor {
  const def = Content.titans.get('minigun'), t = spawn(w, { kind: 'titan', def: 'minigun', team: 'enemy', at, hp, volumes: def.volumes });
  takeTitan(w, t);
  return t;
}
/** One tick. `drive` moves the player, after everyone has decided. */
export function tick(w: World, drive?: (w: World) => void): void {
  w.tick++;
  for (const a of w.actors) set(a.prev, a.pos);
  thinkEnemies(w);
  // Nobody steps the player here, so nothing else would ever stop them.
  if (drive) drive(w); else w.player.holder.body.vel = vec();
  stepTroops(w);
  stepEffects(w);
  stepStatuses(w);
  settle(w);
  w.actors = w.actors.filter((a) => a.alive || a.kind === 'pilot');
}
export function run(w: World, seconds: number, drive?: (w: World) => void): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) tick(w, drive);
}
/** Runs until something is true. Returns the seconds it took, Infinity if it never was. */
export function until(w: World, seconds: number, done: () => boolean, drive?: (w: World) => void): number {
  for (let i = 0; i < seconds * 60; i++) {
    if (done()) return i / 60;
    tick(w, drive);
  }
  return Infinity;
}
/** Runs the player round a circle. */
export const circling = (radius: number, speed: number, middle = vec()) => (w: World): void => {
  const { body } = w.player.holder, a = (w.tick / 60) * (speed / radius);
  const next = vec(middle.x + Math.cos(a) * radius, body.pos.y, middle.z + Math.sin(a) * radius);
  body.vel = vec(-Math.sin(a) * speed, 0, Math.cos(a) * speed);
  set(body.pos, next);
};
