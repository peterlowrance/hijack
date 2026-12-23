// Every symbol in the interface, drawn on a 48 by 48 square. One shape means
// one thing everywhere: on doors, cards, the HUD and in menus.

const SHAPES = {
  // Elements: zigzags, licks, shards, a ring, speed lines.
  shock: 'M20 1 39 1 28 18 38 18 11 47 18 27 8 27Z',
  fire: 'M23 1 31 13 35 7 43 23 41 37 32 47 15 47 7 38 5 25 12 13 16 21ZM24 25 17 35 20 43 28 43 31 34Z',
  frost: 'M24 0 32 17 28 47 20 47 16 17ZM9 13 14 26 16 46 8 43 3 27ZM40 11 45 27 40 43 32 46 34 25Z',
  magnet: 'M20 45A21 21 0 1 1 28 45L28 35.3A12 12 0 1 0 20 35.3Z',
  overdrive: 'M10 5 47 2 45 10ZM1 15 44 12 43 19ZM7 23 42 21 40 33 29 45 9 44 24 40 4 37 22 34 2 30 22 27Z',
  // What sets an upgrade off.
  gun: 'M3 12 42 11 46 16 45 23 25 23 22 29 16 29 13 43 2 43 7 23 3 21Z',
  move: 'M3 7 15 7 27 24 15 41 3 41 14 24ZM23 7 34 7 47 24 34 41 23 41 35 24Z',
  steal: 'M10 43 5 38 27 17 17 12 16 20 1 14 14 1 15 8 39 3 45 9 40 33 47 34 34 47 28 32 36 31 31 21Z',
  titan: 'M11 5 37 5 43 15 43 34 35 45 13 45 5 34 5 15ZM11 17 12 26 36 26 37 17ZM17 33 17 38 31 38 31 33Z',
  stomp: 'M15 1 33 1 32 17 43 25 43 32 5 32 5 25 16 17ZM2 37 20 37 12 47ZM28 37 46 37 36 47Z',
  eject: 'M24 0 39 17 31 17 30 30 18 30 17 17 9 17ZM5 47 10 34 19 39 24 33 29 39 38 34 43 47 31 42 24 47 17 42Z',
  // Boss parts.
  arm: 'M1 14 14 9 19 15 47 14 47 33 19 32 14 39 1 34ZM34 20 34 28 41 28 41 20Z',
  core: 'M24 1 44 12 44 36 24 47 4 36 4 12ZM24 11 13 17 13 31 24 37 35 31 35 17ZM24 17 30 24 24 31 18 24Z',
  legs: 'M11 1 30 1 35 20 27 33 43 38 45 47 7 47 11 34 20 21Z',
  // Rewards and labels.
  glue: 'M3 14 17 14 14 3 30 3 27 14 40 14 40 24 47 21 47 38 40 35 40 46 3 46Z',
  heal: 'M16 2 32 2 31 17 46 16 46 32 31 31 32 46 16 46 17 31 2 32 2 16 17 17Z',
  gamble: 'M5 6 43 3 45 42 3 45ZM11 12 11 19 18 19 18 12ZM30 11 30 18 37 18 37 11ZM20 21 20 28 27 28 27 21ZM11 30 11 37 18 37 18 30ZM30 30 30 37 37 37 37 30Z',
  boss: 'M10 3 38 3 46 16 42 31 35 34 34 46 14 46 13 34 6 31 2 16ZM11 17 14 27 21 25 20 17ZM28 17 27 25 34 27 37 17ZM24 28 21 34 27 34Z',
  elite: 'M24 1 31 16 47 17 34 28 39 45 24 35 9 45 14 28 1 17 17 16Z',
  lock: 'M11 21 11 12 18 3 30 3 37 12 37 21 43 21 42 46 6 46 5 21ZM18 21 30 21 30 14 27 10 21 10 18 14Z',
  reroll: 'M24 4 38 10 44 3 46 21 28 20 34 14 24 11 14 17 11 25 3 23 8 11ZM24 44 10 38 4 45 2 27 20 28 14 34 24 37 34 31 37 23 45 25 40 37Z',
  arrow: 'M24 1 47 25 33 25 34 47 14 47 15 25 1 25Z',
  tick: 'M3 24 12 17 20 28 37 5 46 11 22 44 17 44Z',
  // Markers in the world.
  hatch: 'M13 2 35 2 46 20 38 46 10 46 2 20ZM17 10 11 21 16 38 32 38 37 21 31 10Z',
  blast: 'M24 0 28 14 40 5 35 18 48 21 36 27 43 40 30 34 26 48 21 35 8 42 14 29 0 26 13 20 7 7 20 14Z',
  warn: 'M24 1 47 45 1 45ZM20 15 22 31 26 31 28 15ZM21 34 21 40 27 40 27 34Z',
  rocket: 'M24 0 33 12 32 31 41 43 30 40 24 48 18 40 7 43 16 31 15 12Z',
  sniper: 'M21 0 27 0 27 9 21 9ZM21 39 27 39 27 48 21 48ZM0 21 9 21 9 27 0 27ZM39 21 48 21 48 27 39 27ZM24 7A17 17 0 1 0 24.01 7ZM24 14A10 10 0 1 1 23.99 14ZM20 20 28 20 28 28 20 28Z',
  wrench: 'M34 2 27 9 28 19 38 20 45 13 47 24 39 32 30 31 14 47 2 46 1 34 17 18 16 9 24 1Z',
  harpoon: 'M24 0 39 19 29 15 29 26 38 36 28 32 28 48 20 48 20 32 10 36 19 26 19 15 9 19Z',
  drone: 'M1 9 20 14 24 7 28 14 47 9 40 20 32 22 30 34 24 43 18 34 16 22 8 20Z',
  // Two tanks and what comes out of them.
  jetpack: 'M6 7 13 1 20 7 20 27 6 27ZM28 7 35 1 42 7 42 27 28 27ZM20 11 28 11 28 18 20 18ZM8 30 18 30 21 38 13 48 5 38ZM30 30 40 30 43 38 35 48 27 38Z',
} as const;
export type IconName = keyof typeof SHAPES;
export const ICONS = Object.keys(SHAPES) as IconName[];

const NS = 'http://www.w3.org/2000/svg';
const make = (tag: string, attrs: Record<string, string>): SVGElement => {
  const el = document.createElementNS(NS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
};

/** The symbol in the current text colour. `plate` prints it once more behind itself, slightly off, in `--plate`. */
export function icon(name: IconName, cls = '', plate = false): SVGSVGElement {
  const svg = make('svg', { viewBox: '-1 -1 52 52', class: `icon ${cls}`, 'aria-hidden': 'true' }) as SVGSVGElement;
  if (plate) svg.append(make('path', { d: SHAPES[name], 'fill-rule': 'evenodd', class: 'plate', transform: 'translate(3 2.6)' }));
  svg.append(make('path', { d: SHAPES[name], 'fill-rule': 'evenodd', fill: 'currentColor' }));
  return svg;
}
/** Changes the shape an existing icon shows. */
export function setIcon(svg: SVGSVGElement, name: IconName): void {
  for (const p of svg.children) p.setAttribute('d', SHAPES[name]);
}

/** A mouse with one part filled in, because "Mouse 1" means nothing to most people. */
export function mouseIcon(part: 'left' | 'right' | 'middle' | 'wheel'): SVGSVGElement {
  const svg = make('svg', { viewBox: '0 0 40 52', class: 'icon mouse', 'aria-hidden': 'true' }) as SVGSVGElement;
  svg.append(make('path', { d: 'M9 2 31 2 38 10 38 40 30 50 10 50 2 40 2 10Z', class: 'mouse-body' }));
  if (part === 'left') svg.append(make('path', { d: 'M10 5 18 5 18 23 5 23 5 11Z', class: 'mouse-lit' }));
  if (part === 'right') svg.append(make('path', { d: 'M22 5 30 5 35 11 35 23 22 23Z', class: 'mouse-lit' }));
  const wheel = part === 'wheel' || part === 'middle';
  svg.append(make('path', { d: wheel ? 'M14 8 26 8 26 26 14 26Z' : 'M18 9 22 9 22 19 18 19Z', class: wheel ? 'mouse-lit' : 'mouse-line' }));
  if (part === 'wheel') svg.append(make('path', { d: 'M20 29 27 36 20 43 13 36Z', class: 'mouse-line' }));
  return svg;
}
