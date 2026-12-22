import { createSeededRandom } from '../../../game/random';
import { deck, paintIndustrial, type Weather } from '../industrial';
import { DOOR_TRAVEL, doorLeaf, doorLight, doorSign } from '../shipyard/backdrop';
import { cable } from '../shapes';
import type { Kit } from '../types';
import { backdrop, doorFrame } from './backdrop';
import { fingertip } from './fingertip';
import { banner, bones, cables, sword } from './props';
import { wallrun } from './run';
import { SUN, dune, floor, mesa, paintGround, slope } from './sand';
import { dusting, paintWrecks, sunk } from './steel';
import { blade, block, grip, hand, limb, palm, plate, plating, rib, scrap, skull, spine, torso, wreck } from './wrecks';

export { COLOSSUS_DISTANCE, HorizonColossus } from './colossus';

/** Sand on top, frayed rope below. */
const DESERT: Weather = {
  top: (pen, w, d, y, rnd) => dusting(pen, w, d, y, rnd),
  under: (pen, x0, x1, y, z, rnd) => {
    pen.ink('main', -0.4);
    for (let x = x0 + rnd() * 5; x < x1 - 4; x += 5 + rnd() * 9) cable(pen, [x, y, z], [x + 2 + rnd() * 2, y, z], 0.5 + rnd() * 0.7, 0.045, 6);
  },
  foot: () => {},
};

export const GRAVEYARD: Kit = {
  biome: 'graveyard',
  sun: SUN,
  lamp: 0xfff1cf,
  paintAtlas: (atlas) => { paintIndustrial(atlas, createSeededRandom(31)); paintWrecks(atlas, createSeededRandom(77)); },
  paintGround,
  solids: {
    floor, mesa, dune, ramp: slope, wallrun: sunk(wallrun, 0.5), walkway: deck(DESERT, true),
    block: sunk(block), palm: sunk(palm, 1.2), hand: sunk(hand), limb: sunk(limb), fingertip: sunk(fingertip, 1), torso: sunk(torso, 1.1), skull: sunk(skull, 1), spine: sunk(spine, 0.6),
    // Fills the foot of a dune. The sand over it is all there is to see.
    footing: () => {},
    plate: sunk(plate, 0.5), rib: sunk(rib, 0.8), blade: sunk(blade, 0.8), grip,
  },
  breakables: {
    scrap: { draw: scrap, chunks: 10, bits: 'metal' },
    plating: { draw: plating, chunks: 7, bits: 'metal' },
    wreck: { draw: wreck, chunks: 16, bits: 'metal' },
    crate: { draw: scrap, chunks: 10, bits: 'metal' },
  },
  props: { sword, bones, banner, cables },
  door: {
    frame: doorFrame, leaf: doorLeaf, sign: doorSign, light: doorLight, travel: DOOR_TRAVEL,
    colors: { shut: 0x3c1410, open: 0x2dff7c, light: 0xd9ffd0 },
  },
  backdrop,
};
