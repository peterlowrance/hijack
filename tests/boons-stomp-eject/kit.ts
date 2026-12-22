// Stands in for the titan and player modules: tells the facts they will tell,
// and moves only what core moves (timers, tows, zones, statuses).
import { destroy } from '../../src/game/core/damage';
import { stepEffects } from '../../src/game/core/effects';
import { foes, leaveTitan, takeTitan } from '../../src/game/core/holder';
import { stepStatuses } from '../../src/game/core/status';
import { plan, tell } from '../../src/game/core/triggers';
import { Verbs } from '../../src/game/core/verbs';
import { copy, vec } from '../../src/game/core/vec';
import { drain, type World } from '../../src/game/core/world';
import { add, scene, settle } from '../game/scene';

export { add, lost } from '../game/scene';

/** The player inside a titan at the origin, looking along -z. */
export function driving(id: string, level = 1) {
  const s = scene([id, level]);
  const titan = add(s.w, 'titan', vec(), 900);
  takeTitan(s.w, titan);
  settle(s.w);
  drain(s.w);
  s.me.chain = 0;   // so the numbers below are the card's own, without the chain bonus
  return { ...s, titan };
}

export function pass(w: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    w.tick++;
    stepEffects(w);
    stepStatuses(w);
    settle(w);
  }
}

export function stomp(s: ReturnType<typeof driving>, radius = 5): void {
  const { w, me, titan } = s;
  tell(w, me, 'stomp', { at: copy(titan.pos), radius, struck: foes(w, me, titan.pos, radius) });
  settle(w);
}

/** Climb out with the eject launch. Returns the numbers the player module would use. */
export function eject(s: ReturnType<typeof driving>) {
  const { w, me, titan } = s;
  const p = plan(w, me, 'eject', { height: 20, slowmo: 0, fuse: 0.4 });
  leaveTitan(w, titan);
  tell(w, me, 'eject', { at: copy(titan.pos), fuse: p.fuse });
  settle(w);
  return p;
}

/** The wreck goes off where it stands. */
export function crash(s: ReturnType<typeof driving>, radius = 8, amount = 100): void {
  const { w, me, titan } = s;
  destroy(w, titan, me);
  const at = copy(titan.pos);
  const struck = new Verbs(w, me, { cause: null, action: 'eject', element: null, source: null }).burst(at, radius, amount);
  tell(w, me, 'crash', { at, radius, struck });
  settle(w);
}
