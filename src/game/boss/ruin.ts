// The end of the Colossus. The simulation, the picture and the sound all read this one timetable.

/** Seconds after the killing blow at which each thing begins; at `still` the wreck may be climbed. */
export const RUIN = {
  /** Its legs give way one after another. */
  buckle: 0.12,
  /** The hull hits the sand. */
  crash: 1.35,
  funnels: 1.95,
  towers: 2.6,
  /** The keep starts to lean, and comes down on the bow. */
  leans: 3.15, keep: 4.5,
  /** The last lamp goes out. */
  dark: 4.8,
  still: 5.3,
} as const;
/** Seconds of the player's time that begin in slow motion. */
export const RUIN_SLOW = 1.2;
/** How far the towers on its flanks drop into the sand, metres, and how far over the keep ends up, in radians, about the edge of the bridge. */
export const SUNK = 5, TOPPLED = 1.52;
/** Height of that edge. */
export const PIVOT = 10;
