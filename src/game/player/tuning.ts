// The pilot's own numbers. Seconds and metres; expected to change once the game is played.
import { ticks } from '../core/tuning';

export const PILOT = {
  // Running
  run: 10, groundAccel: 90, airAccel: 30,
  /** Speed above a run is momentum: it fades this slowly on the ground, and not at all in the air. */
  momentumFade: 12, maxFlat: 34, maxFall: 45,
  /** Softer than a real shooter soldier, near a Titanfall pilot (about 15): long enough in the air to look round. Change it and every hop below changes height. */
  gravity: 18,
  /** Pushing through soldiers slows you to this share of a run. It never stops you. */
  wading: 0.7,

  // Jumping
  jump: 8.2, doubleJump: 7.8, airJumps: 1,
  /** A double jump turns this much of your speed to where you are pushing. */
  redirect: 0.75,
  coyote: ticks(0.1), jumpBuffer: ticks(0.13), buffer: ticks(0.1),

  // Sliding
  slideBoost: 3, slideBoostUpTo: 15, slideBoostRest: ticks(0.75), slideFriction: 5, slideMin: 5, slideLeast: ticks(0.25), slideTurn: 2.2,
  /** How hard a slope pulls you along in a slide. */
  slopePull: 24,
  crawl: 4,
  tall: 1.8, low: 1, eyeTall: 1.65, eyeLow: 0.85,

  // Dashing
  dash: 24, dashTicks: 9, dashKeep: 1.35, dashRest: ticks(0.75), dashWidth: 1.5,

  // Walls
  wallMinSpeed: 6, wallSpeed: 12, wallTall: 2.5, wallReach: 0.85, wallTicks: ticks(1.75), wallLift: 2.6, wallGravity: 3,
  wallKick: 7, wallJump: 6.9,
  mantleHigh: 2.2, mantleRise: 9, mantleSpeed: 6, mantleTicks: 30,

  // Grapple
  hookRange: 32, hookSpeed: 34, hookCone: 0.07, hookTravel: 4, hookGiveUp: 15, hookKeep: 20, hookHop: 4.3,
  /** The end of a pull to a soldier: the share of your speed you keep, and a hop. In the air you stop beside him, or you would fly straight past. */
  hookStop: [0.3, 2.6], hookStopAir: [0.06, 5.2],
  hookRestPoint: ticks(1), hookRestBody: ticks(0.3), hookRestMiss: ticks(0.25),

  // Stealing
  latchAt: 1.6, reach: 3.2, gripOut: 0.9, gripDown: 1.3,
  /** Ticks to climb a kneeling titan from the ground, and the one a boot lands on its knee. */
  climbTicks: 27, kneeAt: 12,
  /** From how far you can leap on to that knee, in metres from its side. */
  climbReach: 4.2,
  /** Seconds to tear a hatch loose. */
  rip: 0.3,
  /** Grabbing a titan that is still up: how long until it throws you, how hard, and how long before you can grab it again. */
  buckTicks: ticks(0.6), buckOut: 13, buckUp: 6.9, tossTicks: ticks(0.7), buckRest: ticks(1),
  /** Climbing in, from the hatch coming off: the pilot is dragged out on tick `throwAt`, and you are behind the window from `seatAt`. */
  boardTicks: 30, throwAt: 7, seatAt: 19,
  /** Kicking off or being thrown clear: how long before you can grab the same titan again. */
  regrip: ticks(0.5),
  /** A titan stolen on its last legs still lasts this long, so there is time to type the code. */
  lastLegs: 3,
  /** The password on an elite's hatch: ticks to look at it before the clock starts, ticks to type it in, the stage from which it is five arrows instead of four, and what it is worth: more damage until you leave the titan. */
  lockReads: ticks(0.35), lockTicks: ticks(4), lockLongFrom: 2, lockDamage: 0.1,
  /** Too slow: how much harder than usual it throws you. */
  lateThrow: 1.3,
  partReach: 3, ripPart: 0.8,

  // Tearing a loose part off a living boss: see tear.ts
  /** How many arrows, and ticks to type them in once you had `lockReads` to look at them. */
  tearArrows: 4, tearTicks: ticks(4),
  /** From how far E takes hold, and how far your eyes are from the part while you hang on it. In metres from its outside. */
  tearReach: 3, tearGap: 1.4,
  /** The grapple may hit the boss this far beside it, in radians, and still takes the part. */
  tearAside: 0.35,
  /** What losing it costs the boss, as a share of its full health, and how many seconds it reels. */
  tearShare: 0.1, tearReel: 1.4,
  /** With it off you are flung this far up in metres, this fast outwards, and nobody can hurt you for a moment. */
  tearHigh: 9, tearOut: 10, tearSafe: ticks(0.8),
  /** Too slow: how fast it throws you off, outwards and up. */
  tearLateOut: 11, tearLateUp: 8,

  // Melee
  /** From skin to skin, in metres; and how far off the crosshair, in radians. */
  punchReach: 2.2, gloryReach: 4.5, meleeCone: 0.75,
  punch: 20, punchPush: 5, punchTicks: 15, punchRest: ticks(0.55),
  /** Tick the leap ends, the blow lands and you are free again. */
  gloryLunge: 7, gloryHit: 13, gloryTicks: 26, gloryGap: 0.75, glorySafe: ticks(0.4), gloryHop: 4.3,
  meleeKeep: ticks(1),

  // Codes
  codeLock: ticks(0.2), codeKeep: ticks(1),

  // Leaving
  launchHeight: 16, launchForward: 10, launchGravity: 16, launchSafe: ticks(0.8), fuse: 0.6,
  /** An eject stuns enemy titans this near, in metres. */
  ejectStun: 32,
  crashRadius: 8, crashDamage: 140,
  /** Thrown from a dying titan: a weaker launch, and it hurts. */
  thrownLaunch: 0.6, thrownHurt: 20,
  climbOut: 0.5, climbHop: 7.8, climbForward: 4, climbSafe: ticks(0.5), climbFuse: 0.5,
  wreckRadius: 6, wreckDamage: 60,
  slowmo: 0.35,

  // Guns, falling, dying
  guns: 2, swapTicks: ticks(0.25),
  pit: -25, pitHurt: 25,
  reviveAfter: ticks(1.5), reviveShare: 0.5, reviveSafe: ticks(2), revivePush: 14, reviveRadius: 10,
  landTicks: 10,
} as const;
