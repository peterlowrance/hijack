// Between the title and the first fight: which gun, which small helps, how hard.
import { art } from '../art';
import { h } from '../dom';
import { button, heading, type Screen } from './stack';

export interface SetupData {
  guns: { id: string; name: string; text: string }[];
  gun: string;
  boosts: { id: string; name: string; text: string; how: string; open: boolean }[];
  /** Ids already picked, and how many may be. */
  picked: string[]; slots: number;
  /** Every mode there is. The ones past `opened` are locked. */
  modes: { name: string; text: string }[];
  opened: number; mode: number;
  /** Name of a boss part won last time, bolted on from the start. */
  trophy: string | null;
  onStart(choice: { gun: string; boosts: string[]; mode: number }): void;
  onBack(): void;
}

export function setupScreen(d: SetupData): Screen {
  let gun = d.gun, mode = d.mode, boosts = d.picked.slice();
  const start = button('Start run', () => d.onStart({ gun, boosts, mode }), 'first big');
  const paint: (() => void)[] = [];
  const redraw = (): void => paint.forEach((p) => p());

  const guns = d.guns.map((g) => {
    const b = h('button.go.pick.pick-gun', h('img'), h('strong', g.name), h('p', g.text));
    b.querySelector('img').src = art(g.id) ?? '';
    b.addEventListener('click', () => { gun = g.id; redraw(); });
    paint.push(() => b.classList.toggle('on', gun === g.id));
    return b;
  });
  const helps = d.boosts.map((x) => {
    const b = h('button.go.pick', h('strong', x.name), h('p', x.open ? x.text : `Locked. ${x.how}`));
    b.disabled = !x.open;
    // Picking one too many swaps out the oldest, so there is never a dead click.
    b.addEventListener('click', () => { boosts = boosts.includes(x.id) ? boosts.filter((i) => i !== x.id) : [...boosts, x.id].slice(-d.slots); redraw(); });
    paint.push(() => b.classList.toggle('on', boosts.includes(x.id)));
    return b;
  });
  const about = h('p.mode-text');
  const modes = d.modes.map((m, i) => {
    const b = h('button.go.step', String(i + 1));
    b.title = m.name;
    b.disabled = i > d.opened;
    b.addEventListener('click', () => { mode = i; redraw(); });
    paint.push(() => { b.classList.toggle('on', i === mode); b.classList.toggle('under', i < mode); });
    return b;
  });
  paint.push(() => {
    about.replaceChildren(h('strong', d.modes[mode].name), ` ${d.modes[mode].text}`,
      mode > 1 ? ' Keeps the rules of the levels before it.' : '', d.opened + 1 < d.modes.length ? h('em', ` Win on level ${d.opened + 1} to open level ${d.opened + 2}.`) : '');
  });
  const el = h('section.screen.sheet.setup', heading('Before you go'),
    h('div.setup-cols',
      h('div', h('h3', 'Your first gun'), h('div.pick-guns', ...guns)),
      h('div', h('h3', `Bring up to ${d.slots} extras`), h('div.picks', ...helps),
        h('h3', 'Difficulty'), h('div.steps', ...modes), about,
        d.trophy && h('p.trophy', `Your ${d.trophy} from the last win is bolted on for this run.`))),
    h('footer.foot', button('Back', d.onBack, 'back'), start));
  redraw();
  return { el, back: d.onBack };
}
