import { h } from '../dom';
import { keyCap } from '../keycap';
import { DEFAULT_KEYS, KEY_ACTIONS, keyName, rebind, refuseKey, type KeyAction, type Settings } from '../settings';
import { button, heading, type Screen } from './stack';

export interface SettingsData {
  settings: Settings;
  /** Called at once with the whole new set after every change, so it can be heard and seen while the menu is open. */
  onChange(s: Settings): void;
  onBack(): void;
}

const percent = (v: number): string => `${Math.round(v * 100)}%`;

export function settingsScreen(d: SettingsData): Screen {
  let s = structuredClone(d.settings);
  const change = (next: Partial<Settings>): void => { s = { ...s, ...next }; d.onChange(s); };

  const slider = (name: string, min: number, max: number, step: number, value: number, show: (v: number) => string, put: (v: number) => void): HTMLElement => {
    const input = h('input.go'), out = h('output', show(value));
    Object.assign(input, { type: 'range', min: String(min), max: String(max), step: String(step), value: String(value), ariaLabel: name });
    const fill = (): void => input.style.setProperty('--v', String((+input.value - min) / (max - min)));
    input.addEventListener('input', () => { fill(); out.textContent = show(+input.value); put(+input.value); });
    fill();
    return h('label.row', h('span', name), input, out);
  };
  const choice = <T>(name: string, options: [T, string][], value: T, put: (v: T) => void): HTMLElement => {
    const all = options.map(([v, label]) => {
      const b = h('button.go.opt', label);
      b.type = 'button';
      b.classList.toggle('on', v === value);
      b.addEventListener('click', () => { all.forEach((o) => o.classList.toggle('on', o === b)); put(v); });
      return b;
    });
    return h('div.row', h('span', name), h('div.opts', ...all));
  };

  const volume = (name: string, bus: keyof Settings['volume']): HTMLElement =>
    slider(name, 0, 1, 0.05, s.volume[bus], percent, (v) => change({ volume: { ...s.volume, [bus]: v } }));

  // ---------- keys ----------
  const note = h('p.keys-note'), rows = new Map<KeyAction, HTMLElement>();
  let waiting: KeyAction | null = null;
  const say = (text: string, bad = false): void => { note.textContent = text; note.classList.toggle('bad', bad); };
  const hint = 'Click a key to change it.';
  const paint = (): void => rows.forEach((b, id) => {
    b.classList.toggle('waiting', id === waiting);
    b.replaceChildren(id === waiting ? h('span.key', 'Press a key') : keyCap(s.keys[id]));
  });
  const nameOf = (id: KeyAction): string => KEY_ACTIONS.find((a) => a.id === id).name;
  const stop = (): void => { waiting = null; paint(); };
  const got = (code: string): void => {
    const no = refuseKey(code), id = waiting;
    if (no) { say(no, true); return; }
    const r = rebind(s.keys, id, code);
    change({ keys: r.keys });
    say(r.swapped ? `${keyName(code)} was "${nameOf(r.swapped)}". That is on ${keyName(r.keys[r.swapped])} now.` : `${nameOf(id)} is on ${keyName(code)} now.`);
    stop();
  };
  // These run before anything else on the page hears the press.
  const onKey = (e: KeyboardEvent): void => {
    if (!waiting) return;
    e.preventDefault(); e.stopPropagation();
    if (e.code === 'Escape') { say(hint); stop(); } else got(e.code);
  };
  const onMouse = (e: MouseEvent): void => {
    if (!waiting) return;
    e.preventDefault(); e.stopPropagation();
    got(`Mouse${e.button}`);
    if (e.button) return;
    // The click that follows this press must not press a button in the menu.
    const eat = (c: Event): void => { c.stopPropagation(); c.preventDefault(); };
    window.addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', eat, true), 400);
  };
  const onWheel = (e: WheelEvent): void => { if (waiting) { e.preventDefault(); e.stopPropagation(); got('Wheel'); } };
  const noMenu = (e: Event): void => e.preventDefault();
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('mousedown', onMouse, true);
  window.addEventListener('wheel', onWheel, { capture: true, passive: false });
  window.addEventListener('contextmenu', noMenu);
  const close = (): void => {
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('mousedown', onMouse, true);
    window.removeEventListener('wheel', onWheel, true);
    window.removeEventListener('contextmenu', noMenu);
  };

  const keys = KEY_ACTIONS.map(({ id, name }) => {
    const b = h('button.go.bind');
    b.type = 'button';
    b.ariaLabel = `Change the key for: ${name}`;
    b.addEventListener('click', () => { waiting = id; say(`Press the new key for "${name}". Escape cancels.`); paint(); });
    rows.set(id, b);
    return h('div.row', h('span', name), b);
  });
  paint();
  say(hint);
  const reset = button('Reset keys', () => { change({ keys: { ...DEFAULT_KEYS } }); say('Every key is back to how it came.'); stop(); }, 'small');

  const el = h('section.screen.sheet.settings', heading('Settings'),
    h('div.settings-cols',
      h('div',
        h('h3', 'Aim'),
        slider('Mouse speed', 0.1, 3, 0.05, s.sensitivity, (v) => v.toFixed(2), (v) => change({ sensitivity: v })),
        choice('Mouse up looks', [[false, 'Up'], [true, 'Down']], s.invertY, (v) => change({ invertY: v })),
        slider('Field of view', 70, 120, 1, s.fov, (v) => `${v}°`, (v) => change({ fov: v })),
        h('h3', 'Picture'),
        slider('Screen shake', 0, 1.5, 0.1, s.shake, (v) => (v ? percent(v) : 'Off'), (v) => change({ shake: v })),
        choice<Settings['flashes']>('Flashes', [['full', 'Full'], ['reduced', 'Reduced']], s.flashes, (v) => change({ flashes: v })),
        slider('Sharpness', 0.5, 1, 0.05, s.renderScale, percent, (v) => change({ renderScale: v })),
        h('p.row-note', 'Lower the sharpness if the game stutters.'),
        h('h3', 'Sound'),
        volume('Music', 'music'), volume('Effects', 'sfx'), volume('Crew voices', 'voice'),
        choice('Subtitles', [[true, 'On'], [false, 'Off']], s.subtitles, (v) => change({ subtitles: v }))),
      h('div', h('h3', 'Keys'), h('div.binds', ...keys), h('div.binds-foot', note, reset))),
    h('footer.foot', button('Done', d.onBack, 'first back')));
  return { el, back: d.onBack, close };
}
