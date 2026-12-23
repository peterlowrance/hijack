import type { Kind } from './types';

/** The simulation runs at exactly this rate. dt is a constant and never a parameter. */
export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
/** Authors write seconds; the simulation stores whole ticks. */
export const ticks = (seconds: number): number => Math.max(0, Math.round(seconds * TICK_RATE));

/** Most of each kind alive at once. The view sizes its instance buffers from the same numbers. */
export const CAPS: Record<Kind, number> = { pilot: 1, trooper: 48, swarm: 80, drone: 12, titan: 5, boss: 1 };

export const LIMITS = {
  /** Longest chain of upgrades setting each other off. */
  depth: 6,
  /** Each link halves a blow's `proc`; an effect left with less than this sets off no more `hit`. */
  leastProc: 0.2,
  /** Answers upgrades may give in one tick before effects of effects go unanswered. Blows always land. */
  answers: 300,
  shots: 256,
  zones: 64,
  marks: 64,
  arcJumps: 10,
  ultStrikes: 4,
  /** Most bodies one burst, arc or search may touch. */
  targets: 24,
} as const;

// Starting numbers. Expected to change once the game is played.
export const TUNING = {
  /** Extra damage for each mark of a pilot's gun. */
  perMark: 0.25,
  chainBonus: 0.1,
  /** Seconds after a landing in which a steal may still win the lost chain back. */
  chainRestore: 4,
  weakPoint: 2,
  /** Damage a titan takes while its driver is typing a code. */
  braced: 0.5,
  /** Pilot weapons against a standing enemy titan: this share hits the hull, all of it fills stagger. */
  pilotVsHull: 0.25,
  /** Share of a titan's full hull that has to land as stagger before it kneels. Titans fill it too; an ult fills it at once. */
  staggerShare: 0.35,
  kneelSeconds: 6,
  /** Heat lost per second off the trigger, and how long a weapon that overheated is locked. */
  cooling: 0.5, overheatSeconds: 1.8,
  /** How much faster the player's titan gun fires during a power that takes its heat away. */
  rapidFire: 2,
  /** How long a titan with no hull left holds together. */
  doomSeconds: 5,
  /** Shooting one on its last legs hurries it along: this share of its full hull in damage takes the whole countdown away. */
  doomShare: 0.35,
  /** Below this share of its health somebody hurt from on foot staggers, for this long. At first they cannot die of it: not of the rest of a burst, and even less of a fire. */
  dazedShare: 0.35, dazedSeconds: 3.5, dazedGrace: 0.8, dazedBurn: 1.5,
  /** Shields: how much damage one takes before it is knocked aside, seconds without a hit until it is as good as new, how long it stays down, and how much of a titan's STUN bar that fills. */
  guard: { hold: { soldier: 80, titan: 240 }, rests: 3, down: { soldier: 2.2, titan: 3.5 }, stuns: 0.35 },
  /** On the run up to a boss nothing takes the last of your health, neither the place nor its guards. */
  leaves: 10,
  /** Health from a glory kill. */
  gloryHeal: 35,
  /** Seconds without being hurt before health comes back by itself, for whoever has something that does that. */
  regenAfter: 4,
} as const;
