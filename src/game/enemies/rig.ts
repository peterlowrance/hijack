import type { EnemyDef, WeaponState } from '../core/types';
import { vec, type Vec } from '../core/vec';

/** Attacks only so many enemies may make at once. See TOKENS in horde.ts. */
export type TokenKind = 'gun' | 'heavy' | 'snipe' | 'dive' | 'melee' | 'leap';

/** A soldier's jetpack and the flight it is on. */
export interface Jet {
  /** Burning: he goes to `to` and nothing pulls him down. */
  lit: boolean;
  /** Where he is going right now, where he hangs in the air, and where he comes down again: his feet, all three. */
  to: Vec; hover: Vec; land: Vec;
  /** He comes down on this tick. */
  until: number;
}

/** What only infantry, climbers and drones have. Owned by the enemies module; the view may read it. */
export interface TroopRig {
  /** Current brain state and the tick it began. */
  state: string; since: number;
  weapon: WeaponState | null;
  /** A climber hanging off this titan, and where: metres up, and the angle round it (0 is the front). */
  clingTo: number | null;
  clingAngle: number; clingHeight: number;
  /** How firmly it hangs on, 1 to 0. Shaking the titan wears it down. */
  grip: number;
  /** A sniper's laser: 0 is off, 1 is about to fire. It ends at `laserEnd`. */
  charge: number;
  laserEnd: Vec;
  /** The titan a harpooner's cable is stuck in. It holds only while its brain is in `haul`: see enemies/cable.ts. */
  hooked: number | null;
  /** The tick an announced attack lands, 0 when none is coming. Light the visor until then. */
  warnUntil: number;
  /** Never lit on anyone but a jetpack trooper. */
  jet: Jet;

  // ---------- private to this module ----------
  /** Its definition, looked up once. Null for a dummy no content file describes. */
  def: EnemyDef | null | undefined;
  /** First tick it could think. 0 before that. */
  born: number;
  squad: number; flanking: boolean;
  /** Permission to attack, and the tick it runs out. `asked` is when it first wanted one. */
  token: TokenKind | null; tokenUntil: number;
  wants: TokenKind | null; wantsFor: number; askedAt: number; wantedAt: number;
  sees: boolean; seenAt: number;
  /** Direction to walk, refreshed a few times a second. */
  pathX: number; pathZ: number; pathAt: number; lookAt: number;
  /** A route to a chosen spot, as x, z pairs. */
  route: Float32Array; routeLength: number; routeAt: number;
  hpBefore: number; flinchAfter: number;
  /** Will not panic again before this tick. */
  braveUntil: number;
  /** Multiplies walking speed. */
  pace: number;
  /** Metres up: where a drone flies above the target's floor, where a climber wants to hang on a titan. */
  height: number;
  apartX: number; apartZ: number;
  stuckX: number; stuckZ: number; detourUntil: number; detour: number;
  warnedAt: number;
  /** Which way it prefers to sidestep, and this burst's aiming mistake. */
  side: number; errorYaw: number; errorPitch: number; lead: number;
  aimX: number; aimY: number; aimZ: number;
}

export const newTroopRig = (start: string): TroopRig => ({
  state: start, since: 0, weapon: null, clingTo: null, clingAngle: 0, clingHeight: 0, grip: 1,
  charge: 0, laserEnd: vec(), hooked: null, warnUntil: 0, jet: { lit: false, to: vec(), hover: vec(), land: vec(), until: 0 },
  def: undefined, born: 0, squad: 0, flanking: false, token: null, tokenUntil: 0, wants: null, wantsFor: 0, askedAt: 0, wantedAt: 0,
  sees: false, seenAt: 0, pathX: 0, pathZ: 0, pathAt: 0, lookAt: 0, route: new Float32Array(96), routeLength: 0, routeAt: 0,
  hpBefore: 0, flinchAfter: 0, braveUntil: 0, pace: 1, height: 3, apartX: 0, apartZ: 0, stuckX: 0, stuckZ: 0, detourUntil: 0, detour: 0,
  warnedAt: -1, side: 1, errorYaw: 0, errorPitch: 0, lead: 0, aimX: 0, aimY: 0, aimZ: 0,
});
