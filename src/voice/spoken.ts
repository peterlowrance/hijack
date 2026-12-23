// Everything the crew can say, as one list: for the player, the tests, and the script that makes the clips.
import { LINES, type Line } from './lines';
import { TALKS, type Talk } from './talks';

/** The lines of a talk. Their ids are also the names of their clips. */
export const linesOf = (talk: Talk): Line[] => talk.lines.map(({ speaker, text }, n) =>
  ({ id: `${talk.id}-${n}-${speaker}`, speaker, moment: talk.id, situation: `Line ${n + 1} of ${talk.lines.length} of the talk ${talk.id}.`, text, callback: false }));

export const spoken = (): Line[] => [...LINES, ...TALKS.flatMap(linesOf)];
