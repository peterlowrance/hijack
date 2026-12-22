import { industrialBreakables, paintIndustrial } from '../industrial';
import { createSeededRandom } from '../../../game/random';
import type { Kit } from '../types';
import { DOOR_TRAVEL, backdrop, doorFrame, doorLeaf, doorLight, doorSign } from './backdrop';
import { paintGround, paintPlant } from './paint';
import { JUNGLE, acid, block, brick, column, floor, pillar, pipe, platform, root, rooted, slope, terrace, vat, walkway } from './plant';
import { breakables, props } from './props';
import { wallrun } from './run';

/** Overgrown Refinery: round tanks and mains, eaten by roots, standing in acid that lights itself. */
export const REFINERY: Kit = {
  biome: 'refinery',
  // Runs start in the west or the north: this lights the sides you meet first.
  sun: [-0.52, 0.72, -0.36],
  // The colour of the acid. Lit slots and the thread on wall-run panels share it.
  lamp: 0xc8ff2e,
  paintAtlas: (atlas) => { paintIndustrial(atlas, createSeededRandom(31)); paintPlant(atlas); },
  paintGround,
  solids: {
    floor, acid, wallrun, ramp: slope, walkway, pillar, platform,
    block: rooted(block), vat: rooted(vat), column: rooted(column), brick: rooted(brick), terrace: rooted(terrace), pipe: rooted(pipe), root: rooted(root),
  },
  breakables: { ...industrialBreakables(JUNGLE), ...breakables },
  props,
  door: {
    frame: doorFrame, leaf: doorLeaf, sign: doorSign, light: doorLight, travel: DOOR_TRAVEL,
    // Green says nothing in here, so the way out is the one place with warm daylight.
    colors: { shut: 0x0b2a1e, open: 0xfff1cf, light: 0xfff1cf },
  },
  backdrop,
};
