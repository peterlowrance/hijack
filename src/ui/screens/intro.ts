// What it is all about, in five pictures, the first time somebody presses Play. The crew
// reads it out. A click goes on to the next picture, and Skip or Escape straight to the game.
import { art } from '../art';
import { h, play } from '../dom';
import { CREW, ELEMENT, type CrewId } from '../look';
import { button, type Screen } from './stack';

export interface IntroData {
  /** The hook, in order: one line for the first two pictures, then one each. It ends on foot, as the game begins. */
  lines: readonly { speaker: CrewId; text: string }[];
  /** Says line `n` and returns how many seconds that takes. */
  say(n: number): number;
  /** Exactly once, however it ends. */
  onDone(): void;
}

/** Which line each picture belongs to. */
const PANELS = [{ id: 'intro-turn', line: 0 }, { id: 'intro-note', line: 0 }, { id: 'intro-walk', line: 1 }, { id: 'intro-climb', line: 2 }, { id: 'intro-thrown', line: 3 }] as const;
/** Seconds a picture stays after its words, and the least it gets. */
const BREATH = 0.5, LEAST = 1.8;

export function introScreen(d: IntroData): Screen {
  const picture = h('div.intro-picture'), name = h('b'), words = h('p'), said = h('div.intro-words.slab.cut-b', name, words);
  const el = h('section.screen.intro', picture, said, h('footer.intro-foot', button('Skip', () => finish(), 'first')));
  let at = -1, timer = 0, over = false, spare = 0;
  // Fetched at once, so that none of them comes in late.
  const pictures = PANELS.map(({ id }) => { const img = h('img'); img.alt = ''; img.src = art(id) ?? ''; return img; });

  const finish = (): void => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    d.onDone();
  };
  const next = (): void => {
    clearTimeout(timer);
    if (++at >= PANELS.length) { finish(); return; }
    const { line } = PANELS[at], fresh = !at || PANELS[at - 1].line !== line, shared = PANELS.filter((p) => p.line === line).length;
    picture.replaceChildren(pictures[at]);
    play(pictures[at], [{ transform: 'scale(1.12) rotate(-0.6deg)', opacity: 0.2 }, { transform: 'scale(1.05)', opacity: 1, offset: 0.06 }, { transform: 'none', opacity: 1 }], 6000, 'ease-out');
    if (fresh) {
      const { speaker, text } = d.lines[line], crew = CREW[speaker];
      name.textContent = crew.name;
      words.textContent = text;
      said.style.setProperty('--tint', ELEMENT[crew.element].colour);
      play(said, [{ transform: 'translateY(1.5rem)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, 'ease-out');
      spare = (d.say(line) + BREATH) / shared;
    }
    timer = window.setTimeout(next, Math.max(LEAST, spare) * 1000);
  };
  picture.addEventListener('click', next);
  next();
  return { el, back: finish, close: () => clearTimeout(timer) };
}
