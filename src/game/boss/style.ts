// How each boss carries itself: the things that make one feel like a brawler
// and another like a storm, whatever parts it rolled.
import type { SolidDef } from '../collision/solids';
import type { Actor } from '../core/types';
import { vec, type Vec } from '../core/vec';
import type { BossId } from '../core/vocab';
import type { SpawnOptions } from '../core/world';

/** It roars and cannot be hurt while it arrives. */
export const ARRIVE_SECONDS = 2.4;

/** The Colossus lying down: how high its deck is, and how far the hull dropped to get there. */
export const DECK = 7, DROP = 6.5;

export interface Style {
  shape?: SpawnOptions['shape'];
  /** Metres it likes to keep between itself and you. */
  prefer: readonly [near: number, far: number];
  /** How much it circles once it is there, 0..1. */
  circle: number;
  /** Height it floats at. It drops to the ground for a while when you break one of its parts. */
  hover: number;
  /** Seconds it keeps firing its own weapon. */
  burst: number;
  /** Radians a second its aim follows you. Lower is easier to outrun. */
  track: number;
  /** Stomps when you are this close. */
  stomp: number;
  wreck: Fallen;
}
interface Fallen { boxes: SolidDef[]; parts: Record<'arm' | 'core' | 'legs', Vec[]> }

type Span = readonly [from: number, to: number];
const box = (x: Span, y: Span, z: Span): SolidDef =>
  ({ c: vec((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2), h: vec((x[1] - x[0]) / 2, (y[1] - y[0]) / 2, (z[1] - z[0]) / 2), tag: 'cover' });
/** The same on either side. */
const both = (x: Span, y: Span, z: Span): SolidDef[] => [box(x, y, z), box([-x[1], -x[0]], y, z)];

// What is left of each walker, lying on its back with its feet at -z: boxes under what is really drawn, measured from
// the models (`node spikes/boss.shoot.mjs`), and the places its parts wait. Metres in body space. No step is higher
// than one jump. A third part of one slot only comes when the first two are of that slot as well.

const FIST = vec(4.9, 5.6, -2.4), BOW = vec(0, 8, 1.3);
const ICEBREAKER: Fallen = {
  boxes: [
    // The way up: the bridge, the edge of a shoulder, the shoulder, the side of the bow, the stem.
    box([-2.4, 2.4], [0, 1.8], [2, 3.45]),
    ...both([2.5, 3.5], [1.6, 3.2], [0.75, 1.05]), ...both([2.5, 4.5], [1.4, 3.8], [0, 0.75]),
    box([-2.5, 2.5], [0, 4.4], [0.25, 2]), box([-1.75, 1.75], [4.4, 5.5], [0.6, 2.25]), box([-0.7, 0.7], [5.5, 6.7], [0.6, 2.25]),
    // The gap under the bow, then the jaw
    box([-2.4, 2.4], [0, 3.9], [-1.5, 0.25]), box([-1.4, 1.4], [0, 4.6], [-2.6, -1.5]), box([-0.5, 0.5], [4.6, 5.6], [-2.7, -1.5]),
    // Upper arm, forearm, fist, thumb
    ...both([2.5, 4.6], [1.2, 3], [-1.5, 0]), ...both([4, 6.1], [2.1, 4.2], [-4.2, -1.6]),
    ...both([4.5, 6.9], [4.3, 5.1], [-6.2, -3.4]), ...both([3.5, 4.5], [4.2, 4.8], [-5.5, -4.2]),
    // Hips, legs, toes, the blade standing on each boot
    box([-0.8, 0.8], [0.9, 3.2], [-4, -2.6]), ...both([0.7, 2.75], [1.4, 3.5], [-6.5, -2.2]),
    ...both([1, 2.7], [1, 4.2], [-7.3, -6.5]), ...both([2, 2.5], [3.5, 5.2], [-7, -5]),
  ],
  // Clear of the hull whichever way they turn.
  parts: {
    arm: [FIST, vec(-FIST.x, FIST.y, FIST.z), BOW],
    core: [BOW, vec(0, 5.6, -3.8), FIST],
    legs: [vec(1.5, 6.2, -4.6), vec(-1.5, 6.2, -4.6), BOW],
  },
};

const DISTILLER: Fallen = {
  boxes: [
    // The chimneys behind its head are the first step, then its flanks and shoulders, and the jar on top
    box([-2.9, 2.9], [0, 1.75], [1, 4.4]), box([-3, 3], [0, 3.6], [-3.2, 1]), box([-1.95, 1.95], [0, 5.4], [-3.1, 2.9]),
    ...both([3, 4.9], [0.9, 3.4], [-2.3, 0.3]),
    // Legs up to the soles, and the waist between them. They lie clear of the ground, too low to get under
    ...both([0.85, 3.05], [0.95, 3.3], [-7.3, -3.2]), box([-0.85, 0.85], [0.95, 3.4], [-4.2, -3.1]),
    // Forearms, held up: the mortar, then the claw in two pieces
    box([3.8, 6.8], [2, 4.4], [-6, -3.1]), box([-6.9, -4.9], [2.2, 4.7], [-6.2, -4.2]), box([-6.1, -4], [2, 3.8], [-4.6, -2.3]),
  ],
  // More than 3 m apart (`PILOT.partReach`), so that E always takes the one you stand at
  parts: {
    arm: [vec(4, 3.8, -1), vec(-4, 3.8, -1), vec(0, 2.3, 3.7)],
    core: [vec(0, 6.2, -1.1), vec(0, 6.2, 2.2), vec(0, 4.3, -3.8)],
    legs: [vec(2.1, 4.3, -6.2), vec(-2.1, 4.3, -6.2), vec(0, 4.3, -3.8)],
  },
};

const STORMCALLER: Fallen = {
  boxes: [
    // The ring and the head, then the upper rods, the legs and the lower rods
    box([-2.2, 2.2], [0, 2.9], [-1.9, 1.5]), box([-0.9, 0.9], [0, 2.9], [1.5, 3.9]),
    ...both([2.2, 4.6], [0, 2.9], [-2, -0.4]), ...both([4.5, 6.3], [0, 2.2], [-3.1, -1.7]), ...both([0.65, 1.85], [0, 1.8], [-7.5, -1.9]),
    ...both([2.2, 4.2], [0, 1.8], [1.9, 3.3]), ...both([4.2, 6.2], [0, 1.6], [3, 4.4]),
  ],
  parts: {
    arm: [vec(3.5, 3.8, -1.2), vec(-3.5, 3.8, -1.2), vec(-3.4, 2.7, 2.7)],
    core: [vec(0, 3.8, -0.2), vec(0, 3.8, 3), vec(1.25, 2.7, -3.2)],
    legs: [vec(1.25, 2.7, -5.8), vec(-1.25, 2.7, -5.8), vec(3.4, 2.7, 2.7)],
  },
};

export const STYLE: Record<BossId, Style> = {
  // A battering ram: always closing in.
  icebreaker: { prefer: [7, 16], circle: 0.35, hover: 0, burst: 0.7, track: 1.6, stomp: 10, wreck: ICEBREAKER },
  // A kettle on legs: keeps its distance and poisons the ground between you.
  distiller: { prefer: [18, 32], circle: 0.55, hover: 0, burst: 0.4, track: 1.4, stomp: 9, wreck: DISTILLER },
  // Never still and never on the ground, until something breaks.
  stormcaller: { prefer: [16, 28], circle: 1, hover: 6, burst: 1.1, track: 2, stomp: 8, wreck: STORMCALLER },
  // Walks by itself in colossus.ts; only its aim comes from here.
  colossus: {
    // Slim, so you can run between its legs. What stops shots is the plates in its def.
    shape: { radius: 4.5, height: 19, eye: 17, step: 3, mass: 2000 },
    prefer: [0, 200], circle: 0, hover: 0, burst: 1.2, track: 1.5, stomp: 0, wreck: { boxes: [], parts: { arm: [], core: [], legs: [] } },
  },
};
export const styleOf = (a: Actor): Style => STYLE[a.def as BossId];
