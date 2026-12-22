// The real tick, with a real titan and player. Only the boss's brain is replaced:
// the test holds its buttons, so each attack is seen on its own.
import { takeTitan } from '../../src/game/core/holder';
import { Btn, NO_INPUT, type InputFrame } from '../../src/game/input';
import { stepWorld } from '../../src/game/core/step';
import { own } from '../../src/game/core/triggers';
import type { Actor, PartDef, UltDef } from '../../src/game/core/types';
import { arms, castUlt, fireWeapon } from '../../src/game/core/use';
import { Content } from '../../src/game/core/registry';
import { pitchOf, sub, vec, yawOf, type Vec } from '../../src/game/core/vec';
import { eyeOf, type World } from '../../src/game/core/world';
import { add, scene, settle } from '../game/scene';

export { add, lost, scene } from '../game/scene';
export const partOf = (id: string): PartDef => Content.parts.get(`distiller.${id}`);

/** On foot with one part, having stood long enough to be settled. */
export function onFoot(id: string, level = 1) {
  const s = scene([`distiller.${id}`, level]);
  play(s.w, 0.1);
  return s;
}
/** The player inside a titan at the origin, looking along -z, with one part. */
export function driving(id: string, level = 1, ...more: string[]) {
  const s = scene([`distiller.${id}`, level], ...more), titan = add(s.w, 'titan', vec(), 900);
  s.w.player.mode = { k: 'titan', titan, code: null };
  takeTitan(s.w, titan);
  settle(s.w);
  play(s.w, 0.1);
  s.me.chain = 0;                                              // or its bonus is in every number
  return { ...s, titan };
}
/** A boss carrying one part, `away` metres in front of the pilot, looking at them. */
export function facing(id: string, away: number) {
  const s = scene(), boss = add(s.w, 'boss', vec(0, 0, -away), 6000);
  boss.fitted.push(own(partOf(id)));
  play(s.w, 0.1);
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
export const ult = (w: World, body: Actor, def = BLANK): void => castUlt(w, body, def, () => {});

export const input = (o: Partial<InputFrame> = {}): InputFrame => ({ ...NO_INPUT, ...o });
/** Presses on the first tick, holds throughout. */
export function play(w: World, seconds: number, o: { hold?: number; press?: number; moveX?: number; moveZ?: number; pitch?: number; yaw?: number; each?: () => void } = {}): void {
  const { hold = 0, press = 0, each, ...rest } = o;
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    stepWorld(w, input({ ...rest, held: hold | press, pressed: i ? 0 : press }));
    each?.();
  }
}
export { Btn };
