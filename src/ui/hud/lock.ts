// The password of an elite titan, while you hang on its hatch: arrows to type
// from left to right, the key under each, and the time that is left. Whatever
// the titan and the camera do, this stands still.
import { h, live, type Live } from '../dom';
import { icon } from '../icons';
import { keyCap } from '../keycap';
import type { KeyAction } from '../settings';
import type { Widget } from './pilot';

export interface LockData {
  code: string; typed: number;
  /** Share of the time that is left, 1 to 0. */
  left: number;
  /** The last key was wrong, a moment ago. */
  wrong: boolean;
  /** All of it is right. */
  open: boolean;
}

const LONGEST = 5;
/** Which key it is, and how far the arrow is turned. */
const WAY: Record<string, [key: KeyAction, turn: number]> = { W: ['forward', 0], D: ['right', 90], S: ['back', 180], A: ['left', -90] };

export function lockWidget(): Widget {
  const cells: { root: Live; arrow: SVGSVGElement; key: HTMLElement; shown: string }[] = Array.from({ length: LONGEST }, () => {
    const arrow = icon('arrow'), key = h('span.lock-key');
    return { root: live(h('div.lock-cell', h('span.lock-arrow', arrow), key)), arrow, key, shown: '' };
  });
  const words = live(h('b')), time = live(h('div.bar.lock-time', h('i')));
  const el = h('div.lock.slab.cut-a', h('div.lock-head', icon('lock'), words.el), h('div.lock-row', ...cells.map((c) => c.root.el)), time.el), root = live(el);
  const say = (l: LockData): string => (l.open ? 'Unlocked' : l.wrong ? 'Wrong key. Start again' : 'Type its password');
  return {
    el,
    update({ lock: l }, keys) {
      root.show(!!l);
      if (!l) return;
      words.text(say(l));
      root.flag('wrong', l.wrong).flag('open', l.open);
      time.amount('--v', l.open ? 1 : l.left).flag('late', !l.open && l.left < 0.35);
      cells.forEach((c, i) => {
        const letter = l.code[i];
        c.root.show(!!letter);
        if (!letter) return;
        const [action, turn] = WAY[letter], now = letter + keys[action];
        if (c.shown !== now) { c.shown = now; c.arrow.style.rotate = `${turn}deg`; c.key.replaceChildren(keyCap(keys[action])); }
        c.root.flag('done', i < l.typed).flag('next', i === l.typed && !l.wrong);
      });
    },
  };
}
