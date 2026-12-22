// Where you are in the run and where you can go next. Doors and boss parts are
// real things in the arena, so what they are is printed on signs over them.
import { BIOMES } from '../../game/core/vocab';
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

const PLACES: Record<(typeof BIOMES)[number], string> = {
  shipyard: 'Frozen Shipyard', refinery: 'Overgrown Refinery', skycity: 'Sky City', graveyard: 'Titan Graveyard',
};
export const placeName = (biome: keyof typeof PLACES): string => PLACES[biome];

/** Sixteen steps, every fourth a boss, with the way you have come filled in. */
export function runMap(at: number, dead = false): HTMLElement {
  return h('ol.map', ...BIOMES.map((b, k) => h('li', h('span', PLACES[b]), h('div', ...[0, 1, 2, 3].map((j) => {
    const n = k * 4 + j, dot = h('i', j === 3 && icon('boss'));
    if (n < at) dot.className = 'done';
    if (n === at) dot.className = dead ? 'dead' : 'now';
    return dot;
  })))));
}
