// The harpooner's cable: what it does to the titan it is stuck in, and who is
// on the other end. The view, the sound and the HUD ask the second question.
import type { Actor, Owned } from '../core/types';
import type { World, WorldView } from '../core/world';

/** Share of its speed a harpooned titan keeps, however many cables are in it. */
const DRAG = 0.55;
/** Worn like an upgrade for as long as the cable holds. */
const CABLE: Owned = {
  def: { id: 'cable', kind: 'glue', name: 'Harpooned', text: 'A cable holds you back.', action: null, elements: [], values: {} },
  level: 1, v: {}, mods: {}, state: null,
};

/** A moment of a cable on this body: slow, and no dashing. Keep calling it; it is off three ticks after the last time. */
export function drag(w: World, t: Actor): void {
  const { buffs } = t.holder, until = w.tick + 3;
  let on = false;
  for (const b of buffs) if (b.from === CABLE) { b.until = until; on = true; }
  if (on) return;
  buffs.push({ from: CABLE, stat: 'move.speed', mul: DRAG, add: 0, stacks: 1, until }, { from: CABLE, stat: 'dash.charges', mul: 0, add: 0, stacks: 1, until });
}

/** The harpooner whose cable is in this body, or null. */
export function harpoonedBy(w: World | WorldView, body: number): Actor | null {
  for (const a of w.actors) if (a.alive && a.troop?.state === 'haul' && a.troop.hooked === body) return a as Actor;
  return null;
}
