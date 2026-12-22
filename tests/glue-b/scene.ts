// What these tests add to the shared scene. Time is moved without the player,
// titan or enemy controllers, so only the upgrades are on trial.
import { stepEffects } from '../../src/game/core/effects';
import { takeTitan } from '../../src/game/core/holder';
import { stepStatuses } from '../../src/game/core/status';
import { tell } from '../../src/game/core/triggers';
import type { Facts, Holder } from '../../src/game/core/types';
import { vec, type Vec } from '../../src/game/core/vec';
import type { World } from '../../src/game/core/world';
import { add, settle } from '../game/scene';

export function flow(w: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    w.tick++;
    stepEffects(w);
    stepStatuses(w);
    settle(w);
  }
}
/** Report a fact the way the module that owns it would, and let it take effect. */
export function say<K extends keyof Facts>(w: World, me: Holder, name: K, ev: Facts[K]): void {
  tell(w, me, name, ev);
  settle(w);
}
/** Put the player in a fresh titan. */
export function board(w: World, at: Vec = vec()) {
  const titan = add(w, 'titan', at, 900);
  takeTitan(w, titan);
  settle(w);
  return titan;
}
