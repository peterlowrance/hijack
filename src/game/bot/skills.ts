// How good each bot is. These are limits of eyes and hands, not of rules: no
// bot ever gets more damage, more health or knowledge a player would not have.
export interface Skill {
  /** Seconds before anything new is acted on, and how old the picture in its head is. */
  reaction: number;
  /** Fastest it swings the view, radians a second, and how much of the gap it closes each tick. */
  turn: number; settle: number;
  /** How far its aim wanders off the mark, in radians. */
  wander: number;
  /** New key presses a second, and how often a code letter is the wrong one. */
  presses: number; slips: number;
  /** Seconds to read one arrow of a password it has never seen, and find its key. */
  reads: number;
  /** Chance of doing something about an attack it saw coming. */
  dodges: number;
  /** Seconds on foot before it thinks of stealing the next titan. */
  hesitates: number;
  /** Share of the hull left when it cashes the titan in with its code. 0 waits for the alarm. */
  cashesIn: number;
  /** Uses powers, stomps, boss arms and weak points. 0..1. */
  tricks: number;
  /** How well it picks cards and doors. 0 is at random. */
  picks: number;
}

export const SKILLS = {
  novice: { reaction: 0.42, turn: 4, settle: 0.09, wander: 0.055, presses: 4, slips: 0.14, reads: 0.6, dodges: 0.15, hesitates: 9, cashesIn: 0, tricks: 0.3, picks: 0 },
  average: { reaction: 0.28, turn: 8, settle: 0.16, wander: 0.026, presses: 6, slips: 0.05, reads: 0.42, dodges: 0.45, hesitates: 3, cashesIn: 0.2, tricks: 0.7, picks: 0.6 },
  expert: { reaction: 0.19, turn: 15, settle: 0.28, wander: 0.011, presses: 9, slips: 0.01, reads: 0.22, dodges: 0.85, hesitates: 0.4, cashesIn: 0.4, tricks: 1, picks: 1 },
} as const satisfies Record<string, Skill>;

/** `foot` never steals a titan. `titan` only shoots at titans, to stun and steal them. Both have average hands. */
export const BOTS = ['idle', 'novice', 'average', 'expert', 'foot', 'titan'] as const;
export type BotKind = (typeof BOTS)[number];
export const skillOf = (kind: BotKind): Skill => SKILLS[kind === 'novice' || kind === 'expert' ? kind : 'average'];
