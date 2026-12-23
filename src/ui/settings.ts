// What the settings screen changes. Plain data: the app stores it and passes
// it on to the camera, the input, the sound and the HUD.
import type { Button } from '../game/input';

export type MoveKey = 'forward' | 'back' | 'left' | 'right';
export type KeyAction = MoveKey | Button;
/** KeyboardEvent.code, or Mouse0..Mouse4, or Wheel. */
export type Keys = Record<KeyAction, string>;

export interface Settings {
  /** 1 is the default speed. Multiply mouse movement by it. */
  sensitivity: number;
  invertY: boolean;
  /** Horizontal degrees at 16:9. */
  fov: number;
  /** 0 is none, 1 is as designed. */
  shake: number;
  flashes: 'full' | 'reduced';
  /** Same names as the sound engine's buses, 0..1. */
  volume: { music: number; sfx: number; voice: number };
  subtitles: boolean;
  /** Share of the window's own resolution, which counts as 1080p at most. */
  renderScale: number;
  keys: Keys;
}

export const DEFAULT_KEYS: Keys = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD',
  fire: 'Mouse0', alt: 'Mouse2', jump: 'Space', dash: 'ShiftLeft', slide: 'KeyC', use: 'KeyE',
  code: 'KeyQ', reload: 'KeyR', swap: 'Wheel', melee: 'KeyF', gun1: 'Digit1', gun2: 'Digit2',
};
export const defaultSettings = (): Settings => ({
  sensitivity: 1, invertY: false, fov: 95, shake: 1, flashes: 'full',
  volume: { music: 0.7, sfx: 0.8, voice: 0.9 }, subtitles: true, renderScale: 1, keys: { ...DEFAULT_KEYS },
});

/** What each key does, in the order the settings screen lists them. */
export const KEY_ACTIONS: readonly { id: KeyAction; name: string }[] = [
  { id: 'forward', name: 'Move forward' }, { id: 'back', name: 'Move back' }, { id: 'left', name: 'Move left' }, { id: 'right', name: 'Move right' },
  { id: 'fire', name: 'Shoot' }, { id: 'alt', name: 'Grapple / titan power' }, { id: 'jump', name: 'Jump / titan stomp' }, { id: 'dash', name: 'Dash' },
  { id: 'slide', name: 'Slide' }, { id: 'use', name: 'Rip, climb in and out' }, { id: 'code', name: 'Hold to type the eject code' }, { id: 'melee', name: 'Melee / titan boss arms' },
  { id: 'reload', name: 'Reload' }, { id: 'swap', name: 'Swap weapon' }, { id: 'gun1', name: 'First weapon' }, { id: 'gun2', name: 'Second weapon' },
];

const NAMES: Record<string, string> = {
  Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', Wheel: 'Wheel',
  Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right shift', Tab: 'Tab', CapsLock: 'Caps', Enter: 'Enter', Backspace: 'Backspace',
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', AltLeft: 'Alt', AltRight: 'Right alt',
  Minus: '-', Equal: '+', Slash: '/', Period: '.', Comma: ',', Quote: "'", Semicolon: 'Semicolon', Backslash: 'Backslash',
  BracketLeft: '(', BracketRight: ')', Backquote: 'Tilde',
};
/** The word printed on the key. */
export const keyName = (code: string): string =>
  NAMES[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Pad ');

/** Why a key cannot be used, or null when it can. */
export function refuseKey(code: string): string | null {
  if (/^(Control|Meta|OS)/.test(code)) return 'Your browser uses that key for shortcuts that close the game. Pick another.';
  if (/^F\d+$/.test(code)) return 'Your browser uses that key. Pick another.';
  return null;
}

/** Gives an action a key. If another action had it, that one takes the old key, so nothing is ever left without. */
export function rebind(keys: Keys, action: KeyAction, code: string): { keys: Keys; swapped: KeyAction | null } {
  const swapped = (Object.keys(keys) as KeyAction[]).find((a) => a !== action && keys[a] === code) ?? null;
  const next = { ...keys, [action]: code };
  if (swapped) next[swapped] = keys[action];
  return { keys: next, swapped };
}

const between = (v: unknown, low: number, high: number, or: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : or;

/** Settings out of a save. Anything missing or damaged gets its default, so a broken value can never lock someone out. */
export function readSettings(saved: Record<string, any> | null | undefined): Settings {
  const d = defaultSettings(), s = saved ?? {}, v = s.volume ?? {};
  const keys = { ...DEFAULT_KEYS };
  for (const a of Object.keys(keys) as KeyAction[]) if (typeof s.keys?.[a] === 'string' && !refuseKey(s.keys[a])) keys[a] = s.keys[a];
  const used = Object.values(keys);
  return {
    sensitivity: between(s.sensitivity, 0.1, 3, d.sensitivity), invertY: s.invertY === true, fov: between(s.fov, 70, 120, d.fov),
    shake: between(s.shake, 0, 1.5, d.shake), flashes: s.flashes === 'reduced' ? 'reduced' : 'full',
    volume: { music: between(v.music, 0, 1, d.volume.music), sfx: between(v.sfx, 0, 1, d.volume.sfx), voice: between(v.voice, 0, 1, d.volume.voice) },
    subtitles: s.subtitles !== false, renderScale: between(s.renderScale, 0.5, 1, d.renderScale),
    keys: new Set(used).size === used.length ? keys : { ...DEFAULT_KEYS },
  };
}
