import type { Lockable } from '../../game/run/unlocks';
import type { TitanId } from '../../game/core/vocab';
import { art } from '../art';
import { h } from '../dom';
import { icon, type IconName } from '../icons';
import { TITAN } from '../look';
import { button, heading, type Screen } from './stack';

export interface UnlocksData { items: readonly Lockable[]; onBack(): void }

const GROUPS: { kind: Lockable['kind']; title: string; icon: IconName }[] = [
  { kind: 'titan', title: 'Titans', icon: 'titan' }, { kind: 'weapon', title: 'Weapons', icon: 'gun' },
  { kind: 'upgrade', title: 'Upgrades', icon: 'glue' }, { kind: 'boost', title: 'Extras to start with', icon: 'heal' },
  { kind: 'route', title: 'Routes', icon: 'move' },
];
const kindIcon = (k: Lockable['kind']): IconName => GROUPS.find((g) => g.kind === k).icon;

/** One thing you have, or how to get it. */
export function lockTile(l: Lockable): HTMLElement {
  const picture = art(l.id);
  const tile = h('li.tile', h('div.tile-art', !picture && icon(kindIcon(l.kind)), !l.open && h('span.tile-lock', icon('lock'))),
    h('div.tile-words', h('strong', l.name), h('p', l.open ? l.text || TITAN[l.id as TitanId] : l.how)));
  if (picture) (tile.firstElementChild as HTMLElement).style.backgroundImage = `url(${picture})`;
  tile.classList.add(l.open ? 'open' : 'locked');
  return tile;
}

export function unlocksScreen(d: UnlocksData): Screen {
  const open = d.items.filter((l) => l.open).length;
  const groups = GROUPS.map((g) => ({ ...g, items: d.items.filter((l) => l.kind === g.kind) })).filter((g) => g.items.length);
  const list = h('div.tiles', ...groups.map((g) => h('section', h('h3', g.title, h('span', `${g.items.filter((l) => l.open).length} / ${g.items.length}`)), h('ul', ...g.items.map(lockTile)))));
  list.tabIndex = 0;
  return {
    el: h('section.screen.sheet.unlocks', heading('Unlocks', `${open} of ${d.items.length} opened. Opened things start turning up in your runs.`), list, h('footer.foot', button('Back', d.onBack, 'back first'))),
    back: d.onBack,
  };
}
