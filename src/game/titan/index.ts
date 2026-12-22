import type { World } from '../core/world';
import { settleWreck, stepBody } from './body';

export { thinkTitans } from './brain';
export { callOff, helpless } from './body';
export { codeOf, crew, isElite, spawnTitan } from './spawn';
export { navOf } from './nav';

/**
 * Turns every titan's and boss's `intent` into movement, shots, stomps and
 * powers. Never asks who is driving.
 */
export function stepTitans(w: World): void {
  for (const t of w.actors) {
    if (!t.titan) continue;
    if (t.alive) stepBody(w, t);
    else if (t.boss) settleWreck(w, t);
  }
}
