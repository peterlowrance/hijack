import { bulkhead, paintIndustrial, pillar } from '../industrial';
import { createSeededRandom } from '../../../game/random';
import type { Kit } from '../types';
import { cloudSea } from './air';
import { DOOR_TRAVEL, backdrop, doorFrame, doorLeaf, doorLight, doorSign } from './backdrop';
import { antenna, flag, platform, rod, tower } from './city';
import { CLEAR, floor, parapet, ramp, walkway } from './deck';
import { paintCity, paintDecks } from './paint';
import { wallrun } from './run';
import { breakables } from './street';

/** Streets in the sky, standing in a moving sea of cloud. */
export const SKYCITY: Kit = {
  biome: 'skycity',
  // Across the way in: one side of every street is gold, the other blue.
  sun: [0.16, 0.7, 0.62],
  // Warm white, well away from shock yellow.
  lamp: 0xfff4dc,
  paintAtlas: (atlas) => { paintIndustrial(atlas, createSeededRandom(31)); paintCity(atlas, createSeededRandom(41)); },
  paintGround: paintDecks,
  solids: { floor, ramp, tower, platform, pillar, parapet, walkway, rod, wallrun, block: bulkhead(CLEAR) },
  breakables,
  props: { antenna, flag },
  door: {
    frame: doorFrame, leaf: doorLeaf, sign: doorSign, light: doorLight, travel: DOOR_TRAVEL,
    // The same green as in every biome: it only ever means "this way out".
    colors: { shut: 0x141d52, open: 0x2dff7c, light: 0xd9ffd0 },
  },
  backdrop,
  air: cloudSea,
};
