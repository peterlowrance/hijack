// Tunables live here, not scattered through the game code. Tests read these to
// derive meaningful thresholds instead of asserting trivial `> 0` checks.
export const Constants = {
  /** Seconds on the clock at the start of a run. */
  START_TIME: 10,
  /** Seconds added per collectible. */
  TIME_PER_PICKUP: 2.5,
  /** Score needed to win. */
  TARGET_SCORE: 5,
  /** Player movement speed, world units/sec. */
  PLAYER_SPEED: 7,
  /** How close counts as a pickup. */
  PICKUP_RADIUS: 1.2,
  /** Half-extent of the playfield on X and Z. */
  ARENA_HALF: 9,
} as const;
