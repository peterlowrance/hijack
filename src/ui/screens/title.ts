import type { Career } from '../../game/run/state';
import { art } from '../art';
import { h } from '../dom';
import { button, type Screen } from './stack';

export interface TitleData {
  career: Pick<Career, 'runs' | 'wins' | 'bestChain'>;
  onPlay(): void; onUnlocks(): void; onSettings(): void;
}

/** The name, cut out of paper and printed three times, never quite in the same place. */
export const logo = (): HTMLElement => h('h1.logo', ...['HI', 'JACK'].map((t) => { const s = h('span', t); s.dataset.t = t; return s; }));

export function titleScreen(d: TitleData): Screen {
  const { runs, wins, bestChain } = d.career;
  const el = h('section.screen.title',
    h('div.title-ink'),
    h('div.title-side',
      logo(),
      h('p.title-line', ...['Steal giant war machines.', 'Wreck everything.', 'Eject into the next one.'].map((t) => h('span', t))),
      h('nav.menu', button('Play', d.onPlay, 'first big'), button('Unlocks', d.onUnlocks), button('Settings', d.onSettings)),
      runs > 0 && h('p.title-stats', `${runs} ${runs === 1 ? 'run' : 'runs'}`, h('i'), `${wins} ${wins === 1 ? 'win' : 'wins'}`, h('i'), `Best chain ×${bestChain}`)));
  el.style.backgroundImage = `url(${art('title')})`;
  return { el };
}

/** Shown while a place is being built. `progress` is 0..1. */
export function loadingScreen(title: string, tip: string): Screen & { progress(v: number): void } {
  const bar = h('i'), el = h('section.screen.loading', h('div.loading-in', h('h2', title), h('div.bar', bar), h('p', tip)));
  return { el, progress(v) { bar.style.setProperty('--v', String(Math.round(v * 100) / 100)); } };
}
