// Time for upgrades alone: shots, zones, timers, statuses and blows, without the
// brains and movement that other modules own.
import { settle, stepDoomed, strike } from '../../src/game/core/damage';
import { stepEffects } from '../../src/game/core/effects';
import { takeTitan } from '../../src/game/core/holder';
import { Content } from '../../src/game/core/registry';
import { stepStatuses } from '../../src/game/core/status';
import { own, tell } from '../../src/game/core/triggers';
import type { Actor, WeaponDef } from '../../src/game/core/types';
import { fireWeapon } from '../../src/game/core/use';
import { pitchOf, sub, vec, yawOf, type Vec } from '../../src/game/core/vec';
import { Verbs } from '../../src/game/core/verbs';
import { eyeOf, type World } from '../../src/game/core/world';
import { add, scene } from '../game/scene';

export { add, lost, row, scene } from '../game/scene';
export { settle, strike };

export function advance(w: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    w.tick++;
    stepEffects(w);
    stepStatuses(w);
    stepDoomed(w);
    settle(w);
  }
}

/** A weapon that does nothing but be fired, standing in for any titan's gun. */
export const blank: WeaponDef = { trigger: 'auto', rate: 1, damage: 10, proc: 1, fire() {} };

export function aim(body: Actor, at: Vec): void {
  const to = sub(at, eyeOf(body));
  Object.assign(body.intent, { yaw: yawOf(to), pitch: pitchOf(to) });
}

export function fire(w: World, body: Actor, weapon: WeaponDef = blank): void {
  fireWeapon(w, body, 'test', weapon);
  settle(w);
}

export const verbs = (w: World, h = w.player.holder): Verbs => new Verbs(w, h, { cause: null, action: 'gun', element: null, source: null });

/** An enemy titan carrying an elite special, with a tough pilot standing at the origin. */
export function elite(id: string, level: number, at: Vec = vec(0, 0, -20)) {
  const { w, me, pilot } = scene();
  pilot.hp = pilot.maxHp = 5000;
  const titan = add(w, 'titan', at, 5000);
  titan.fitted = [own(Content.upgrades.get(id), level)];
  return { w, me, pilot, titan };
}

/** The same titan with the player at the controls, and the pilot's old spot empty. */
export function stolen(id: string, level: number) {
  const s = elite(id, level, vec(0, 0, 0));
  takeTitan(s.w, s.titan);
  settle(s.w);
  return s;
}

export function step(w: World, titan: Actor, at: Vec = titan.pos): void {
  tell(w, titan.holder, 'step', { at: { ...at }, mode: 'run' });
  settle(w);
}
