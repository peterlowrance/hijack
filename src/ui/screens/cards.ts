// Pick one of three. The picture says what sets it off and which element it is,
// the sentence what it does.
import './cards.css';
import type { Card } from '../../game/run/offers';
import type { PartSlot } from '../../game/core/types';
import { art } from '../art';
import { h } from '../dom';
import { icon } from '../icons';
import { changes, CREW, ELEMENT, upgradeFace } from '../look';
import { cardArt } from './card-art';
import { button, heading, type Screen } from './stack';

export interface CardsData {
  title: string; line: string;
  /** The session's cards. Boss parts also say where they go. */
  cards: readonly (Card & { slot?: PartSlot })[];
  /** New deals left, or null where there is no asking for others. */
  rerolls: number | null;
  onPick(i: number): void;
  onReroll(): void;
}

export function cardView(c: Card & { slot?: PartSlot }, key: number): HTMLButtonElement {
  const face = upgradeFace(c), photo = art(c.id);
  const words = h('p.card-text');
  for (const p of changes(c)) {
    if (words.childNodes.length) words.append(' ');
    if (p.was === null) words.append(p.text);
    else words.append(h('span.was', p.was), ' ', h('b', p.text), p.tail);
  }
  // Guns and boss parts have a picture file. The rest are printed here.
  const field = h('div.card-field', !photo && cardArt(c), face.badge && h('span.card-badge', icon(face.badge)));
  if (photo) field.style.backgroundImage = `url(${photo})`;
  const note = c.replaces ? `Replaces your ${c.replaces}` : c.worksWith.length ? `Works with ${c.worksWith.slice(0, 2).join(' and ')}` : '';
  const from = c.elements.map((e) => ELEMENT[e].crew);
  const el = h('button.go.card',
    h('div.card-in', field,
      h('div.card-body',
        h('span.card-when', face.what),
        h('strong.card-name', c.name),
        words,
        h('div.card-foot',
          from.length > 0 && h('span.card-crew', ...from.map((w) => { const i = h('img'); i.src = art(w); i.alt = ''; return i; }), h('span', from.map((w) => CREW[w].name).join(' + '))),
          note && h('span.card-note', note)))),
    c.now !== null ? h('span.card-level', `Level ${c.level}`) : null,
    h('kbd', key));
  el.type = 'button';
  el.dataset.key = String(key);
  el.style.setProperty('--tint', face.colours[0]);
  if (words.textContent.length > 135) el.classList.add('wordy');
  return el;
}

/** Milliseconds before a card can be picked. The fight ended a moment ago, and a jump or a shot meant for it must not choose. */
const SETTLE = 600;

export function cardScreen(d: CardsData): Screen {
  const dealt = performance.now();
  let picked = false;
  const cards = d.cards.map((c, i) => {
    const el = cardView(c, i + 1);
    if (!i) el.classList.add('first');
    el.style.setProperty('--i', String(i));
    el.addEventListener('click', () => {
      if (picked || performance.now() - dealt < SETTLE) return;
      picked = true;
      d.onPick(i);
    });
    return el;
  });
  const again = button(d.rerolls ? `Deal new cards (${d.rerolls} left)` : 'No new deals left', d.onReroll);
  again.prepend(icon('reroll'));
  again.disabled = !d.rerolls;
  return { el: h('section.screen.deal', heading(d.title, d.line), h('div.cards', ...cards), d.rerolls !== null && h('footer.foot', again)) };
}
