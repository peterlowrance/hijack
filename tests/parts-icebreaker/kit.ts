// Stands in for the player, titan and boss modules: presses the buttons and
// tells the facts they will, and moves only what the test asks to be moved.
import { moveCapsule } from '../../src/game/collision/capsule';
import { settle } from '../../src/game/core/damage';
import { stepEffects } from '../../src/game/core/effects';
import { takeTitan } from '../../src/game/core/holder';
import { Content } from '../../src/game/core/registry';
import { stepStatuses } from '../../src/game/core/status';
import { own, tell } from '../../src/game/core/triggers';
import { DT } from '../../src/game/core/tuning';
import type { Actor, PartDef, UltDef } from '../../src/game/core/types';
import { arms, castUlt, fireWeapon, stepLegs } from '../../src/game/core/use';
import { copy, pitchOf, set, sub, vec, yawOf, type Vec } from '../../src/game/core/vec';
import { eyeOf, type World } from '../../src/game/core/world';
import { add, scene } from '../game/scene';

export { add, lost, scene } from '../game/scene';

export const partOf = (id: string) => Content.parts.get(`icebreaker.${id}`) as PartDef;

/** The player inside a titan at the origin, looking along -z, with one part. */
export function driving(id: string, level = 1) {
  const s = scene([`icebreaker.${id}`, level]), titan = add(s.w, 'titan', vec(), 900);
  titan.grounded = true;
  takeTitan(s.w, titan);
  settle(s.w);
  s.me.chain = 0;                                              // or its bonus is in every number
  return { ...s, titan };
}
/** Icebreaker itself, carrying one part, and a pilot standing in front of it. */
export function facing(id: string, away: number) {
  const s = scene(), boss = add(s.w, 'boss', vec(0, 0, -away), 6000);
  boss.grounded = s.pilot.grounded = true;
  boss.fitted.push(own(partOf(id)));
  look(boss, eyeOf(s.pilot));
  return { ...s, boss };
}
export function look(a: Actor, at: Vec): void {
  const to = sub(at, eyeOf(a));
  a.intent.yaw = yawOf(to); a.intent.pitch = pitchOf(to);
}
export function fireArm(w: World, body: Actor): void {
  const [arm] = arms(body);
  fireWeapon(w, body, arm.def.id, (arm.def as PartDef).weapon, { arm });
}
/** An ult that does nothing by itself, so only the core shows. */
const BLANK: UltDef = { radius: 10, strike() {} };
export const ult = (w: World, body: Actor, finish = () => {}): void => castUlt(w, body, BLANK, finish);
export const dash = (w: World, body: Actor, from: Vec, to: Vec): void => tell(w, body.holder, 'dash', { from, to, passed: [] });

/** Ticks of everything but other modules. `falls` get gravity and collision, as their own controllers would give them. */
export function pass(w: World, seconds: number, falls: Actor[] = [], each: () => void = () => {}): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    w.tick++;
    each();
    for (const a of w.actors) set(a.prev, copy(a.pos));
    stepLegs(w);
    for (const a of falls) { a.vel.y -= 24 * DT; moveCapsule(w.solids, a); }
    stepEffects(w);
    stepStatuses(w);
    settle(w);
  }
}
