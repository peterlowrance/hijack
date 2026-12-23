// What things are called and which colour and symbol they have. Doors, cards,
// menus, subtitles and the HUD all read this, so an element looks the same
// everywhere it turns up.
import type { Reward } from '../game/run/state';
import type { Card } from '../game/run/offers';
import type { PartSlot, UpgradeKind } from '../game/core/types';
import type { Action, Element, TitanId } from '../game/core/vocab';
import type { IconName } from './icons';

export type CrewId = 'static' | 'cinder' | 'whiteout' | 'lodestone' | 'redline';

/** Same inks as ELEMENT_COLORS in the renderer. */
export const ELEMENT: Record<Element, { colour: string; name: string; crew: CrewId }> = {
  shock: { colour: '#ffe21f', name: 'Shock', crew: 'static' },
  fire: { colour: '#ff7a1a', name: 'Fire', crew: 'cinder' },
  frost: { colour: '#3fe6ff', name: 'Frost', crew: 'whiteout' },
  magnet: { colour: '#a56dff', name: 'Magnet', crew: 'lodestone' },
  overdrive: { colour: '#ffffff', name: 'Overdrive', crew: 'redline' },
};
export const CREW: Record<CrewId, { name: string; element: Element }> = {
  static: { name: 'Static', element: 'shock' },
  cinder: { name: 'Cinder', element: 'fire' },
  whiteout: { name: 'Whiteout', element: 'frost' },
  lodestone: { name: 'Lodestone', element: 'magnet' },
  redline: { name: 'Redline', element: 'overdrive' },
};

/** Magenta means "you can rip this off" and nothing else. */
export const RIP = '#ff1fc7';
export const PAPER = '#f7ebd0';
export const CORAL = '#ff5147';
/** Elite titans. The same gold as their shoulders. */
export const GOLD = '#ffc21e';
const MINT = '#5fe0a4';

export const ACTION: Record<Action, { icon: IconName; when: string }> = {
  gun: { icon: 'gun', when: 'When you shoot on foot' },
  move: { icon: 'move', when: 'When you move on foot' },
  steal: { icon: 'steal', when: 'When you hack a titan' },
  titan: { icon: 'titan', when: 'When your titan shoots' },
  stomp: { icon: 'stomp', when: 'When your titan stomps' },
  eject: { icon: 'eject', when: 'When you eject' },
};
export const SLOT: Record<PartSlot, { icon: IconName; name: string; what: string }> = {
  arm: { icon: 'arm', name: 'Arm', what: 'Boss arm: goes on every titan' },
  core: { icon: 'core', name: 'Core', what: 'Boss core: changes every titan ult' },
  legs: { icon: 'legs', name: 'Legs', what: 'Boss legs: change how you move' },
};
const KIND: Record<UpgradeKind | 'gun', { icon: IconName; colour: string; what: string }> = {
  boon: { icon: 'blast', colour: PAPER, what: '' },
  duo: { icon: 'glue', colour: PAPER, what: 'Two elements working together' },
  glue: { icon: 'glue', colour: MINT, what: 'Passive: always on' },
  part: { icon: 'core', colour: RIP, what: 'Boss part' },
  elite: { icon: 'elite', colour: GOLD, what: 'Elite titan special' },
  gamble: { icon: 'gamble', colour: CORAL, what: 'Gamble: good and bad, all run long' },
  gun: { icon: 'gun', colour: PAPER, what: 'Weapon for when you are on foot' },
};

/** What the right mouse button does in each, short enough for the list in the cockpit. */
export const POWER: Record<TitanId, string> = {
  minigun: 'Rapid fire', railgun: 'Giant shot', furnace: 'Wall of fire', artillery: 'Rocket salvo',
  duelist: 'Blade lunge', bulwark: 'Shield charge', tesla: 'Lightning trap', bomber: 'Bombing leap',
};
/** What a titan is, in a line, for the unlocks screen. */
export const TITAN: Record<TitanId, string> = {
  minigun: 'A rotary cannon for an arm. Its ult fires every barrel until it melts.',
  railgun: 'One huge shot at a time, at any distance. Its ult is a beam across the whole map.',
  furnace: 'Two flamethrowers. Its ult is a tornado of fire.',
  artillery: 'Missiles from both shoulders. Its ult makes it rain missiles.',
  duelist: 'A giant blade that turns shots away. Its ult is one long dash that cuts through everything.',
  bulwark: 'A shield as big as itself, and a shotgun. Its ult is a blast in every direction.',
  tesla: 'Four legs and lightning coils. Its ult jumps from enemy to enemy.',
  bomber: 'Jumps on jets and drops bombs. Its ult comes down like a meteor.',
};

/** A colour or two, a symbol or two, and one line about what kind of thing it is. */
export interface Face { colours: string[]; icons: IconName[]; badge: IconName | null; what: string }

export function upgradeFace(u: { kind: UpgradeKind | 'gun'; elements: readonly Element[]; action: Action | null; slot?: PartSlot }): Face {
  if (u.kind === 'boon' || u.kind === 'duo') {
    const what = u.action ? ACTION[u.action].when : KIND.duo.what;
    return { colours: u.elements.map((e) => ELEMENT[e].colour), icons: [...u.elements], badge: u.action ? ACTION[u.action].icon : null, what };
  }
  if (u.slot) return { colours: [RIP], icons: [SLOT[u.slot].icon], badge: null, what: SLOT[u.slot].what };
  const k = KIND[u.kind];
  return { colours: [k.colour], icons: [k.icon], badge: null, what: k.what };
}

export function rewardFace(r: Reward): Face {
  if (r.kind === 'boon') return { colours: [ELEMENT[r.element].colour], icons: [r.element], badge: null, what: '' };
  if (r.kind === 'part') return { colours: [RIP], icons: ['boss'], badge: null, what: '' };
  if (r.kind === 'heal') return { colours: [MINT], icons: ['heal'], badge: null, what: '' };
  const k = KIND[r.kind];
  return { colours: [k.colour], icons: [k.icon], badge: null, what: '' };
}

/** A piece of card text. `was` is what your copy says there now, when taking the card changes it; `tail` is the comma or full stop after it. */
export interface Piece { text: string; was: string | null; tail: string }

/** Compares what the card will say with what yours says now, so a repeat shows exactly which numbers move. */
export function changes(card: Pick<Card, 'text' | 'now'>): Piece[] {
  const next = card.text.split(' '), now = card.now?.split(' ');
  if (!now || now.length !== next.length) return [{ text: card.text, was: null, tail: '' }];
  const pieces: Piece[] = [];
  next.forEach((word, i) => {
    const last = pieces[pieces.length - 1];
    // "1 second" becoming "2 seconds" is one change, not two.
    const same = word === now[i] || !/\d/.test(word);
    if (same && last && last.was === null) last.text += ` ${word}`;
    else if (same) pieces.push({ text: word, was: null, tail: '' });
    else {
      const [, text, tail] = word.match(/^(.*?)([.,:;)]*)$/);
      pieces.push({ text, was: now[i].replace(/[.,:;)]+$/, ''), tail });
    }
  });
  return pieces;
}
