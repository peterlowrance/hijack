// Puts the widgets on the page. The app calls `update` once per drawn frame
// with what the HudReader read; nothing is written unless it changed.
import { h, live } from '../dom';
import type { Settings } from '../settings';
import { mountTheme } from '../theme';
import type { Vec } from '../../game/core/vec';
import { PILOT } from '../../game/player/tuning';
import type { HudData, Look } from './data';
import { callouts, type Call } from './callout';
import { entranceWidget } from './entrance';
import { doomWidget, readyWidget } from './cockpit';
import { bossWidget, chainWidget, crosshair, hurtWidget, lookWidget, markerWidget, meterWidget } from './fight';
import { gunWidget, healthWidget, movesWidget, type Widget } from './pilot';
import { leapWidget } from './leap';
import { lockWidget } from './lock';
import { goalWidget, roomWidget, titanWidget } from './titans';
import { promptWidget, shouts, signs, subtitles, type CrewLine, type Sign } from './talk';

export interface Hud {
  el: HTMLElement;
  update(d: HudData, look: Pick<Look, 'view' | 'aspect'>): void;
  /** Subtitles. Nothing is shown when they are switched off. */
  say(line: CrewLine): void;
  hush(): void;
  /** `gold`: about an elite titan. */
  shout(title: string, line?: string, seconds?: number, corner?: boolean, gold?: boolean): void;
  /** What the player just pulled off, smallest first, and health won or picked up. */
  cheer(calls: readonly Call[], gifts: readonly { at: Vec; amount: number }[], look: Pick<Look, 'view' | 'aspect'>): void;
  /** Signs over doors or boss parts. Pass the full set, or an empty list. */
  signs(list: readonly Sign[]): void;
  /** Hide it behind menus. `words` leaves the subtitles, over a menu where the crew goes on talking. */
  show(on: boolean, words?: boolean): void;
  settings(s: Settings): void;
  remove(): void;
}

export function createHud(parent: HTMLElement, settings: Settings): Hud {
  mountTheme();
  let set = settings;
  const sub = subtitles(), loud = shouts(), cheers = callouts(), hung = signs();
  const widgets: Widget[] = [
    hurtWidget(), titanWidget(), markerWidget(), lookWidget(), crosshair(), healthWidget(), movesWidget(), gunWidget(), readyWidget(),
    chainWidget(), meterWidget(), bossWidget(), entranceWidget(), doomWidget(), goalWidget(), roomWidget(), promptWidget(), lockWidget(), leapWidget(),
  ];
  let torn = 0;
  const el = h('div.hud', hung.el, ...widgets.map((w) => w.el), cheers.el, loud.el, sub.el), root = live(el);
  const apply = (): void => { root.flag('calm', set.flashes === 'reduced'); if (!set.subtitles) sub.hush(); };
  parent.append(el);
  apply();
  return {
    el,
    update(d, look) {
      for (const w of widgets) w.update(d, set.keys);
      root.flag('in-titan', d.place === 'titan').flag('has-boss', !!d.boss).flag('locked', !!d.lock).flag('falling', d.fall).flag('leaping', !!d.leap).flag('heralded', loud.gold).flag('shouting', loud.big).flag('busy', !!d.titan && (d.titan.pad || d.titan.doom !== null)).flag('doomed', !!d.titan && d.titan.doom !== null);
      // If that was its end, being dead is the bigger news.
      if (d.beat.torn !== torn) { torn = d.beat.torn; if (d.boss) loud.shout(`${d.torn} ripped off`, `The boss loses ${Math.round(PILOT.tearShare * 100)}% health and can never use it again`, 2.4, false, false, true); }
      hung.place(look, d, loud.big);
      cheers.update(d);
    },
    say: (line) => { if (set.subtitles) sub.say(line); },
    hush: sub.hush,
    shout: loud.shout,
    cheer(calls, gifts, look) {
      for (const c of calls) cheers.call(c);
      cheers.gifts(gifts, look.view, look.aspect);
    },
    signs: hung.set,
    show(on, words = false) {
      root.show(on || words).flag('words', !on && words);
      if (!on) root.flag('in-titan', false);
    },
    settings(s) { set = s; apply(); },
    remove: () => el.remove(),
  };
}
