// How much each moment matters, and how often the crew may bring it up.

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

const SPECIAL: Record<string, [level: keyof typeof LEVEL, rest: number, group?: string, where?: Rule['where']]> = {
  'titan-doomed': ['urgent', 6, , 'titan'],
  'sniper-aim': ['urgent', 40],
  'titan-low': ['warning', 30, , 'titan'],
  'foot-low': ['warning', 30, , 'foot'],
  'rocket-troopers': ['warning', 75, , 'titan'],
  climbers: ['warning', 45, , 'titan'],
  death: ['final', 0], win: ['final', 0],

  steal: ['chat', 18, 'steal'], 'steal-second': ['chat', 18, 'steal'], 'steal-chain': ['chat', 18, 'steal'],
  ult: ['chat', 25, 'leave'], eject: ['chat', 25, 'leave'],
  'close-kill-save': ['chat', 60],
  'elite-titan': ['news', 60],
};

/** Everything not listed happens once in a while by nature: a new place, a new mod, a boss. */
export function ruleOf(moment: string): Rule {
  const own = SPECIAL[moment] ?? (moment.startsWith('steal-') ? SPECIAL.steal : undefined);
  if (!own) return { level: LEVEL.news, rest: 0, group: moment };
  const [level, rest, group = moment, where] = own;
  return { level: LEVEL[level], rest, group, where };
}
