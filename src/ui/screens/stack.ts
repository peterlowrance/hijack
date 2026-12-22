// Shows one menu at a time, remembers which one is under it, and lets every
// menu be used with the mouse, the arrow keys or the numbers.
import { h } from '../dom';
import { mountTheme } from '../theme';

export interface Screen {
  el: HTMLElement;
  /** What Escape does here. Left out: nothing. */
  back?: () => void;
  /** Called when it leaves the page for good. */
  close?: () => void;
}
/** Names of the interface sounds in the sound engine. */
export type UiSound = 'menu_move' | 'menu_select' | 'menu_back';

export interface Screens {
  /** Put one on top. Escape goes back to the one under it unless it has its own `back`. */
  push(s: Screen): void;
  pop(): void;
  /** Take everything down and show this instead, or nothing. */
  show(s: Screen | null): void;
  readonly open: boolean;
  remove(): void;
}

/** From a list of boxes, the best one to go to in a direction. -1 if there is none that way. */
export function neighbour(boxes: readonly { x: number; y: number }[], from: number, dx: number, dy: number): number {
  const a = boxes[from];
  let best = -1, least = Infinity;
  boxes.forEach((b, i) => {
    if (i === from) return;
    const along = (b.x - a.x) * dx + (b.y - a.y) * dy, across = Math.abs((b.x - a.x) * dy) + Math.abs((b.y - a.y) * dx);
    if (along <= 4) return;
    const cost = along + across * 2.5;
    if (cost < least) { least = cost; best = i; }
  });
  return best;
}

const ARROWS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

export function createScreens(parent: HTMLElement, sound: (name: UiSound) => void = () => {}): Screens {
  mountTheme();
  const el = h('div.screens.off'), stack: Screen[] = [];
  parent.append(el);
  const top = (): Screen | undefined => stack[stack.length - 1];
  const targets = (): HTMLElement[] => [...el.querySelectorAll<HTMLElement>('.go:not(:disabled)')].filter((b) => b.offsetParent !== null);
  const draw = (): void => {
    el.classList.toggle('off', !stack.length);
    el.replaceChildren(...(stack.length ? [top().el] : []));
    // Start on the main thing to do, without scrolling to it.
    (el.querySelector<HTMLElement>('.go.first') ?? targets()[0])?.focus({ preventScroll: true });
  };
  const pop = (): void => { stack.pop()?.close?.(); draw(); };

  const onKey = (e: KeyboardEvent): void => {
    if (!stack.length || e.defaultPrevented) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      if (top().back) { sound('menu_back'); top().back(); } else if (stack.length > 1) { sound('menu_back'); pop(); }
      return;
    }
    const digit = e.code.match(/^(?:Digit|Numpad)([1-9])$/);
    if (digit) { el.querySelector<HTMLElement>(`[data-key="${digit[1]}"]:not(:disabled)`)?.click(); return; }
    const way = ARROWS[e.code], at = document.activeElement as HTMLElement;
    if (!way) return;
    // A slider keeps left and right for itself.
    if (way[0] && at instanceof HTMLInputElement) return;
    e.preventDefault();
    const list = targets(), from = list.indexOf(at);
    if (from < 0) { list[0]?.focus(); return; }
    const to = neighbour(list.map((b) => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }), from, ...way);
    if (to >= 0) list[to].focus();
  };
  const onOver = (e: Event): void => {
    const b = (e.target as Element).closest?.<HTMLElement>('.go:not(:disabled)');
    if (b && b !== document.activeElement) b.focus({ preventScroll: true });
  };
  let quiet = false;
  const onFocus = (): void => { if (!quiet) sound('menu_move'); };
  const onClick = (e: Event): void => {
    const b = (e.target as Element).closest?.('button.go');
    if (b) sound(b.classList.contains('back') ? 'menu_back' : 'menu_select');
  };
  window.addEventListener('keydown', onKey);
  el.addEventListener('pointerover', onOver);
  el.addEventListener('focusin', onFocus);
  el.addEventListener('click', onClick, true);

  const silently = (f: () => void): void => { quiet = true; f(); quiet = false; };
  return {
    push(s) { stack.push(s); silently(draw); },
    pop() { silently(pop); },
    show(s) {
      while (stack.length) stack.pop().close?.();
      if (s) stack.push(s);
      silently(draw);
    },
    get open() { return stack.length > 0; },
    remove() { while (stack.length) stack.pop().close?.(); window.removeEventListener('keydown', onKey); el.remove(); },
  };
}

/** The button every menu uses. */
export function button(label: string, act: () => void, cls = ''): HTMLButtonElement {
  const b = h('button', h('span', label));
  b.className = `go btn slab ${cls}`;
  b.type = 'button';
  b.addEventListener('click', act);
  return b;
}
export const heading = (title: string, line = ''): HTMLElement => h('header.head', h('h2', title), line && h('p', line));
