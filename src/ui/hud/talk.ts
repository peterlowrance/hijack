// Words over the game: the key to press now, what the crew says, big shouts,
// and signs that float over doors and boss parts.
import type { Vec } from '../../game/core/vec';
import { art } from '../art';
import { h, live, play, type Live } from '../dom';
import { icon } from '../icons';
import { keyCap } from '../keycap';
import { CREW, ELEMENT, type CrewId, type Face } from '../look';
import { GLASS, OPEN, toScreen, type Spot, type ViewMatrix } from './marks';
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

/** One big line across the screen: a cleared arena, a boss that is down. A new place is named in the corner, so that you can see it. */
export function shouts() {
  const big = h('strong.shout-big'), small = h('span.shout-small'), el = h('div.shout.off', h('div.shout-in', big, small));
  let timer = 0;
  return {
    el,
    shout(title: string, line = '', seconds = 2.4, corner = false): void {
      clearTimeout(timer);
      el.classList.toggle('corner', corner);
      big.textContent = title;
      small.textContent = line;
      small.classList.toggle('off', !line);
      el.classList.remove('off');
      play(el.firstElementChild, [{ transform: 'translateX(-4rem) scale(1.3)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, 'cubic-bezier(.2,1.3,.4,1)');
      timer = window.setTimeout(() => el.classList.add('off'), seconds * 1000);
    },
  };
}

/** A sign hanging in the world, over a door or a glowing boss part. */
export interface Sign {
  id: string; at: Vec;
  face: Face;
  title: string; text: string;
  /** Small word above the title, such as "Elite titan". */
  tag: string | null;
}
export function signs() {
  const field = h('div.signs'), text = live(h('p')), tag = live(h('em')), title = live(h('strong'));
  const board = live(h('div.sign-board.slab.cut-a', h('div', tag.el, title.el), text.el));
  const el = h('div.signs', field, board.el);
  let list: readonly Sign[] = [], made: { root: Live; sign: Sign }[] = [];
  const spot: Spot = { x: 0, y: 0, edge: false, angle: 0 }, where: Spot[] = [];
  board.show(false);
  return {
    el,
    /** The full set each time; pass an empty list to take them all down. */
    set(next: readonly Sign[]): void {
      if (next.length === list.length && next.every((s, i) => s.id === list[i].id)) return;
      list = next;
      made = next.map((sign) => {
        const root = live(h('div.sign', h('span.sign-icon', ...sign.face.icons.map((i) => icon(i))), h('strong.sign-name', sign.title)));
        root.el.style.setProperty('--tint', sign.face.colours[0]);
        return { root, sign };
      });
      field.replaceChildren(...made.map((m) => m.root.el));
    },
    /** Returns whether one of them is being read out. */
    place(view: ViewMatrix, aspect: number, inTitan: boolean): boolean {
      // Whichever is nearest the middle of the view, left to right, gets read out.
      let best = -1, near = 0.2;
      made.forEach((m, i) => {
        const s = (where[i] ??= { ...spot });
        toScreen(view, m.sign.at, aspect, s, inTitan ? GLASS : OPEN);
        const off = Math.abs(s.x - 0.5);
        // Standing at a door its sign is overhead, off the top of the screen, and still the one you mean.
        if ((!s.edge || Math.abs(s.angle) < 0.7) && off < near) { near = off; best = i; }
      });
      made.forEach((m, i) => m.root.at(where[i].x, where[i].y).flag('edge', where[i].edge).flag('near', i === best));
      const read = made[best]?.sign;
      board.show(!!read);
      if (!read) return false;
      board.set('--tint', read.face.colours[0]);
      tag.show(!!read.tag).text(read.tag ?? '');
      title.text(read.title);
      text.text(read.text);
      return true;
    },
  };
}
