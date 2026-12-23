// Words over the game: the key to press now, what the crew says, big shouts,
// and signs that float over doors and boss parts.
import type { Vec } from '../../game/core/vec';
import { art } from '../art';
import { h, live, play, type Live } from '../dom';
import { icon } from '../icons';
import { keyCap } from '../keycap';
import { CREW, ELEMENT, type CrewId, type Face } from '../look';
import { GLASS, hang, OPEN, type Room, type Spot, type ViewMatrix } from './marks';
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
  return {
    el,
    shout(title: string, line = '', seconds = 2.4, corner = false, gold = false): void {
      clearTimeout(timer);
      el.classList.toggle('corner', corner);
      el.classList.toggle('gold', gold);
      // A whole sentence is printed smaller and higher up: the fight goes on behind it.
      el.classList.toggle('long', title.length > LONG);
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
/** How near the middle of the view a sign has to be to open, in shares of the screen, how far off it may drift before it shuts, and how much nearer another has to be to take over. */
const READ = { open: 0.17, shut: 0.24, over: 0.05 };
/** Two signs closer than this would print their names over each other. */
const APART = 0.19;
/** Room for a sign: its text hangs below it, and has to end above the prompt. */
const HANGS: Room = { ...OPEN, bottom: 0.4 }, HANGS_IN_TITAN: Room = { ...GLASS, bottom: 0.36 };

/**
 * Signs in the world: a symbol and a name, and for the one you look at the rest of it, right underneath.
 * Nothing you are reading moves, changes or goes away while you keep looking at it.
 */
export function signs() {
  const el = h('div.signs');
  let list: readonly Sign[] = [], made: { root: Live; at: Vec; spot: Spot }[] = [], reading = -1;
  return {
    el,
    /** The full set each time; pass an empty list to take them all down. */
    set(next: readonly Sign[]): void {
      if (next.length === list.length && next.every((s, i) => s.id === list[i].id)) return;
      list = next;
      reading = -1;
      made = next.map(({ at, face, title, text, tag }) => {
        const root = live(h('div.sign', h('span.sign-icon', ...face.icons.map((i) => icon(i))),
          h('div.sign-card', h('strong', title), h('div.sign-more', tag && h('em', tag), h('p', text)))));
        root.el.style.setProperty('--tint', face.colours[0]);
        return { root, at, spot: { x: 0, y: 0, edge: false, angle: 0 } };
      });
      el.replaceChildren(...made.map((m) => m.root.el));
    },
    place(view: ViewMatrix, inTitan: boolean): void {
      const off = (i: number): number => (made[i].spot.edge ? Infinity : Math.abs(made[i].spot.x - 0.5));
      let best = -1;
      for (let i = 0; i < made.length; i++) {
        hang(view, made[i].at, made[i].spot, inTitan ? HANGS_IN_TITAN : HANGS);
        if (off(i) < (best < 0 ? READ.open : off(best))) best = i;
      }
      if (reading >= 0 && off(reading) < READ.shut && (best < 0 || off(best) > off(reading) - READ.over)) best = reading;
      reading = best;
      made.forEach(({ root, spot }, i) => {
        const hidden = spot.edge || (best >= 0 && i !== best && Math.abs(spot.x - made[best].spot.x) < APART);
        root.at(spot.x, spot.y).flag('small', hidden).flag('near', i === best);
      });
    },
  };
}
