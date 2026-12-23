// On foot: health, dashes, grapple, and the gun in hand.
import { h, live, play } from '../dom';
import { icon } from '../icons';
import { keyCap } from '../keycap';
import type { Keys } from '../settings';
import type { HudData } from './data';

export interface Widget { el: HTMLElement; update(d: HudData, keys: Keys): void }

const NUDGE: Keyframe[] = [{ transform: 'translate(-.4rem, .2rem) rotate(-3deg)' }, { transform: 'none' }];
const SWELL: Keyframe[] = [{ transform: 'scale(1.16)' }, { transform: 'none' }];

export function healthWidget(): Widget {
  const number = live(h('b.vital-number')), of = live(h('span.vital-of')), lives = live(h('span.vital-lives'));
  const cross = icon('heal', 'vital-icon');
  const el = h('div.vital.slab.cut-b', cross, h('div.vital-main', h('div.vital-row', number.el, of.el, lives.el), h('div.bar.vital-bar', h('i'), h('u'))));
  const root = live(el);
  let hurt = 0, heal = 0;
  return {
    el,
    update(d) {
      root.show(d.place !== 'titan').flag('low', d.health < d.maxHealth * 0.35).amount('--v', d.health / d.maxHealth);
      number.text(d.health);
      of.text(`/ ${d.maxHealth}`);
      lives.show(d.revives > 0).text(d.revives === 1 ? '+1 life' : `+${d.revives} lives`);
      if (d.beat.hurt !== hurt) { hurt = d.beat.hurt; if (d.place === 'foot') play(el, NUDGE, 220); }
      if (d.beat.heal !== heal) { heal = d.beat.heal; play(cross, SWELL, 260); }
    },
  };
}

const MAX_DASHES = 5;
export function movesWidget(): Widget {
  const pips = Array.from({ length: MAX_DASHES }, () => live(h('i')));
  const dashKey = h('span.key-slot'), hookKey = h('span.key-slot');
  const hook = live(h('span.move-hook', icon('steal'))), word = live(h('span.move-word'));
  const el = h('div.moves',
    h('div.move', dashKey, icon('move'), h('span.pips', ...pips.map((p) => p.el))),
    h('div.move', hookKey, hook.el, word.el));
  const root = live(el);
  let dash = '', alt = '';
  return {
    el,
    update(d, keys) {
      root.show(d.place === 'foot');
      if (dash !== keys.dash) { dash = keys.dash; dashKey.replaceChildren(keyCap(dash)); }
      if (alt !== keys.alt) { alt = keys.alt; hookKey.replaceChildren(keyCap(alt)); }
      pips.forEach((p, i) => p.show(i < d.maxDashes).flag('full', i < d.dashes));
      hook.flag('out', d.hook === 'rest').flag('reach', d.hook === 'reach' || d.hook === 'pull');
      word.text(d.hook === 'pull' ? 'Reeling in' : d.hook === 'rest' ? 'Not ready yet' : d.hook === 'reach' ? 'In reach' : 'Grapple');
    },
  };
}

export function gunWidget(): Widget {
  const name = live(h('div.gun-name')), ammo = live(h('b.gun-ammo')), mag = live(h('span.gun-mag'));
  const spare = live(h('span')), spareKey = h('span.key-slot'), spareRow = live(h('div.gun-spare', spareKey, spare.el));
  const el = h('div.gun', h('div.gun-main.slab.cut-c', name.el, h('div.gun-count', ammo.el, mag.el), h('div.bar.gun-bar', h('i'))), spareRow.el);
  const root = live(el);
  let id = '', swap = '';
  return {
    el,
    update(d, keys) {
      const g = d.gun;
      root.show(d.place === 'foot' && !!g);
      if (!g) return;
      name.text(g.name);
      const loading = g.reload !== null;
      ammo.text(loading ? 'Reloading' : g.mag ? g.ammo : '--');
      mag.show(!loading && g.mag > 0).text(`/ ${g.mag}`);
      root.flag('loading', loading).flag('low', !loading && g.mag > 0 && g.ammo <= g.mag * 0.25)
        .amount('--v', loading ? g.reload : g.charge > 0 ? g.charge : g.mag ? g.ammo / g.mag : 1);
      spareRow.show(!!d.spare);
      if (d.spare) spare.text(d.spare);
      // The key that brings out the other one.
      const key = d.spareSlot ? keys.gun2 : keys.gun1;
      if (swap !== key) { swap = key; spareKey.replaceChildren(keyCap(swap)); }
      if (id !== g.id) { if (id) play(el, [{ transform: 'translateX(3rem)' }, { transform: 'none' }], 200); id = g.id; }
    },
  };
}
