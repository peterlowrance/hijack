import { Content } from '../../game/core/registry';
import { ROOMS } from '../../game/run/rooms';
import type { Results } from '../../game/run/session';
import { h } from '../dom';
import { placeName, runMap } from './doors';
import { heldRow, type Held } from './pause';
import { button, type Screen } from './stack';
import { lockTile } from './unlocks';

export interface ResultsData {
  results: Pick<Results, 'won' | 'quit' | 'cleared' | 'room' | 'biome' | 'order' | 'seconds' | 'bestChain' | 'killedBy' | 'modeName' | 'mode' | 'unlocked' | 'openedMode' | 'tally'>;
  build: readonly Held[];
  /** It ended on the run up to a boss. */
  sprint: boolean;
  /** Name of the part kept for next time. */
  trophy: string | null;
  onAgain(): void; onTitle(): void;
}

export const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** What happened, in one plain sentence. */
export function story(r: ResultsData['results']): string {
  if (r.won) return 'You brought down the Colossus, the last and biggest of them all.';
  const place = placeName(r.biome);
  if (r.quit) return `You walked away from the ${place}.`;
  return r.killedBy ? `${who(r.killedBy)} got you in the ${place}.` : `You fell in the ${place}.`;
}
/** There are many Rifle Grunts, one Icebreaker, and acid is just acid. */
function who(name: string): string {
  if (name === 'Acid' || name.startsWith('The ')) return name;
  if (Content.bosses.all.some((b) => b.name === name)) return `The ${name}`;
  return `${/^[AEIOU]/i.test(name) ? 'An' : 'A'} ${name}`;
}

export function resultsScreen(d: ResultsData): Screen {
  const { results: r } = d, stolen = Object.values(r.tally.stolen).reduce((a, b) => a + b, 0);
  const stat = (n: string | number, what: string): HTMLElement => h('li', h('b', n), h('span', what));
  const list = h('ul.build', ...d.build.map(heldRow));
  list.tabIndex = 0;
  const news = [
    ...(r.openedMode ? [h('p.trophy.plain', `New difficulty open: ${r.openedMode}`)] : []),
    ...(d.trophy ? [h('p.trophy', `You keep the ${d.trophy}. It will be bolted on when your next run starts.`)] : []),
  ];
  const el = h('section.screen.sheet.results',
    h('header.head', h('h2', r.won ? 'You won' : r.quit ? 'Run over' : 'You died'), h('p', story(r))),
    runMap(r.order, { room: r.won ? ROOMS : r.room, sprint: d.sprint }, !r.won),
    h('ul.stats', stat(`${r.cleared}/${ROOMS}`, 'rooms cleared'), stat(clock(r.seconds), 'time'), stat(stolen, stolen === 1 ? 'titan hacked' : 'titans hacked'), stat(`×${r.bestChain}`, 'best hack chain'), stat(r.tally.kills, r.tally.kills === 1 ? 'kill' : 'kills')),
    h('div.pause-cols',
      h('div.pause-build', h('h3', 'Your upgrades', h('span', String(d.build.length))), d.build.length ? list : h('p.empty', 'You did not pick any this time.')),
      (r.unlocked.length > 0 || news.length > 0) && h('div.opened', h('h3', 'New for your next run'), ...news, h('ul', ...r.unlocked.map(lockTile)))),
    h('footer.foot', button('Title screen', d.onTitle, 'back'), button(r.won ? 'Play again' : 'Try again', d.onAgain, 'first big')));
  if (r.won) el.classList.add('won');
  return { el, back: d.onTitle };
}
