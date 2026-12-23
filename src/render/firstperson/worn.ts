import type { Action, Element } from '../../game/core/vocab';
import { ELEMENTS } from '../../game/core/vocab';

/** An element your upgrades give to one kind of action, and how strongly: all their levels together. */
export interface Worn { element: Element; level: number }
interface Has { readonly def: { readonly action: string | null; readonly elements: readonly Element[] }; readonly level: number }

/** More than two at once on one weapon and none of them can be told apart. */
const MOST = 2;
/** Ticks each of two elements has the shots to itself. */
const TURN = 9;

const levels = Object.fromEntries(ELEMENTS.map((e) => [e, 0])) as Record<Element, number>;
const spare = ELEMENTS.map((element): Worn => ({ element, level: 0 }));
const lists: Partial<Record<Action, Worn[]>> = {};

/** The elements on one kind of action, strongest first; of two as strong, the newer one. The same list every time you ask about the same action. */
export function wornOn(owned: readonly Has[], action: Action): readonly Worn[] {
  const out = (lists[action] ??= []);
  for (const e of ELEMENTS) levels[e] = 0;
  let n = 0;
  // Newest first, so that a strictly stronger one is needed to get past it.
  for (let i = owned.length - 1; i >= 0; i--) {
    const { def, level } = owned[i];
    if (def.action !== action) continue;
    for (const e of def.elements) {
      if (!levels[e]) spare[n++].element = e;
      levels[e] += level;
    }
  }
  for (let i = 0; i < Math.min(n, MOST); i++) {
    let best = i;
    for (let k = i + 1; k < n; k++) if (levels[spare[k].element] > levels[spare[best].element]) best = k;
    // Pulled to the front past the others, which keep their order.
    const { element } = spare[best];
    for (let k = best; k > i; k--) spare[k].element = spare[k - 1].element;
    spare[i].element = element;
    const w = (out[i] ??= { element, level: 0 });
    w.element = element; w.level = levels[element];
  }
  out.length = Math.min(n, MOST);
  return out;
}

/** Two elements take turns on the shots. Everybody who asks in the same tick gets the same answer. */
export const inTurn = (worn: readonly Worn[], tick: number): Element | null => (worn.length ? worn[Math.floor(tick / TURN) % worn.length].element : null);
