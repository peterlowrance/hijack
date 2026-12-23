import type { ArmKind } from './types';

/**
 * A limb direction in chest space: x points away from the body (mirrored for
 * the right arm), y up, z forward. Lengths do not matter.
 */
export type Dir = readonly [number, number, number];

export interface ArmPose {
  upper: Dir;
  fore: Dir;
  /** Twist about the forearm, radians; mirrored with the side. */
  roll?: number;
}

const pose = (upper: Dir, fore: Dir, roll = 0): ArmPose => ({ upper, fore, roll });

/** How each weapon hangs when its titan is not doing anything. */
export const REST: Record<Exclude<ArmKind, 'none'>, ArmPose> = {
  minigun: pose([0.2, -0.97, -0.15], [0.06, -0.85, 0.53]),
  fist: pose([0.2, -0.97, -0.15], [0.06, -0.96, 0.29]),
  claw: pose([0.62, -0.78, 0.05], [0.28, -0.72, 0.64]),
  talon: pose([0.62, -0.66, 0.4], [0.3, -0.62, 0.72]),
  bracer: pose([0.42, -0.9, -0.08], [0.16, -0.98, 0.14], -0.35),
  railgun: pose([0.45, -0.89, -0.12], [0.5, -0.72, 0.48]),
  flamer: pose([0.42, -0.9, -0.1], [0.22, -0.5, 0.84]),
  blade: pose([0.78, -0.55, -0.3], [0.62, -0.5, 0.6]),
  shield: pose([0.6, -0.8, 0.05], [0.14, -0.99, 0.12], -1.15),
  shotgun: pose([0.36, -0.91, -0.2], [0.14, -0.4, 0.9]),
  bombs: pose([0.5, -0.86, -0.05], [0.22, -0.62, 0.76]),
};

/** Elbow drawn back, ready for the weapon to point at a target. */
export const AIM_UPPER: Dir = [0.3, -0.87, -0.39];

export const BLOCK = pose([-0.8, -0.26, 0.54], [-0.08, -0.99, 0.1], -1.55);

/** Clawing at somebody on its own hatch: drawn back, high and wide, and across its chest. */
export const DRAWN = pose([0.86, 0.12, 0.5], [0.28, 0.72, 0.64]), CLAW = pose([0.42, -0.24, 0.88], [-0.78, 0.2, 0.6]);

/** One moment of a keyed action. Body numbers are scaled by `w`. */
export interface Key {
  /** 0..1 through the action. */
  t: number;
  /** How far the arms have left their normal pose. */
  w: number;
  /** The arm doing the work, and the other one. */
  a: ArmPose;
  b: ArmPose;
  /** Torso turn; positive draws the working shoulder back. */
  yaw: number;
  /** Torso pitch, positive leans in. */
  pitch: number;
  /** Metres the hips sink and push forward. */
  drop: number;
  fwd: number;
}

const key = (t: number, w: number, a: ArmPose, b: ArmPose, yaw: number, pitch: number, drop: number, fwd: number): Key => ({ t, w, a, b, yaw, pitch, drop, fwd });

export type KeyedAction = 'punch' | 'swing' | 'lunge' | 'bash' | 'salvo' | 'sweep' | 'leap' | 'land' | 'pound';
export type TitanAction = KeyedAction | 'fire' | 'shake' | 'throwPilot';

export interface ActionDef {
  seconds: number;
  keys: readonly Key[];
  /** Fraction of the way through at which the blow connects. */
  strike?: number;
}

const GUARD = pose([0.55, -0.75, -0.35], [0.2, -0.55, 0.8]);
const COCKED = pose([0.5, -0.4, -0.76], [0.12, -0.12, 0.98]);
const JAB = pose([0.02, -0.14, 0.99], [-0.14, 0.02, 0.99]);
const BACKSWING = pose([0.85, 0.2, -0.5], [0.72, 0.55, -0.42]);
const MIDSWING = pose([0.62, -0.12, 0.77], [0.4, 0.02, 0.92]);
const FOLLOW = pose([-0.34, -0.22, 0.91], [-0.82, -0.12, 0.56]);
const THRUST = pose([0.12, -0.24, 0.96], [0, -0.04, 1]);
const TRAIL = pose([0.6, -0.55, -0.58], [0.45, -0.7, -0.55]);
const WIDE = pose([0.86, -0.5, 0.06], [0.6, -0.68, 0.42]);
const LEVEL = pose([0.22, -0.55, 0.8], [0.02, -0.12, 0.99]);
const HOIST = pose([0.5, 0.72, 0.1], [0.05, 0.86, 0.5]);
const SMASH = pose([0.22, -0.5, 0.84], [0.02, -0.94, 0.34]);
const TUCK = pose([0.5, -0.75, -0.44], [0.3, -0.6, 0.74]);

export const ACTIONS: Record<KeyedAction, ActionDef> = {
  punch: {
    seconds: 1.0, strike: 0.5,
    keys: [
      key(0, 0, COCKED, GUARD, 0, 0, 0, 0), key(0.36, 1, COCKED, GUARD, 0.7, -0.08, 0.12, -0.28),
      key(0.5, 1, JAB, GUARD, -0.6, 0.24, 0.32, 0.6), key(0.68, 1, JAB, GUARD, -0.68, 0.26, 0.32, 0.62),
      key(1, 0, JAB, GUARD, 0, 0, 0, 0),
    ],
  },
  swing: {
    seconds: 1.15, strike: 0.5,
    keys: [
      key(0, 0, BACKSWING, TRAIL, 0, 0, 0, 0), key(0.34, 1, BACKSWING, GUARD, 0.95, -0.02, 0.22, -0.25),
      key(0.48, 1, MIDSWING, GUARD, 0.05, 0.2, 0.55, 0.45), key(0.58, 1, FOLLOW, TRAIL, -0.6, 0.24, 0.6, 0.6),
      key(0.74, 1, FOLLOW, TRAIL, -0.72, 0.2, 0.55, 0.55), key(1, 0, FOLLOW, TRAIL, 0, 0, 0, 0),
    ],
  },
  lunge: {
    seconds: 0.9, strike: 0.42,
    keys: [
      key(0, 0, COCKED, TRAIL, 0, 0, 0, 0), key(0.22, 1, COCKED, GUARD, 0.6, -0.1, 0.45, -0.3),
      key(0.42, 1, THRUST, TRAIL, -0.4, 0.4, 0.75, 0.75), key(0.75, 1, THRUST, TRAIL, -0.4, 0.38, 0.7, 0.7),
      key(1, 0, THRUST, TRAIL, 0, 0, 0, 0),
    ],
  },
  bash: {
    seconds: 0.7, strike: 0.38,
    keys: [
      key(0, 0, BLOCK, GUARD, 0, 0, 0, 0), key(0.2, 1, BLOCK, GUARD, 0.2, 0, 0.25, -0.35),
      key(0.38, 1, BLOCK, GUARD, -0.75, 0.3, 0.3, 0.75), key(0.62, 1, BLOCK, GUARD, -0.7, 0.26, 0.28, 0.6),
      key(1, 0, BLOCK, GUARD, 0, 0, 0, 0),
    ],
  },
  // Both fists overhead, then both into the ground.
  pound: {
    seconds: 2, strike: 0.6,
    keys: [
      key(0, 0, HOIST, HOIST, 0, 0, 0, 0), key(0.3, 1, HOIST, HOIST, 0, -0.3, 0.05, -0.2),
      key(0.5, 1, HOIST, HOIST, 0, -0.36, 0.0, -0.25), key(0.6, 1, SMASH, SMASH, 0, 0.36, 0.8, 0.35),
      key(0.8, 1, SMASH, SMASH, 0, 0.36, 0.8, 0.35), key(1, 0, SMASH, SMASH, 0, 0, 0, 0),
    ],
  },
  salvo: {
    seconds: 1.7,
    keys: [
      key(0, 0, WIDE, WIDE, 0, 0, 0, 0), key(0.16, 1, WIDE, WIDE, 0, -0.14, 0.42, -0.15),
      key(0.8, 1, WIDE, WIDE, 0, -0.18, 0.46, -0.2), key(1, 0, WIDE, WIDE, 0, 0, 0, 0),
    ],
  },
  sweep: {
    seconds: 2.4,
    keys: [
      key(0, 0, LEVEL, LEVEL, 0, 0, 0, 0), key(0.18, 1, LEVEL, LEVEL, 0.85, 0.1, 0.32, 0.1),
      key(0.84, 1, LEVEL, LEVEL, -0.85, 0.12, 0.32, 0.1), key(1, 0, LEVEL, LEVEL, 0, 0, 0, 0),
    ],
  },
  leap: {
    seconds: 0.55,
    keys: [
      key(0, 0, TUCK, TUCK, 0, 0, 0, 0), key(0.7, 1, TUCK, TUCK, 0, 0.3, 0.95, 0.1),
      key(1, 0, TUCK, TUCK, 0, 0, 0, 0),
    ],
  },
  land: {
    seconds: 0.95,
    keys: [
      key(0, 0.6, WIDE, WIDE, 0, 0.1, 0.3, 0), key(0.1, 1, WIDE, WIDE, 0, 0.42, 1.05, 0.2),
      key(0.55, 1, WIDE, WIDE, 0, 0.34, 0.85, 0.15), key(1, 0, WIDE, WIDE, 0, 0, 0, 0),
    ],
  },
};
