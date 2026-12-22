// Steps only what the core moves (timers, tow lines, zones, statuses), so
// enemy and player behaviour cannot move the dummies about.
import { newWeapon, stepWeapon } from '../../src/game/core/firing';
import { stepEffects } from '../../src/game/core/effects';
import { stepStatuses } from '../../src/game/core/status';
import { tell } from '../../src/game/core/triggers';
import type { Actor, WeaponDef } from '../../src/game/core/types';
import { vec, type Vec } from '../../src/game/core/vec';
import type { World } from '../../src/game/core/world';
import { settle, strike } from '../../src/game/core/damage';
import { add } from '../game/scene';

export const pass = (w: World, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    w.tick++;
    stepEffects(w);
    stepStatuses(w);
    settle(w);
  }
};
export const soldier = (w: World, x: number, z = 0, hp = 200): Actor => add(w, 'trooper', vec(x, 0, z), hp);
export const titanAt = (w: World, x: number, z = 0): Actor => add(w, 'titan', vec(x, 0, z), 900);

/** One gun hit, as a weapon would deal it. */
export const shoot = (w: World, target: Actor, amount = 10, proc = 1): void => {
  strike(w, w.player.holder, target, amount, { action: 'gun', proc });
  settle(w);
};

const rifle: WeaponDef = {
  trigger: 'auto', rate: 10, mag: 100, damage: 10, proc: 1,
  fire({ do: act, muzzle, aim, damage, proc }) {
    for (const hit of act.ray(muzzle, aim, { range: 80, radius: 0.3, pierce: 5 })) {
      if (hit.target) act.hit(hit.target, damage, { proc, at: hit.at });
    }
  },
};
/** Pull the trigger once down +x with this many rounds left. It goes through up to six bodies. */
export const fireRound = (w: World, ammo: number): void => {
  const gun = newWeapon('rifle', ammo);
  w.player.pilot.intent.yaw = -Math.PI / 2;
  stepWeapon(w, w.player.pilot, gun, rifle, true);
  settle(w);
};

export const dash = (w: World, from: Vec = vec(0), to: Vec = vec(4)): void => {
  tell(w, w.player.holder, 'dash', { from, to, passed: [] });
  settle(w);
};
export const step = (w: World, at: Vec, mode: 'run' | 'slide' = 'slide'): void => {
  tell(w, w.player.holder, 'step', { at, mode });
  settle(w);
};
