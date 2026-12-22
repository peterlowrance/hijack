// Where everything on the Colossus is, in metres. Body space of the simulation with x and z
// turned round: front is +z, and y 0 is the ground it lies on. The deck is at DECK, as in the simulation.
import { DROP } from '../../../../game/boss/style';
import type { Builder, Pen, V3 } from '../../../titan';

/** Metres to one of the model's own units, as for every boss: its height in the simulation over 6. */
export const S = 19 / 6, U = 1 / S;
/** How far off the ground the hull is while it walks. */
export const LIFT = DROP;
/** Half the width and length of the deck. */
export const X = 6, Z = 11;

/** Each leg's corner, in the order of the simulation's feet. The last two become the ramps. */
export const CORNERS = [[-1, 1], [1, -1], [1, 1], [-1, -1]] as const;
export const isRamp = (leg: number): boolean => leg >= 2;
export const HIP = { x: 5.7, y: 4.3, z: 8.4 };
/** Middle of the glowing volume on each knee, and where a foot stands. */
export const KNEE = { x: 8.6, y: 5.45, z: 8 }, FOOT = { x: 8.5, z: 8 };
/** The knee when it lies with its legs drawn up. */
export const CROUCH = { x: 9.6, y: 8.4, z: 11.4 };
/** The shin is a sleeve with a second leg inside it, so it can be this short or this long. */
export const THIGH = 6.2, SHIN: readonly [number, number] = [2.6, 11.8], ANKLE = 1.2;
/** How far the shin is run out as a ramp. */
export const LAID = 9.2;
/** From a leg's middle to the face you walk on when it is a ramp. */
export const FACE = 1.35;
/** The simulation's ramps: where they meet the deck, and their slope. */
export const RAMP = { z: 5, x: X + 6.9, half: 7.9, thick: 0.4, run: 14 };

export const BATTERIES: readonly V3[] = [[3.6, 7, 4], [-3.6, 7, 4], [3.6, 7, -4], [-3.6, 7, -8]];
export const VENTS: readonly (readonly [number, number])[] = [[3.6, 6], [-3.6, 6], [3.8, 0], [-3.8, 0], [3.6, -6], [-3.6, -6], [0, 8.5], [0, -8.5]];
/** The keep stands on the bridge and can topple off it. */
export const KEEP: V3 = [0, 10, 0];
export const TWIN = { x: 4.9, y: 8.35, z: 12 };
/** Tops of the funnels, for smoke. */
export const STACKS: readonly { name: string; at: V3; r: number; tall: number }[] = [
  { name: 'stackA', at: [-4.2, 9.5, -13.2], r: 1.15, tall: 11.5 }, { name: 'stackB', at: [-1.7, 12.7, -13.8], r: 0.95, tall: 7.4 }, { name: 'stackC', at: [4.7, 9.5, -12.6], r: 0.85, tall: 7 },
];

const units = (p: V3): V3 => [p[0] * U, p[1] * U, p[2] * U];
/** A node placed in metres. */
export const node = (b: Builder, name: string, parent: string, at: V3, rot?: V3): string => b.node(name, parent, units(at), rot);
export const seat = (b: Builder, id: Parameters<Builder['seat']>[0], on: string, at: V3, metres: number): void => b.seat(id, { node: on, pos: units(at), scale: metres * U });
/** Draws on a node in metres. */
export const on = (b: Builder, name: string, draw: (p: Pen) => void): void => b.pen.on(name, false, () => b.pen.stretch([U, U, U], () => draw(b.pen)));

/** 0..1, always the same for the same number. */
export const chance = (n: number): number => { const v = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };
