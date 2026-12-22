// What changes from run to run besides luck: harder modes after a win, and
// the few small boosts that help while someone is still learning.
import type { Career } from './state';

export interface Rules {
  /** Infantry in every fight, as a multiplier. */
  budget: number;
  /** Damage the player takes, on foot and in titans. The one number that sets how hard the whole game hits. */
  taken: number;
  /** The share of that a pilot on foot takes. You spend a while out there: a titan has to be stunned before you can steal it. */
  onFoot: number;
  /** Every healing the run itself hands out, as a multiplier, and the health every won fight gives back. */
  healing: number; breather: number;
  /** Elite titans turn up in ordinary rooms from this room on, without the extra pay. */
  elitesFrom: number;
  /** Parts a boss carries on top of its usual number. */
  extraParts: number;
}
interface Mode { name: string; text: string; change: Partial<Rules> }

const STANDARD: Rules = { budget: 1, taken: 0.6, onFoot: 0.33, healing: 1, breather: 20, elitesFrom: Infinity, extraParts: 0 };

/** Winning on the hardest open mode opens the next. Each one keeps every rule of the ones before it. */
export const MODES: readonly Mode[] = [
  { name: 'Standard', text: 'The game as it is meant to be played first.', change: {} },
  { name: 'Full Crew', text: 'A third more soldiers in every fight.', change: { budget: 1.33 } },
  { name: 'Rationing', text: 'Healing doors and boss rewards give back half as much health.', change: { healing: 0.5 } },
  { name: 'Armed Escort', text: 'From the second area on, every fight has an elite titan: harder to steal, better armed.', change: { elitesFrom: 4 } },
  { name: 'Overbuilt', text: 'Bosses carry one more special part, and fight with all of them.', change: { extraParts: 1 } },
  { name: 'Paper Thin', text: 'You and your titans take a third more damage.', change: { taken: 0.8 } },
];
export const rulesOf = (mode: number): Rules =>
  Object.assign({}, STANDARD, ...MODES.slice(0, mode + 1).map((m) => m.change));

export interface Boost {
  id: string; name: string; text: string;
  /** How to get it, and whether you have. */
  how: string; when(career: Career): boolean;
  rerolls?: number; revives?: number; secondGun?: boolean; heal?: number;
}
/** Bring up to BOOST_SLOTS of these. None of them makes a run stronger than a good start would. */
export const BOOSTS: readonly Boost[] = [
  { id: 'second-wind', name: 'Second Wind', text: 'The first time you die, get back up with half your health.', how: 'Finish one run', when: (c) => c.runs >= 1, revives: 1 },
  { id: 'loaded-dice', name: 'Loaded Dice', text: 'Swap the upgrades you are offered for new ones, two more times per run.', how: 'Finish two runs', when: (c) => c.runs >= 2, rerolls: 2 },
  { id: 'spare-gun', name: 'Spare Gun', text: 'Start with a second weapon instead of having to find one.', how: 'Reach the first boss', when: (c) => c.deepest >= 3, secondGun: true },
  { id: 'field-kit', name: 'Field Kit', text: 'Get back 10 health every time you clear a fight.', how: 'Steal 25 titans', when: (c) => Object.values(c.stolen).reduce((a, b) => a + b, 0) >= 25, heal: 10 },
];
export const BOOST_SLOTS = 2;
export const boostsOf = (ids: readonly string[]): Boost[] => BOOSTS.filter((b) => ids.includes(b.id));
