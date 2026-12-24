import type { LoosePart } from '../boss/loose';
import type { WeakPoint } from '../boss/rig';
import type { Actor, Holder, WeaponState } from '../core/types';
import type { Vec } from '../core/vec';
import type { CodeKey } from '../input';
import type { Finisher } from '../core/vocab';
import type { Lock } from './lock';
import { PILOT } from './tuning';

/** A code being typed. `open` while Q is down; let go and the letters are kept for a second. */
export interface CodeEntry { typed: number; lockedUntil: number; open: boolean; leftAt: number }

/** Going up a kneeling titan from the ground: a foot on its knee at `knee`, then up to the hatch. All seen from the titan's feet. */
export interface Climb { since: number; from: Vec; knee: Vec }

/**
 * What the player is doing. Exactly one mode at a time, and only the current
 * mode's code may write the pilot's position. `rip` counts ticks up to `need`.
 */
export type PlayerMode =
  | { k: 'foot' }
  /** `loose`: it has caught a loose part of a boss. `to` is then where that part is now. */
  | { k: 'hooked'; to: Vec | Actor; since: number; blocked: number; loose?: LoosePart | null }
  /** `sure`: you have pulled, so the hatch comes off whatever happens next. `lock`: an elite's password, from the moment you are asked for it. */
  | { k: 'latched'; titan: Actor; rip: number; need: number; sure: boolean; climb?: Climb | null; lock?: Lock }
  | { k: 'boarding'; titan: Actor; since: number }
  | { k: 'titan'; titan: Actor; code: CodeEntry | null }
  | { k: 'ult'; titan: Actor; since: number }
  /** Holding E in a titan. Out after PILOT.climbOut seconds; letting go stays in. */
  | { k: 'climbout'; titan: Actor; since: number }
  /**
   * Hands on a boss part. On a wreck (`point` null) holding E tears it out. On a living boss `point` is the loose part and
   * `lock` the arrows that take it off. `at` is where it is now, `spot` which of `point.at`, `turn` how far round it you had
   * to hang because of a wall.
   */
  | { k: 'ripPart'; boss: Actor; part: string; at: Vec; rip: number; need: number; point: WeakPoint | null; spot: number; turn: number; lock: Lock | null }
  | { k: 'dead'; since: number };

export interface PlayerState {
  /** The build. holder.body is the pilot on foot and the titan while driving. */
  holder: Holder;
  /** The person. Has `seat` set while inside a titan. */
  pilot: Actor;
  mode: PlayerMode;
  /** Tick of the last press of each button that nothing has used yet, for input buffering. */
  pressedAt: Record<number, number>;
  guns: WeaponState[]; hand: number;
  /** The gun in hand cannot fire before this tick, because it is still coming up. */
  swapUntil: number;
  /** Used so far, not left. */
  jumps: number; dashes: number; dashUntil: number;
  /** Stays below normal after an eject, until a grapple, a dash or a landing. */
  gravity: number;
  bestChain: number;
  /** Times left to get back up. The run sets it. */
  revives: number;
  /** Tick this slide began, or 0. */
  sliding: number;
  /** The wall being run along, pointing away from it. */
  wall: { normal: Vec; solid: number; since: number } | null;
  /** Being pulled up over a ledge at height `top`. */
  mantle: { top: number; x: number; z: number; speed: number; until: number } | null;
  /** The grapple is back in hand on this tick. */
  hookReadyAt: number;
  /** A titan that is still up throws you off on this tick, or 0. */
  buckUntil: number;
  /** A glory kill going on: nothing else moves the pilot. */
  glory: { target: Actor; since: number; move: Finisher } | null;
  /** The next punch is ready on this tick. */
  meleeAt: number;
  /** Glory kills so far, so the next one looks different. */
  finished: number;
  own: Own;
}

/** Bookkeeping nobody outside this module needs. */
export interface Own {
  dashFrom: Vec; dashDir: Vec; dashSpeed: number;
  /** Flat speed to come out of the dash with. */
  dashAfter: number; dashedAt: number;
  slideBoostAt: number;
  /** The wall last left: it cannot be used again before the ground or another wall. */
  lastWall: number; wallLeftAt: number; wallNormal: Vec;
  /** Walking through soldiers this tick. */
  wading: boolean;
  /** Going up from a jump that letting go of Space can still cut short. */
  rising: boolean; jumpedAt: number;
  /** Flat speed before the last collision, so climbing a ledge can give it back. */
  carry: number;
  /** Metres since the last `step`, and which foot. */
  stride: number; left: boolean;
  /** Just let go of this titan. */
  avoid: Actor | null; avoidUntil: number;
  /** Where the pilot still hangs away from the hatch, shrinking to nothing. */
  slack: Vec;
  /** Titan buttons being asked for: what the cooldown read when asked, so we know when it was granted. */
  asked: Record<number, number>;
  /** Letters typed with Q down while still climbing in. */
  early: CodeKey[];
  /** Space went down in this titan. Stops the jump that boarded from also stomping. */
  spaceDown: boolean;
  slowUntil: number;
  /** Safety from the next tick on, once what this tick queued has landed. */
  safeNext: number;
  /** Last firm footing, for climbing back out of a pit. */
  firm: Vec;
}

const zero = (): Vec => ({ x: 0, y: 0, z: 0 });

export const newPlayer = (pilot: Actor): PlayerState => ({
  holder: pilot.holder, pilot, mode: { k: 'foot' }, pressedAt: {}, guns: [], hand: 0, swapUntil: 0,
  jumps: 0, dashes: 0, dashUntil: 0, gravity: PILOT.gravity, bestChain: 0, revives: 0,
  sliding: 0, wall: null, mantle: null, hookReadyAt: 0, buckUntil: 0, glory: null, meleeAt: 0, finished: 0,
  own: {
    dashFrom: zero(), dashDir: zero(), dashSpeed: 0, dashAfter: 0, dashedAt: -999, slideBoostAt: -999,
    lastWall: -1, wallLeftAt: -999, wallNormal: zero(), wading: false, rising: false, jumpedAt: -999, carry: 0, stride: 0, left: false,
    avoid: null, avoidUntil: 0, slack: zero(), asked: {}, early: [], spaceDown: false, slowUntil: 0, safeNext: 0,
    firm: { x: pilot.pos.x, y: pilot.pos.y, z: pilot.pos.z },
  },
});
