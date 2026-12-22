// A player already sitting in a titan, in an empty world where only upgrades act.
// Ticks run the core's own steps and none of the player, titan or enemy code, so
// these tests stay about what each card does.
import { middle } from '../../src/game/collision/capsule';
import { settle } from '../../src/game/core/damage';
import { stepEffects } from '../../src/game/core/effects';
import { takeTitan } from '../../src/game/core/holder';
import { stepStatuses } from '../../src/game/core/status';
import type { Actor, WeaponDef } from '../../src/game/core/types';
import { fireWeapon } from '../../src/game/core/use';
import { norm, sub, vec, type Vec } from '../../src/game/core/vec';
import { eyeOf, type World } from '../../src/game/core/world';
import { add, scene } from '../game/scene';

export const tick = (w: World, seconds = 1 / 60): void => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    w.tick++;
    stepEffects(w);
    stepStatuses(w);
    settle(w);
  }
};

export const soldier = (w: World, x: number, z = 0, hp = 2000): Actor => add(w, 'trooper', vec(x, 0, z), hp);
export const enemyTitan = (w: World, x: number, z = 0): Actor => add(w, 'titan', vec(x, 0, z), 5000);

/** Steal a titan standing at the origin. */
export function steal(w: World): Actor {
  const titan = enemyTitan(w, 0);
  takeTitan(w, titan);
  tick(w);
  return titan;
}

export function inTitan(...upgrades: Parameters<typeof scene>) {
  const s = scene(...upgrades);
  return { ...s, titan: steal(s.w) };
}

/** One shot of the body's weapon that lands on `target`, clean unless told otherwise. */
export function hit(w: World, body: Actor, target: Actor, proc = 1, damage = 10): void {
  const weapon: WeaponDef = { trigger: 'auto', rate: 1, damage, proc, fire: ({ do: act }) => act.hit(target, damage, { proc }) };
  fireWeapon(w, body, 'test', weapon);
  tick(w);
}

/** A slow bolt fired along `aim`, which by default points at `at`. */
export function bolt(w: World, body: Actor, at: Actor, aim: Vec = norm(sub(middle(at), eyeOf(body)))): void {
  const weapon: WeaponDef = {
    trigger: 'auto', rate: 1, damage: 10, proc: 1,
    fire: ({ do: act, muzzle }) => act.shoot(muzzle, aim, { speed: 40, land: (t) => { if (t) act.hit(t, 10); } }),
  };
  fireWeapon(w, body, 'test', weapon, { aim });
}
