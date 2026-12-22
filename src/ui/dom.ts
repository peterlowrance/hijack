// The few DOM helpers everything in src/ui uses.

type Child = Node | string | number | null | false | undefined;

/** `h('p.big.red', 'text')` makes an element with those classes. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K | `${K}.${string}`, ...children: Child[]): HTMLElementTagNameMap[K] {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name) as HTMLElementTagNameMap[K];
  if (classes.length) el.className = classes.join(' ');
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(typeof c === 'number' ? String(c) : c);
  return el;
}

/** What `Live` needs from an element. Small, so tests can count writes without a browser. */
export interface Target {
  textContent: string | null;
  classList: { toggle(name: string, on: boolean): unknown };
  style: { setProperty(name: string, value: string): void };
}

/**
 * An element that remembers what it last showed. Call these every frame; the
 * page is only touched when the value is a new one.
 */
export class Live<T extends Target = HTMLElement | SVGElement> {
  private readonly last = new Map<string, string | number | boolean>();
  constructor(readonly el: T) {}

  private isNew(key: string, value: string | number | boolean): boolean {
    if (this.last.get(key) === value) return false;
    this.last.set(key, value);
    return true;
  }
  text(value: string | number): this {
    if (this.isNew('text', value)) this.el.textContent = String(value);
    return this;
  }
  flag(name: string, on: boolean): this {
    if (this.isNew(`.${name}`, on)) this.el.classList.toggle(name, on);
    return this;
  }
  show(on: boolean): this {
    return this.flag('off', !on);
  }
  set(property: string, value: string | number): this {
    if (this.isNew(property, value)) this.el.style.setProperty(property, String(value));
    return this;
  }
  /** A 0..1 amount for bars, in steps too small to see. */
  amount(property: string, value: number): this {
    return this.set(property, Math.round(Math.min(1, Math.max(0, value)) * 200) / 200);
  }
  /** Moves it to a point on screen, in tenths of a percent of the screen. */
  at(x: number, y: number): this {
    const px = Math.round(x * 1000) / 10, py = Math.round(y * 1000) / 10;
    if (this.isNew('at', px * 10000 + py)) this.el.style.setProperty('translate', `${px}vw ${py}vh`);
    return this;
  }
}
export const live = <E extends HTMLElement | SVGElement>(el: E): Live<E> => new Live(el);

/** Plays a short animation from the start, replacing one still running. */
export function play(el: Element, frames: Keyframe[], ms: number, easing = 'cubic-bezier(.2,1.6,.4,1)'): void {
  for (const a of el.getAnimations()) if (a.id === 'play') a.cancel();
  el.animate(frames, { duration: ms, easing, id: 'play' });
}
