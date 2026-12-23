import { newWeapon } from '../core/firing';
import type { Actor, WeaponState } from '../core/types';
import { vec, type Vec } from '../core/vec';

/** What only titans and bosses have. Owned by the titan module; the view reads it. */
export interface TitanRig {
  /** The legs turn towards travel and the torso trails the aim. Shots use the aim, not the torso. */
  legYaw: number; torsoYaw: number;
  /** Metres walked, turning on the spot included. Footsteps, crushing and the walk cycle all read this one number. */
  stride: number;
  hatch: 'closed' | 'ripping' | 'open';
  /** What has to be typed to get an elite's hatch open, once somebody has asked. See player/lock.ts. */
  password: string | null;
  weapon: WeaponState;
  /** One per bolted-on arm, in the order of `arms(body)` in core/use.ts. */
  arms: WeaponState[];
  dashReadyAt: number; stompReadyAt: number; powerReadyAt: number;
  /** Its driver is typing a code: feet planted, half damage. */
  braced: boolean;
  /** Ticks left of rapid fire, in which the weapon makes no heat. A power may set it. */
  noHeat: number;
  /** The raised foot comes down on this tick. */
  stompAt: number | null;
  /** Dashing until this tick, that way. */
  dashUntil: number; dashDir: Vec;

  // ---------- only the titan module reads these ----------
  awake: boolean;
  /** Dashes since the last recharge. */
  dashes: number; dashFrom: Vec;
  /** Everyone this dash or charge has already run into. */
  passed: Actor[];
  /** Came down on a stomp from the air. */
  slam: boolean;
  shuffling: boolean;
  /** Flinching: the weapon is knocked off aim until then. */
  flinchUntil: number;
  staggerSeen: number; staggeredAt: number;
  /** Where it last stood, in case it ends up below the world. */
  safe: Vec;
  /** The enemy pilot inside. Null in a machine nobody fights with. */
  mind: TitanMind | null;
}

/** What an enemy titan's pilot is up to. */
export type Phase = 'hunt' | 'warn' | 'burst' | 'rest' | 'vent' | 'power' | 'stomp' | 'ridden';

/** Memory of the pilot in an enemy titan. Idle while the player drives. */
export interface TitanMind {
  phase: Phase; since: number; until: number;
  /** First tick it thought. Zero before that. */
  born: number;
  /** Where it believes the target is and how fast it thinks that is moving. Both lag behind the truth. */
  seen: Vec; seenVel: Vec; seenAt: number; target: number;
  /** How fast it has been moving lately, whichever way. */
  pace: number;
  /** Sideways aim error: where in its swing a stream of shots is, or how far off a single heavy one will be, -1..1. */
  swing: number;
  /** Attacks since it last stopped to vent. */
  attacks: number;
  go: Vec; goUntil: number; strafe: number;
  stuck: number;
  /** Learned by watching its own shots, so it can lead them. */
  shotSpeed: number; shotGravity: number; shotSeen: number;
  threat: number; dodgeAt: number; dodge: Vec; nextDodge: number;
  nextStomp: number; nextPower: number; close: number;
  hp: number; hurtAt: number;
}

export const newMind = (): TitanMind => ({
  phase: 'hunt', since: 0, until: 0, born: 0,
  seen: vec(), seenVel: vec(), seenAt: 0, target: 0, pace: 0, swing: 0, attacks: 0,
  go: vec(), goUntil: 0, strafe: 1, stuck: 0,
  shotSpeed: Infinity, shotGravity: 0, shotSeen: 0,
  threat: 0, dodgeAt: 0, dodge: vec(), nextDodge: 0, nextStomp: 0, nextPower: 0, close: 0,
  hp: 0, hurtAt: -9999,
});

export const newTitanRig = (def: string): TitanRig => ({
  legYaw: 0, torsoYaw: 0, stride: 0, hatch: 'closed', password: null, weapon: newWeapon(def), arms: [],
  dashReadyAt: 0, stompReadyAt: 0, powerReadyAt: 0, braced: false,
  noHeat: 0, stompAt: null, dashUntil: 0, dashDir: vec(),
  awake: false, dashes: 0, dashFrom: vec(), passed: [], slam: false, shuffling: false,
  flinchUntil: 0, staggerSeen: 0, staggeredAt: 0, safe: vec(), mind: null,
});
