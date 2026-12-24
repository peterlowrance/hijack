// Words over the game: the key to press now, what the crew says, big shouts,
// and signs that float over doors and boss parts.
import type { Vec } from '../../game/core/vec';
import { art } from '../art';
import { h, live, play, type Live } from '../dom';
import { icon } from '../icons';
import { keyCap } from '../keycap';
import { CREW, ELEMENT, type CrewId, type Face } from '../look';
import type { HudData, Look } from './data';
import { GLASS, hang, Labels, OPEN, type Room, type Spot } from './marks';
import type { Widget } from './pilot';

export function promptWidget(): Widget {
  const lead = live(h('b.prompt-lead')), hold = live(h('span.prompt-hold', 'Hold')), caps = live(h('span.prompt-keys')), text = live(h('span.prompt-text'));
  const el = h('div.prompt.slab.cut-a', lead.el, hold.el, caps.el, text.el, h('i')), root = live(el);
  let shown = '';
  return {
    el,
    update(d, keys) {
      const l = d.lesson;
      root.show(!!l);
      if (!l) { shown = ''; return; }
      const now = l.id + l.keys.map((k) => keys[k]).join();
      if (shown !== now) {
        shown = now;
        caps.el.replaceChildren(...l.keys.map((k) => keyCap(keys[k])));
        caps.el.classList.toggle('four', l.keys.length === 4);
        play(el, [{ transform: 'translateY(1.2rem) scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200);
      }
      caps.show(l.keys.length > 0);
      lead.show(l.lead !== '').text(l.lead);
      hold.show(l.hold);
      text.text(l.text);
      root.flag('rip', l.rip).flag('danger', l.danger).flag('holding', l.progress !== null).amount('--v', l.progress ?? 0);
    },
  };
}

export interface CrewLine {
  who: CrewId; text: string;
  /** How long to keep it up: the length of the clip. */
  seconds: number;
}

export function subtitles() {
  const face = h('img.sub-face'), name = h('b.sub-name'), text = h('span.sub-text');
  const el = h('div.sub.off', h('span.sub-frame', face), h('div.sub-words.slab.cut-b', name, text));
  face.alt = '';
  let timer = 0;
  const hush = (): void => { clearTimeout(timer); el.classList.add('off'); };
  return {
    el, hush,
    say(line: CrewLine): void {
      const crew = CREW[line.who];
      clearTimeout(timer);
      face.src = art(line.who);
      name.textContent = crew.name;
      text.textContent = line.text;
      el.style.setProperty('--tint', ELEMENT[crew.element].colour);
      el.classList.remove('off');
      play(el, [{ transform: 'translateY(1rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], 160, 'ease-out');
      timer = window.setTimeout(hush, line.seconds * 1000);
    },
  };
}

/** Letters that still fit across the middle in the biggest print. */
const LONG = 17;
/** One big line across the screen: a cleared arena, a boss that is down. A new place is named in the corner, so that you can see it. */
export function shouts() {
  const big = h('strong.shout-big'), small = h('span.shout-small'), el = h('div.shout.off', h('div.shout-in', big, small));
  let timer = 0;
  const now = {
    el,
    /** Something stands across the middle of the view, and it is about an elite titan. */
    big: false, gold: false,
    shout(title: string, line = '', seconds = line ? 2.4 : 1.5, corner = false, gold = false, rip = false): void {
      clearTimeout(timer);
      now.big = !corner; now.gold = gold;
      el.classList.toggle('corner', corner);
      el.classList.toggle('gold', gold);
      el.classList.toggle('rip', rip);
      // A whole sentence is printed smaller and higher up: the fight goes on behind it.
      el.classList.toggle('long', title.length > LONG);
      big.textContent = title;
      small.textContent = line;
      small.classList.toggle('off', !line);
      el.classList.remove('off');
      play(el.firstElementChild, [{ transform: 'translateX(-4rem) scale(1.3)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, 'cubic-bezier(.2,1.3,.4,1)');
      timer = window.setTimeout(() => { el.classList.add('off'); now.big = now.gold = false; }, seconds * 1000);
    },
  };
  return now;
}

/** A sign hanging in the world, over a door or a glowing boss part. */
export interface Sign {
  id: string; at: Vec;
  face: Face;
  title: string; text: string;
  /** Small word above the title, such as "Elite titan". */
  tag: string | null;
}
/** How near the middle of the view a sign has to be to open, in shares of the screen, how far off it may drift before it shuts, and how much nearer another has to be to take over. */
const READ = { open: 0.17, shut: 0.24, over: 0.05 };
/** Where a sign's icon may hang. Its card stands on top of it, so that what it is about, the crosshair and the prompt stay free. */
const HANGS: Room = { ...OPEN, top: 0.02, bottom: 0.41 }, HANGS_IN_TITAN: Room = { ...GLASS, top: 0.05, bottom: 0.41 };
/** Where the icons wait while something is shouted. */
const SHOUTED = 0.44;
/** In rem: half an icon with its rim, how far two of them stay apart, from the middle of an icon to its card or name, a line of names, and how many of those there are. */
const ICON = { half: 1.9, apart: 4.2, words: 2.1, line: 2.4, lines: 3 };
/** A card reaches this far from the middle of the view at most, in shares of the screen, and less far with the chain on the right. */
const CARDS = { left: 0.015, right: 0.985, chain: 0.79 };
/** A stunned titan this near, in shares of the screen, needs the place for its bars and its mark. */
const TITAN = 0.3;

/**
 * Signs in the world: a symbol and a name, and for the one you look at the rest of it, right underneath.
 * Nothing you are reading moves, changes or goes away while you keep looking at it.
 * What it says stands over its icon; the names of the others hang under theirs, each on a line of its own if they come close.
 */
export function signs() {
  const el = h('div.signs');
  interface Hung { id: string; root: Live; card: HTMLElement; at: Vec; spot: Spot; /** In rem: the open card, and half the name alone. */ high: number; wide: number; half: number }
  let list: readonly Sign[] = [], made: Hung[] = [], reading = -1;
  const words = new Labels();
  /** Once, when they are first on the page: how big a card gets depends on its text. */
  const measure = (): void => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    for (const m of made) {
      m.half = m.card.offsetWidth / rem / 2;
      m.root.flag('near', true);
      m.high = m.card.offsetHeight / rem; m.wide = m.card.offsetWidth / rem / 2;
      m.root.flag('near', false);
    }
  };
  return {
    el,
    /** The full set each time; pass an empty list to take them all down. */
    set(next: readonly Sign[]): void {
      if (next.length === list.length && next.every((s, i) => s.id === list[i].id)) return;
      list = next;
      reading = -1;
      made = next.map(({ id, at, face, title, text, tag }) => {
        const card = h('div.sign-card', h('strong', title), h('div.sign-more', tag && h('em', tag), h('p', text)));
        const root = live(h('div.sign', h('span.sign-icon', ...face.icons.map((i) => icon(i))), card));
        root.el.style.setProperty('--tint', face.colours[0]);
        return { id, root, card, at, spot: { x: 0, y: 0, edge: false, angle: 0 }, high: 0, wide: 0, half: 0 };
      });
      el.replaceChildren(...made.map((m) => m.root.el));
    },
    /** `wait`: something is being shouted. Until that has been read there are only the icons, under it. */
    place({ view, aspect }: Pick<Look, 'view' | 'aspect'>, d: HudData, wait: boolean): void {
      if (!made.length) return;
      if (!made[0].high) measure();
      // One rem across and down, in shares of the screen, as in the style sheet.
      const rx = Math.min(1 / 80, 1 / 45 / aspect), ry = rx * aspect, room = d.place === 'titan' ? HANGS_IN_TITAN : HANGS;
      const off = (i: number): number => (made[i].spot.edge || crowded(made[i].spot, d) ? Infinity : Math.abs(made[i].spot.x - 0.5));
      let best = -1, wanted = -1;
      made.forEach((m, i) => {
        hang(view, m.at, m.spot, room);
        // Always with room for its card, so that it does not move when that opens.
        m.spot.y = Math.max(m.spot.y, wait ? SHOUTED : room.top + (m.high + ICON.words) * ry);
        if (!wait && off(i) < (best < 0 ? READ.open : off(best))) best = i;
        if (m.id === `part${d.reach}`) wanted = i;
      });
      if (!wait && reading >= 0 && off(reading) < READ.shut && (best < 0 || off(best) > off(reading) - READ.over)) best = reading;
      // What E takes now is the one to read about.
      if (!wait && wanted >= 0) best = wanted;
      reading = best;
      words.clear();
      const open = made[best], right = d.chain ? CARDS.chain : CARDS.right;
      let middle = 0;
      if (open) {
        const { spot, wide, high } = open;
        middle = Math.min(right - wide * rx, Math.max(CARDS.left + wide * rx, spot.x));
        words.take(middle, spot.y - (ICON.words + high / 2) * ry, wide * rx, (high / 2) * ry);
        // An icon that would be behind the card moves down beside the open one.
        for (const { spot: s } of made) if (s !== spot && Math.abs(s.x - middle) < (wide + ICON.half) * rx) s.y = Math.max(s.y, spot.y);
      }
      // More than once, because one that steps aside may end up on the next.
      for (let n = 0; n < 8; n++) for (let i = 0; i < made.length; i++) for (let j = i + 1; j < made.length; j++) part(made[i].spot, made[j].spot, i === best ? 0 : j === best ? 1 : 0.5, rx, ry, room);
      for (const { spot } of made) words.take(spot.x, spot.y, ICON.half * rx, ICON.half * ry);
      // No name over the crosshair.
      words.take(0.5, 0.5, 1.5 * rx, 1.5 * ry);
      made.forEach(({ root, spot, half }, i) => {
        let line = 0, small = i !== best && (wait || spot.edge || crowded(spot, d));
        if (i !== best && !small) {
          while (line < ICON.lines && !words.take(spot.x, spot.y + (ICON.words + (line + 0.5) * ICON.line) * ry, half * rx, (ICON.line / 2) * ry)) line++;
          small = line === ICON.lines;
        }
        root.show(!onPlate(spot, d)).at(spot.x, spot.y).flag('small', small).flag('near', i === best).set('--line', line);
        if (i === best) root.set('--aside', `${Math.round(((middle - spot.x) / rx) * 10) / 10}rem`);
      });
    },
  };
}
/** Whether a titan that can be taken stands beside a sign: then that is what to look at. */
function crowded({ x }: Spot, { markers, titans }: HudData): boolean {
  for (const m of markers) if (m.kind === 'steal' && !m.edge && Math.abs(m.x - x) < TITAN) return true;
  for (const t of titans) if (t.kneel !== null && !t.roof && Math.abs(t.x - x) < TITAN) return true;
  return false;
}
/** Whether an icon would lie on the plate of a titan. */
function onPlate({ x, y }: Spot, { titans }: HudData): boolean {
  for (const t of titans) if (t.faced && !t.roof && Math.abs(t.x - x) < 0.15 && y > t.y - 0.18 && y < t.y + 0.11) return true;
  return false;
}
/** Two icons on top of each other step aside. `share`: how much of that the first one does. */
function part(a: Spot, b: Spot, share: number, rx: number, ry: number, { left, right }: Room): void {
  const gap = ICON.apart * rx - Math.abs(b.x - a.x);
  if (gap <= 0 || Math.abs(b.y - a.y) >= ICON.apart * ry) return;
  const way = b.x < a.x ? -1 : 1;
  a.x = Math.min(right, Math.max(left, a.x - way * gap * share)); b.x = Math.min(right, Math.max(left, b.x + way * gap * (1 - share)));
}
