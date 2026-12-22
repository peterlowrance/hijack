// Boss fights. The director spawns a boss with its hull and three parts and
// this does the rest: it writes the boss's `intent`, and stepTitans, which
// never asks who is driving, turns that into movement and shots. Only the
// Colossus moves itself.
import type { World } from '../core/world';
import { stepArrival } from './arrive';
import { idle, stepBrawler } from './brain';
import { stepColossus } from './colossus';
import { wakeBoss } from './wake';
import { stepWreck } from './wreck';

export { enterBoss } from './arrive';
export { wakeBoss } from './wake';

export function thinkBoss(w: World): void {
  for (const a of w.actors) {
    if (!a.boss) continue;
    if (!a.boss.awake) { if (!a.alive || w.fight?.bossId !== a.id) continue; wakeBoss(w, a); }
    if (!a.alive) stepWreck(w, a);
    else if (a.boss.arrival) { idle(a); stepArrival(w, a); }
    else if (a.boss.fortress) stepColossus(w, a);
    else stepBrawler(w, a);
    return;
  }
}
