// What you just did, in one word slapped across the top of the picture, and the
// health that flies to you from a glory kill.
import type { Vec } from '../../game/core/vec';
import { h, live, play } from '../dom';
import { icon } from '../icons';
import type { HudData } from './data';
import { toScreen, type Spot, type ViewMatrix } from './marks';

export interface Call { id: string; word: string; count: number | null; size: 1 | 2 | 3 | 4; rip: boolean }

/** Seconds a word stays up, by its size. */
const STAYS = [0, 0.9, 1.1, 1.4, 1.8] as const;
/** A smaller word waits this long, in seconds, before it may take the place of a bigger one. */
const HOLDS = 0.8;
const CROSSES = 4, FLIGHTS = 3;
/** Where the health box has its cross. */
const HOME = 'translate(3.7rem, calc(100vh - 3.9rem))';

/** Half the height of the biggest word, how far right one reaches, and where it may stand, best place first: in shares of the screen. */
const WORD = { h: 0.085, w: 0.36, at: [0.34, 0.45, 0.23] };
/** Whether neither a plate, a marker nor the bar of a boss is there. */
const free = ({ titans, markers, boss }: HudData, y: number): boolean =>
  !(boss && y < 0.3) && !titans.some((t) => !t.roof && !t.star && t.x - (t.faced ? 0.16 : 0.07) < WORD.w && y + WORD.h > t.y - (!t.faced ? 0.04 : t.doom === null ? 0.12 : 0.16) && y - WORD.h < t.y)
  && !markers.some((m) => m.x < WORD.w && y + WORD.h > m.y - 0.04 && y - WORD.h < m.y + 0.07);

export function callouts() {
  const word = live(h('span')), count = live(h('i.callout-count')), slab = h('strong.callout-in', word.el, count.el);
  const words = live(h('div.callout.off', slab)), el = h('div.callouts', words.el);
  const flights = Array.from({ length: FLIGHTS }, () => Array.from({ length: CROSSES }, () => icon('heal', 'gift'))), sum = h('b.gift-sum');
  el.append(...flights.flat(), sum);
  const spot: Spot = { x: 0, y: 0, edge: false, angle: 0 };
  let now: Call | null = null, since = 0, next = 0, total = 0, addedAt = -1e9, down: number = WORD.at[0];
  return {
    el,
    /** While a word is up it makes way for whatever comes to stand where it is. */
    update(d: HudData): void {
      if (!now || performance.now() / 1000 - since > STAYS[now.size] || free(d, down)) return;
      down = WORD.at.find((y) => free(d, y)) ?? down;
      words.set('--at', `${down * 100}%`);
    },
    call(c: Call): void {
      const at = performance.now() / 1000, up = now !== null && at - since < STAYS[now.size], again = up && now.id === c.id;
      if (up && !again && c.size < now.size && at - since < HOLDS) return;
      now = c;
      since = at;
      word.text(c.word);
      count.show(c.count !== null).text(c.count === null ? '' : `×${c.count}`);
      if (!again) words.set('--at', `${(down = WORD.at[0]) * 100}%`);
      words.show(true).flag('rip', c.rip).set('--size', 0.5 + c.size * 0.17);
      const ms = STAYS[c.size] * 1000, slam = 130 / ms, lean = c.size > 2 ? -5 : -3;
      play(slab, [
        // Counting up only bumps the word; a new one comes down like a stamp.
        { transform: again ? 'scale(1.25)' : `scale(${1.4 + c.size * 0.2}) rotate(${lean * 3}deg)`, opacity: again ? 1 : 0 },
        { transform: `scale(.94) rotate(${lean}deg)`, opacity: 1, offset: slam },
        { transform: `scale(1) rotate(${lean}deg)`, opacity: 1, offset: slam * 1.8 },
        { transform: `scale(1) rotate(${lean}deg)`, opacity: 1, offset: 0.84 },
        { transform: `scale(.9, .3) rotate(${lean}deg)`, opacity: 0 },
      ], ms, 'linear');
    },
    /** Crosses burst out of each fallen enemy and rush into the health box, which says what they were worth together. */
    gifts(list: readonly { at: Vec; amount: number }[], view: ViewMatrix, aspect: number): void {
      if (!list.length) return;
      for (const { at } of list.slice(-FLIGHTS)) {
        toScreen(view, { x: at.x, y: at.y + 1.2, z: at.z }, aspect, spot);
        const x = spot.x * 100, y = spot.y * 100;
        flights[(next = (next + 1) % FLIGHTS)].forEach((c, i) => {
          const a = (i / CROSSES) * Math.PI * 2 + 0.6, out = `translate(${x + Math.cos(a) * 5}vw, ${y + Math.sin(a) * 8}vh)`;
          play(c, [
            { transform: `translate(${x}vw, ${y}vh) scale(.6)`, opacity: 1, easing: 'cubic-bezier(0, .7, .4, 1)' },
            { transform: `${out} scale(1.5)`, opacity: 1, offset: 0.26, easing: 'cubic-bezier(.6, 0, .9, .6)' },
            { transform: `${HOME} scale(.8)`, opacity: 1, offset: 0.98 },
            { transform: `${HOME} scale(.8)`, opacity: 0 },
          ], 460 + i * 50, 'linear');
        });
      }
      const now = performance.now();
      total = (now - addedAt < 600 ? total : 0) + list.reduce((n, g) => n + g.amount, 0);
      addedAt = now;
      sum.textContent = `+${Math.ceil(total)}`;
      play(sum, [
        { transform: 'none', opacity: 0 }, { transform: 'none', opacity: 0, offset: 0.38 },
        { transform: 'scale(1.6)', opacity: 1, offset: 0.42 }, { transform: 'none', opacity: 1, offset: 0.52 },
        { transform: 'none', opacity: 1, offset: 0.88 }, { transform: 'translateY(-1rem)', opacity: 0 },
      ], 1200, 'linear');
    },
  };
}
