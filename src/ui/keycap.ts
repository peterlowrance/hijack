import { h } from './dom';
import { icon, mouseIcon } from './icons';
import { keyName } from './settings';

const TURN: Record<string, number> = { ArrowUp: 0, ArrowRight: 90, ArrowDown: 180, ArrowLeft: 270 };

/** A key as it looks on the keyboard, or a mouse with the right button filled in. */
export function keyCap(code: string): HTMLElement {
  if (code === 'Wheel') return h('span.key.key-mouse', mouseIcon('wheel'));
  if (code === 'Mouse0') return h('span.key.key-mouse', mouseIcon('left'));
  if (code === 'Mouse1') return h('span.key.key-mouse', mouseIcon('middle'));
  if (code === 'Mouse2') return h('span.key.key-mouse', mouseIcon('right'));
  if (code in TURN) {
    const arrow = icon('arrow');
    arrow.style.rotate = `${TURN[code]}deg`;
    return h('span.key', arrow);
  }
  return h('span.key', keyName(code));
}
