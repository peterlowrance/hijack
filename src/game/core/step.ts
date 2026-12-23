import { thinkBoss } from '../boss';
import { stepDirector } from '../director';
import { stepTroops, thinkEnemies } from '../enemies';
import type { InputFrame } from '../input';
import { drivePlayer, stepPlayer } from '../player';
import { stepSprint } from '../sprint';
import { stepTitans, thinkTitans } from '../titan';
import { settle, stepDoomed } from './damage';
import { stepEffects } from './effects';
import { stepStatuses } from './status';
import { stepLegs } from './use';
import { set } from './vec';
import type { World } from './world';

/** Advances the game by exactly 1/60 s. The only function that moves time. */
export function stepWorld(w: World, input: InputFrame): void {
  w.tick++;
  for (const a of w.actors) set(a.prev, a.pos);

  // Everyone decides.
  stepDirector(w);
  stepSprint(w);
  thinkEnemies(w);
  thinkTitans(w);
  thinkBoss(w);
  drivePlayer(w, input);

  // Everyone moves. Titans first: they are the only moving thing a pilot can hold on to.
  stepLegs(w);
  stepTitans(w);
  stepPlayer(w, input);
  stepTroops(w);
  stepEffects(w);

  // Everything that landed takes effect at once.
  stepStatuses(w);
  stepDoomed(w);
  settle(w);

  // The pilot stays for the death screen, and a dead boss stays as the wreck you climb.
  w.actors = w.actors.filter((a) => a.alive || a.kind === 'pilot' || a.kind === 'boss');
}
