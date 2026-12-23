// Where you are in the run and where you can go next. Doors and boss parts are
// real things in the arena, so what they are is printed on signs over them.
import type { BiomeId } from '../../game/core/vocab';
import { PER_BIOME } from '../../game/run/rooms';
import type { Door } from '../../game/run/state';
import type { Vec } from '../../game/core/vec';
import { cardText, Content } from '../../game/core/registry';
import { own } from '../../game/core/triggers';
import type { PartDef } from '../../game/core/types';
import { h } from '../dom';
import type { Sign } from '../hud/talk';
import { icon } from '../icons';
import { rewardFace, upgradeFace } from '../look';

export type DoorWords = { title: string; text: string };

/** For the HUD: what hangs over door `i` at `at`. */
export const doorSign = (door: Door, words: DoorWords, i: number, at: Vec): Sign =>
  ({ id: `door${i}${words.title}`, at, face: rewardFace(door.reward), title: words.title, text: words.text, tag: door.elite ? 'Elite titan' : null });

/** For the HUD: what floats over a glowing part of a dead boss. */
export function partSign(id: string, at: Vec): Sign {
  const def = Content.upgrades.get(id) as PartDef, face = upgradeFace(def);
  return { id: `part${id}`, at, face, title: def.name, text: cardText(def, own(def).v), tag: face.what.split(':')[0] };
}

const PLACES: Record<BiomeId, string> = {
  shipyard: 'Frozen Shipyard', refinery: 'Overgrown Refinery', skycity: 'Sky City', graveyard: 'Titan Graveyard',
};
export const placeName = (biome: BiomeId): string => PLACES[biome];

/** Where on the map you are: in a room, or still on the run up to that room. */
export interface Here { room: number; sprint: boolean }
export interface MapStep { kind: 'arena' | 'run' | 'boss'; state: 'done' | 'now' | 'dead' | '' }

/** The steps of each place in this order: three arenas, a small one for the run if the place has one, and the boss. */
export function mapSteps(order: readonly BiomeId[], { room, sprint }: Here, dead = false): MapStep[][] {
  const here = room * 2 + (sprint ? 0 : 1);
  return order.map((b, k) => {
    const step = (kind: MapStep['kind'], j: number): MapStep => {
      const n = (k * PER_BIOME + j) * 2 + (kind === 'run' ? 0 : 1);
      return { kind, state: n < here ? 'done' : n > here ? '' : dead ? 'dead' : 'now' };
    };
    const last = PER_BIOME - 1, runs = Content.sprints.all.some((s) => s.biome === b);
    return [...Array.from({ length: last }, (_, j) => step('arena', j)), ...(runs ? [step('run', last)] : []), step('boss', last)];
  });
}
/** The whole run in one line, with the way you have come filled in. The stretch you run is two arrows on the way to the boss. */
export function runMap(order: readonly BiomeId[], here: Here, dead = false): HTMLElement {
  return h('ol.map', ...mapSteps(order, here, dead).map((steps, k) => h(steps.some((s) => s.state === 'now' || s.state === 'dead') ? 'li.here' : 'li', h('span', PLACES[order[k]]), h('div', ...steps.map(({ kind, state }) => {
    const dot = h('i', kind !== 'arena' && icon(kind === 'boss' ? 'boss' : 'move'));
    dot.className = `at-${kind} ${state}`;
    return dot;
  })))));
}
