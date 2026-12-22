import type { Career } from '../../game/run/state';
import { h } from '../dom';
import { button, type Screen } from './stack';

export interface TitleData {
  career: Pick<Career, 'runs' | 'wins' | 'bestChain'>;
  /** The titan standing behind the menu. */
  titan: { name: string; stolen: number };
  onPlay(): void; onUnlocks(): void; onSettings(): void;
}

/** The name, cut out of paper and printed three times, never quite in the same place. */
export const logo = (): HTMLElement => h('h1.logo', ...['HI', 'JACK'].map((t) => { const s = h('span', t); s.dataset.t = t; return s; }));

const times = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** Sits on the living picture, see app/poster.ts, with the ink running out in dots towards it. */
export function titleScreen(d: TitleData): Screen {
  const { runs, wins, bestChain } = d.career, { name, stolen } = d.titan;
  const el = h('section.screen.title',
    halftone(),
    h('div.title-side',
      logo(),
      h('p.title-line', ...['Steal giant war machines.', 'Wreck everything.', 'Eject into the next one.'].map((t) => h('span', t))),
      h('nav.menu', button('Play', d.onPlay, 'first big'), button('Unlocks', d.onUnlocks), button('Settings', d.onSettings)),
      runs > 0 && h('p.title-stats', times(runs, 'run'), h('i'), times(wins, 'win'), h('i'), `Best chain ×${bestChain}`)),
    h('p.title-titan', h('strong', name), h('span', stolen ? `You have stolen ${stolen}` : 'Not yours yet')));
  return { el };
}

/** Solid ink on the left that breaks up into smaller and smaller dots. Drawn once, as wide as it is high. */
function halftone(): HTMLCanvasElement {
  const el = document.createElement('canvas'), across = 60, down = 60, size = 18, g = el.getContext('2d');
  el.className = 'title-ink';
  el.width = across * size; el.height = down * size;
  if (!g) return el;
  g.fillStyle = '#0b0820';
  for (let y = -1; y <= down; y++) {
    // The edge leans, like everything that is cut here.
    const edge = 34 - y * 0.2;
    g.fillRect(0, y * size, (edge - 2) * size, size + 1);
    for (let x = Math.floor(edge) - 4; x < across; x++) {
      const left = 1 - (x - edge) / (across - edge - 4);
      if (left <= 0) break;
      g.beginPath();
      g.arc((x + (y & 1) / 2) * size, (y + 0.5) * size, Math.min(1, left) ** 1.25 * size * 0.76, 0, Math.PI * 2);
      g.fill();
    }
  }
  return el;
}

/** Shown while a place is being built. `progress` is 0..1. */
export function loadingScreen(title: string, tip: string): Screen & { progress(v: number): void } {
  const bar = h('i'), el = h('section.screen.loading', h('div.loading-in', h('h2', title), h('div.bar', bar), h('p', tip)));
  return { el, progress(v) { bar.style.setProperty('--v', String(Math.round(v * 100) / 100)); } };
}
