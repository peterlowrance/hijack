// How each machine carries its weight, and how its pilot likes to use it.
// Hull, speed and weapons are content; these are the numbers the body needs.
import type { Actor } from '../core/types';
import type { TitanId } from '../core/vocab';

export interface Frame {
  /** Metres per second per second, getting going and stopping. */
  accel: number; brake: number;
  /** Radians per second the legs, the torso and an enemy pilot's aim can turn. */
  legs: number; torso: number; aim: number;
  /** Share of `aim` left while an enemy keeps the trigger down. Low for flames and lightning, which would otherwise never miss: run round them. */
  sweep: number;
  /** Metres between footfalls, how far each foot is from the middle, and how wide one is. */
  stride: number; spread: number; foot: number;
  /** Radius of a stomp. */
  stomp: number;
  /** Loudness and shake of a footfall. */
  weight: number;
  /** Tallest thing it steps over. */
  step: number;
  dash: number;
  /** Four legs walk in any direction equally well and never turn to face it. */
  quad: boolean;
}

const BIPED: Frame = {
  accel: 16, brake: 22, legs: 3.1, torso: 4, aim: 1.6, sweep: 1, stride: 3.2, spread: 1.2, foot: 1.5, stomp: 5, weight: 1, step: 1.2, dash: 22, quad: false,
};
const FRAMES: Record<TitanId, Frame> = {
  minigun: { ...BIPED, accel: 14, stride: 3, weight: 1.1, aim: 1.5 },
  railgun: { ...BIPED, stride: 3.6, weight: 0.85, aim: 1.3 },
  furnace: { ...BIPED, accel: 15, stride: 2.8, sweep: 0.32 },
  artillery: { ...BIPED, accel: 12, stride: 2.6, weight: 1.2, aim: 1.2 },
  duelist: { ...BIPED, accel: 26, brake: 30, legs: 4.2, torso: 5.5, aim: 2.2, stride: 3.6, weight: 0.75, dash: 26 },
  bulwark: { ...BIPED, accel: 12, brake: 26, torso: 3.2, stride: 2.8, weight: 1.3, stomp: 6 },
  tesla: { ...BIPED, sweep: 0.3, accel: 20, legs: 1.4, stride: 1.7, spread: 2.4, foot: 1, weight: 0.55, step: 2.4, quad: true },
  bomber: { ...BIPED, accel: 20, stride: 3.4, weight: 0.9, aim: 1.8, dash: 25 },
};
const BOSS: Frame = {
  accel: 9, brake: 14, legs: 1.7, torso: 1.9, aim: 1.2, sweep: 1, stride: 5.5, spread: 2.4, foot: 2.4, stomp: 9, weight: 2.4, step: 1.6, dash: 24, quad: false,
};
export const frameOf = (t: Actor): Frame => (t.boss ? BOSS : FRAMES[t.def as TitanId]);

/** When an enemy pilot uses the power, how long it warns, and what it does next. */
export interface Tactic {
  range: [number, number]; warn: number;
  /** Size of the mark on the ground, 0 for something fired from the hand. */
  radius: number;
  then: 'burst' | 'vent';
  /** What the body does, as an `Act` the view knows. */
  act: string;
}
export const POWER: Record<TitanId, Tactic> = {
  minigun: { range: [6, 40], warn: 0.8, radius: 0, then: 'burst', act: 'power' },
  railgun: { range: [15, 90], warn: 1.2, radius: 0, then: 'vent', act: 'power' },
  furnace: { range: [0, 22], warn: 0.8, radius: 0, then: 'vent', act: 'sweep' },
  artillery: { range: [14, 70], warn: 1.3, radius: 0, then: 'vent', act: 'salvo' },
  duelist: { range: [8, 26], warn: 0.75, radius: 0, then: 'vent', act: 'lunge' },
  bulwark: { range: [7, 28], warn: 0.9, radius: 0, then: 'vent', act: 'bash' },
  tesla: { range: [0, 32], warn: 0.8, radius: 9, then: 'burst', act: 'power' },
  bomber: { range: [10, 45], warn: 0.9, radius: 0, then: 'vent', act: 'leap' },
};
