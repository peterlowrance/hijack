// In a titan: what the cockpit itself cannot say. Hull, heat, dash and the arrows of the eject code are on its dials and its pad.
import { h, live, play } from '../dom';
import { icon, type IconName } from '../icons';
import { keyCap } from '../keycap';
import type { KeyAction } from '../settings';
import type { Widget } from './pilot';

/** One line per button that has to come back before it works again, with the key it is on. */
export function readyWidget(): Widget {
  const make = (action: KeyAction, name: IconName, label = '') => {
    const key = h('span.key-slot'), word = live(h('span.ready-word', label)), chip = live(h('div.ready', key, icon(name), word.el, h('i')));
    let shown = '';
    return { chip, word, show(on: boolean, amount: number, keys: Record<KeyAction, string>) {
      chip.show(on);
      if (!on) return;
      chip.amount('--v', amount).flag('full', amount >= 1);
      if (shown !== keys[action]) { shown = keys[action]; key.replaceChildren(keyCap(shown)); }
    } };
  };
  const power = make('alt', 'blast'), stomp = make('jump', 'stomp', 'Stomp'), code = make('code', 'eject', 'Hold: eject code');
  const arm = [0, 1, 2].map(() => make('melee', 'arm')), hot = live(h('div.too-hot', icon('warn'), 'Gun too hot'));
  const el = h('div.readies', hot.el, ...arm.map((a) => a.chip.el), power.chip.el, stomp.chip.el, code.chip.el), root = live(el);
  return {
    el,
    update(d, keys) {
      const t = d.titan;
      root.show(!!t);
      if (!t) return;
      hot.show(t.jammed);
      power.show(true, t.power, keys);
      power.word.text(t.does);
      stomp.show(true, t.stomp, keys);
      code.show(true, t.locked ? 0 : 1, keys);
      arm.forEach((a, i) => {
        const have = t.arms[i];
        a.show(!!have, have?.ready ?? 0, keys);
        if (have) a.word.text(have.name);
      });
    },
  };
}

export function doomWidget(): Widget {
  const seconds = live(h('b.doom-count')), say = live(h('span.doom-say'));
  const el = h('div.doom', h('div.doom-plate.slab.cut-d', icon('warn', 'doom-icon'), h('div.doom-words', h('strong', 'Titan about to explode'), say.el), seconds.el), h('div.bar.doom-bar', h('i')));
  const root = live(el);
  let last = -1;
  return {
    el,
    update(d) {
      const t = d.titan, on = !!t && t.doom !== null && t.typed < t.code.length;
      root.show(on);
      if (!on) { last = -1; return; }
      const whole = Math.ceil(t.doom);
      seconds.text(whole);
      root.amount('--v', t.doomLeft);
      say.text(t.pad ? 'Finish the eject code to get out!' : 'Enter the eject code to get out');
      if (whole !== last) { last = whole; play(seconds.el, [{ transform: 'scale(1.5)' }, { transform: 'none' }], 300); }
    },
  };
}
