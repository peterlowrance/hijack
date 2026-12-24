// Arrows to type from left to right, with the key under each: the password of an
// elite titan while you hang on its hatch, the same on a loose part of a boss, and
// the eject code over the dash of your own. Whatever the titan and the camera do, this stands still.
import './lock.css';
import { h, live, type Live } from '../dom';
import { icon, setIcon, type IconName } from '../icons';
import { keyCap } from '../keycap';
import type { KeyAction } from '../settings';
import type { PartSlot } from '../../game/core/types';
import { SLOT } from '../look';
import type { HudData } from './data';
import type { Widget } from './pilot';

export interface LockData {
  /** What kind of boss part this takes off. Null for a titan's password. */
  slot: PartSlot | null;
  code: string; typed: number;
  /** Share of the time that is left, 1 to 0. */
  left: number;
  /** The last key was wrong, a moment ago. */
  wrong: boolean;
  /** All of it is right. */
  open: boolean;
}

const LONGEST = 6;
/** Which key it is, and how far the arrow is turned. */
const WAY: Record<string, [key: KeyAction, turn: number]> = { W: ['forward', 0], D: ['right', 90], S: ['back', 180], A: ['left', -90] };

export function lockWidget(): Widget {
  const cells: { root: Live; arrow: SVGSVGElement; key: HTMLElement; shown: string }[] = Array.from({ length: LONGEST }, () => {
    const arrow = icon('arrow'), key = h('span.lock-key');
    return { root: live(h('div.lock-cell', h('span.lock-arrow', arrow), key)), arrow, key, shown: '' };
  });
  const sign = icon('lock'), words = live(h('b')), time = live(h('div.bar.lock-time', h('i')));
  const el = h('div.lock.slab.cut-a', h('div.lock-head', sign, words.el), h('div.lock-row', ...cells.map((c) => c.root.el)), time.el), root = live(el);
  let shown: IconName | null = null;
  const eject: LockData = { slot: null, code: '', typed: 0, left: 1, wrong: false, open: false };
  /** The pad while its key is down, and all of it lit from the last arrow until you are out. */
  const pad = (t: HudData['titan']): LockData | null => {
    if (!t || !(t.pad || t.typed === t.code.length)) return null;
    eject.code = t.code; eject.typed = t.typed; eject.wrong = t.locked; eject.open = t.typed === t.code.length;
    return eject;
  };
  const say = (l: LockData): string => (l.slot ? (l.wrong ? 'Wrong key. Try again' : 'Type to rip it off') : l.wrong ? 'Wrong key. Start again' : l === eject ? (l.open ? 'Eject!' : 'Type the eject code') : l.open ? 'Unlocked' : 'Type its password');
  return {
    el,
    update(d, keys) {
      const l = d.lock ?? pad(d.titan);
      root.show(!!l);
      if (!l) return;
      const face = l === eject ? 'eject' : l.slot ? SLOT[l.slot].icon : 'lock';
      if (shown !== face) { shown = face; root.flag('eject', l === eject).flag('part', !!l.slot); setIcon(sign, face); }
      words.text(say(l));
      root.flag('wrong', l.wrong).flag('open', l.open);
      time.amount('--v', l.open ? 1 : l.left).flag('late', !l.open && l.left < 0.35);
      cells.forEach((c, i) => {
        const letter = l.code[i];
        c.root.show(!!letter);
        if (!letter) return;
        const [action, turn] = WAY[letter], now = letter + keys[action];
        if (c.shown !== now) { c.shown = now; c.arrow.style.rotate = `${turn}deg`; c.key.replaceChildren(keyCap(keys[action])); }
        c.root.flag('done', i < l.typed).flag('next', i === l.typed && (!l.wrong || !!l.slot));
      });
    },
  };
}
