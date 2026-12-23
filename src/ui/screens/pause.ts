import type { Card } from '../../game/run/offers';
import type { BiomeId } from '../../game/core/vocab';
import type { PartSlot } from '../../game/core/types';
import { h } from '../dom';
import { icon } from '../icons';
import { upgradeFace } from '../look';
import { runMap, type Here } from './doors';
import { button, heading, type Screen } from './stack';

/** An upgrade the player has, ready to print. */
export type Held = Pick<Card, 'id' | 'kind' | 'name' | 'text' | 'elements' | 'action' | 'level'> & { slot?: PartSlot };

export interface PauseData {
  here: Here; order: readonly BiomeId[];
  build: readonly Held[];
  onResume(): void; onSettings(): void; onQuit(): void;
}

/** One line of the build: symbol, name, level and what it does. */
export function heldRow(u: Held): HTMLElement {
  const face = upgradeFace(u);
  const row = h('li.held', h('span.held-icon', ...face.icons.map((i) => icon(i)), face.badge && icon(face.badge, 'held-badge')),
    h('div', h('strong', u.name, u.level > 1 && h('em', `Level ${u.level}`)), h('p', u.text)));
  row.style.setProperty('--tint', face.colours[0]);
  row.style.setProperty('--tint2', face.colours[1] ?? face.colours[0]);
  return row;
}

export function pauseScreen(d: PauseData): Screen {
  let sure = false;
  const quit = button('Give up this run', () => {
    if (sure) { d.onQuit(); return; }
    sure = true;
    quit.firstElementChild.textContent = 'Press again to give up';
    quit.classList.add('danger');
  });
  const list = h('ul.build', ...d.build.map(heldRow));
  list.tabIndex = 0;
  return {
    el: h('section.screen.sheet.pause', heading('Paused'),
      h('div.pause-cols', h('nav.menu', button('Keep playing', d.onResume, 'first big'), button('Settings', d.onSettings), quit),
        h('div.pause-build', h('h3', 'Your upgrades', h('span', String(d.build.length))),
          d.build.length ? list : h('p.empty', 'None yet. Clear this fight to pick your first one.'))),
      runMap(d.order, d.here)),
    back: d.onResume,
  };
}
