// How much each moment matters, and how often the crew may bring it up.
import { Content } from '../game/core/registry';
import { ACTIONS, BIOMES, BOSSES, ELEMENTS, ENEMIES, TITANS } from '../game/core/vocab';

/** Higher beats lower. From `warning` up, a line may cut off a less important one. */
export const LEVEL = { chat: 0, news: 1, warning: 2, urgent: 3, final: 4 } as const;
export type Level = (typeof LEVEL)[keyof typeof LEVEL];

export interface Rule {
  level: Level;
  /** Seconds before anything in the same group is said again. */
  rest: number;
  /** Moments that count as the same subject. */
  group: string;
  /** Only makes sense while the player is still there. */
  where?: 'foot' | 'titan';
}

/** Seconds of quiet needed before a line of each level. */
export const QUIET: Record<Level, number> = { 0: 5, 1: 1, 2: 0.4, 3: 0, 4: 0.2 };
/** Seconds before the very same words may come back. */
export const REPEAT: Record<Level, number> = { 0: 420, 1: 240, 2: 60, 3: 30, 4: 0 };

type Special = [level: keyof typeof LEVEL, rest: number, group?: string, where?: Rule['where']];
const SPECIAL: Record<string, Special> = {
  'titan-doomed': ['urgent', 6, , 'titan'],
  'sniper-aim': ['urgent', 40],
  'titan-low': ['warning', 30, , 'titan'],
  'foot-low': ['warning', 30, , 'foot'],
  'rocket-troopers': ['warning', 75, , 'titan'],
  climbers: ['warning', 45, , 'titan'],
  harpooned: ['warning', 45, , 'titan'],
  death: ['final', 0], win: ['final', 0],

  steal: ['chat', 18, 'steal'],
  ult: ['chat', 25, 'leave'], eject: ['chat', 25, 'leave'],
  'close-kill-save': ['chat', 60],
  'elite-titan': ['news', 60, 'elite'], 'elite-first': ['news', 60, 'elite'],
  // Said while you fly through the air, so nothing else may be in the way.
  'password-late': ['warning', 12], 'password-open': ['news', 12],
  jetpack: ['news', 90],
  'sprint-fell': ['news', 20],
};
/** The same for every moment that begins like this. */
const FAMILIES: Record<string, Special> = {
  'steal-': SPECIAL.steal,
  'back-': ['news', 0, 'back'],
  // It is over in a few seconds, so whatever they were saying can wait.
  'sprint-boss-': ['warning', 0],
  // The siren is going: the place itself is about to change.
  'change-': ['warning', 0],
};

/** Everything not listed happens once in a while by nature: a new place, a new mod, a boss. */
export function ruleOf(moment: string): Rule {
  const own = SPECIAL[moment] ?? FAMILIES[Object.keys(FAMILIES).find((f) => moment.startsWith(f))];
  if (!own) return { level: LEVEL.news, rest: 0, group: moment };
  const [level, rest, group = moment, where] = own;
  return { level: LEVEL[level], rest, group, where };
}
/** A talk in a quiet place gives way to anything that matters. */
export const TALKING: Rule = { level: LEVEL.chat, rest: 0, group: 'talk' };

const pairs = [...ELEMENTS].sort().flatMap((a, i, all) => all.slice(i + 1).map((b) => `duo-${a}-${b}`));
/** Every moment the director may offer. A line for any other would never be heard. */
export const MOMENTS: readonly string[] = [
  // The start of a run: see lookBack in memory.ts.
  'new-run', 'back-same', 'back-chain', 'back-best', 'back-early', 'back-late', 'back-won', 'back-won-again', 'back-quit',
  ...BOSSES.map((b) => `back-boss-${b}`), ...[...ENEMIES, 'titan', 'acid'].map((k) => `back-killer-${k}`), ...TITANS.map((t) => `back-titan-${t}`),
  // Places, and the stretch before a boss.
  ...BIOMES.flatMap((b) => [`enter-${b}`, `again-${b}`, `sprint-start-${b}`, `sprint-end-${b}`]), 'sprint-fell',
  ...BOSSES.flatMap((b) => [`sprint-boss-${b}`, `${b}-appears`, `again-${b}-lost`, `again-${b}-won`, `${b}-half`, `${b}-beaten`]),
  // The fight.
  'first-steal', 'steal', 'steal-second', 'steal-chain', ...TITANS.map((t) => `steal-${t}`),
  'titan-low', 'titan-doomed', 'ult-first', 'ult', 'eject', 'thrown-out', 'foot-low', 'close-kill-save',
  'elite-first', 'elite-titan', 'password-late', 'password-open', 'climbers', 'rocket-troopers', 'sniper-aim', 'harpooned', 'jetpack', 'rip-arm', 'rip-core', 'rip-legs',
  ...Content.changes.all.map((c) => `change-${c.id}`),
  // The run.
  ...ELEMENTS.flatMap((e) => ACTIONS.map((a) => `mod-${e}-${a}`)), ...pairs, 'gamble', 'revive', 'win', 'death',
];
