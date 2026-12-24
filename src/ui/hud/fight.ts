// The fight itself: crosshair, steal chain, boss, markers and where it hurts.
import { TUNING } from '../../game/core/tuning';
import { h, live, play, type Live } from '../dom';
import { icon, setIcon, type IconName } from '../icons';
import { keyCap } from '../keycap';
import { SLOT } from '../look';
import type { HudData } from './data';
import type { Widget } from './pilot';

const HIT: Keyframe[] = [{ transform: 'scale(1.5)', opacity: 1 }, { transform: 'scale(1)', opacity: 1, offset: 0.4 }, { transform: 'scale(.9)', opacity: 0 }];

export function crosshair(): Widget {
  const hook = live(h('div.cross-hook', icon('steal'))), hit = h('div.cross-hit', h('i'), h('i'), h('i'), h('i')), kill = h('div.cross-kill', h('i'), h('i'), h('i'), h('i'));
  const ring = live(h('div.cross-ring'));
  const reloadKey = h('span.key-slot'), reload = live(h('div.cross-ask', reloadKey, 'Reload'));
  const gloryKey = h('span.key-slot'), glory = live(h('div.cross-ask.glory', gloryKey, 'Finish', icon('heal')));
  const stealKey = h('span.key-slot'), stealWord = live(h('span')), steal = live(h('div.cross-ask.steal', stealKey, stealWord.el));
  const el = h('div.cross', h('div.cross-ticks', h('i'), h('i'), h('i'), h('i'), h('b')), ring.el, hit, kill, hook.el, reload.el, glory.el, steal.el);
  const root = live(el), marks = live(hit);
  let hits = 0, weak = 0, kills = 0, key = '', fist = '', use = '';
  return {
    el,
    update(d, keys) {
      root.show(d.place !== 'dead').flag('big', d.place === 'titan');
      hook.show(d.place === 'foot' && d.hook === 'reach');
      const wind = d.place === 'foot' && d.gun ? d.gun.reload ?? d.gun.charge : 0;
      glory.show(d.glory);
      if (fist !== keys.melee) { fist = keys.melee; gloryKey.replaceChildren(keyCap(fist)); }
      steal.show((d.steal || d.grab) && !d.glory);
      stealWord.text(d.steal ? 'Hack' : 'Grab');
      if (use !== keys.use) { use = keys.use; stealKey.replaceChildren(keyCap(use)); }
      // Not while something waits to be hacked: its mark hangs in the same place. A loose part hangs wherever it is.
      reload.show(!d.glory && !d.steal && !d.grab && (!d.lesson?.rip || d.lesson.id === 'loose') && d.place === 'foot' && !!d.gun && d.gun.mag > 0 && d.gun.ammo <= 0 && d.gun.reload === null);
      if (key !== keys.reload) { key = keys.reload; reloadKey.replaceChildren(keyCap(key)); }
      ring.show(wind > 0).amount('--v', wind);
      if (d.beat.kill !== kills) { kills = d.beat.kill; play(kill, HIT, 420, 'ease-out'); }
      if (d.beat.weak !== weak) { weak = d.beat.weak; hits = d.beat.hit; marks.flag('weak', true); play(hit, HIT, 240, 'ease-out'); }
      else if (d.beat.hit !== hits) { hits = d.beat.hit; marks.flag('weak', false); play(hit, HIT, 180, 'ease-out'); }
    },
  };
}

/** What so many titans in a row are worth. */
const percent = (chain: number): string => `+${Math.round(chain * TUNING.chainBonus * 100)}%`;

export function chainWidget(): Widget {
  const count = live(h('b.chain-count')), bonus = live(h('span.chain-bonus')), until = live(h('span.chain-until', 'Lost when your feet touch the ground')), next = live(h('span.chain-next'));
  const lost = live(h('div.chain-lost'));
  const main = live(h('div.chain-main', count.el, h('div.chain-words', bonus.el, until.el, next.el)));
  const el = h('div.chain', main.el, lost.el);
  let shown = 0, losses = 0;
  return {
    el,
    update(d) {
      main.show(d.chain > 0);
      if (d.chain > 0) {
        count.text(`×${d.chain}`);
        bonus.text(`${percent(d.chain)} damage`);
        until.show(!d.won);
        next.show(!d.won).text(`Next titan: ×${d.chain + 1}, ${percent(d.chain + 1)}`);
        main.set('--size', Math.min(1, 0.55 + d.chain * 0.09)).flag('hot', d.chain >= 5);
        if (d.chain > shown) play(count.el, [{ transform: 'scale(2.2) rotate(-14deg)', opacity: 0.3 }, { transform: 'scale(.92) rotate(2deg)', opacity: 1, offset: 0.6 }, { transform: 'none' }], 380, 'ease-out');
      }
      shown = d.chain;
      if (d.beat.lost !== losses) {
        losses = d.beat.lost;
        lost.text(`You landed: ${percent(d.lostChain)} damage lost`);
        lost.el.animate([{ opacity: 1, transform: 'translateY(-1rem)' }, { opacity: 1, transform: 'none', offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0, transform: 'translateY(2rem)' }], { duration: 1900 });
      }
    },
  };
}

/** One bar for each upgrade that stores something up. */
export function meterWidget(): Widget {
  const el = h('div.meters'), root = live(el), rows: { root: Live; name: Live }[] = [];
  return {
    el,
    update(d) {
      root.show(d.place !== 'dead' && d.meters.length > 0);
      while (rows.length < d.meters.length) {
        const name = live(h('span')), row = live(h('div.meter', name.el, h('i')));
        el.append(row.el);
        rows.push({ root: row, name });
      }
      rows.forEach((r, i) => {
        const m = d.meters[i];
        r.root.show(!!m);
        if (!m) return;
        r.name.text(m.name);
        r.root.amount('--v', m.level).flag('full', m.level >= 0.999);
      });
    },
  };
}

export function bossWidget(): Widget {
  const name = live(h('div.boss-name')), goal = live(h('div.boss-goal'));
  const bar = live(h('div.bar.boss-bar', h('i'), h('u'))), parts = h('div.boss-parts');
  const el = h('div.boss', name.el, bar.el, parts, goal.el), root = live(el);
  const hint = live(h('span.boss-hint', 'Shoot these'));
  parts.append(hint.el);
  const chips: { root: Live; name: Live; art: SVGSVGElement }[] = [];
  let marks = '', slow = 1;
  const chip = (i: number) => {
    if (!chips[i]) {
      const art = icon('core'), name = live(h('span'));
      chips[i] = { root: live(h('div.boss-part', art, name.el, h('i'))), name, art };
      parts.append(chips[i].root.el);
    }
    return chips[i];
  };
  return {
    el,
    update(d) {
      const b = d.boss;
      root.show(!!b);
      if (!b) { slow = 1; return; }
      name.text(b.name);
      // The pale bar behind catches up slowly, so a big hit shows how big it was.
      slow = b.health > slow ? b.health : slow + (b.health - slow) * 0.06;
      bar.amount('--v', b.health).amount('--slow', slow);
      const key = b.marks.join();
      if (marks !== key) {
        marks = key;
        bar.el.querySelectorAll('em').forEach((m) => m.remove());
        for (const m of b.marks) { const notch = h('em'); notch.style.left = `${m * 100}%`; bar.el.append(notch); }
      }
      for (let i = 0; i < Math.max(b.parts.length, chips.length); i++) {
        const c = chip(i), p = b.parts[i];
        c.root.show(!!p);
        if (!p) continue;
        const loose = p.state === 'loose' || p.state === 'held';
        c.root.flag('loose', loose).flag('late', p.state === 'loose' && p.left < 0.3).flag('broken', p.state === 'down' || p.state === 'gone').flag('gone', p.state === 'gone').amount('--v', p.left);
        c.name.text(loose ? `Rip it off: ${p.name}` : p.state === 'down' ? `${p.name} knocked out` : p.name);
        if (c.art.dataset.slot !== p.slot) { c.art.dataset.slot = p.slot; setIcon(c.art, SLOT[p.slot].icon); }
      }
      // One order at a time.
      goal.show(!!b.goal); hint.show(!b.goal && b.shoot);
      if (b.goal) goal.text(b.goal);
    },
  };
}

export function markerWidget(): Widget {
  const el = h('div.markers');
  const pool: { root: Live; art: SVGSVGElement; arrow: HTMLElement; word: Live; ask: Live; key: string; icon: IconName | null; angle: number }[] = [];
  return {
    el,
    update(d, keys) {
      while (pool.length < d.markers.length) {
        const art = icon('warn'), arrow = h('span.marker-arrow', icon('arrow')), word = live(h('span')), ask = live(h('span.key-slot'));
        const root = live(h('div.marker', arrow, h('span.marker-face', art), h('span.marker-word', ask.el, word.el)));
        el.append(root.el);
        pool.push({ root, art, arrow, word, ask, key: '', icon: 'warn', angle: 0 });
      }
      pool.forEach((p, i) => {
        const m = d.markers[i];
        p.root.show(!!m);
        if (!m) return;
        p.root.at(m.x, m.y).flag('edge', m.edge).flag('steal', m.kind === 'steal' || m.kind === 'find').flag('rip', m.kind === 'rip').flag('blast', m.kind === 'blast').flag('way', m.kind === 'way').amount('--urgent', m.urgency);
        if (p.icon !== m.icon) { p.icon = m.icon; setIcon(p.art, m.icon); }
        const angle = Math.round((m.angle * 180) / Math.PI / 3) * 3;
        if (m.edge && p.angle !== angle) { p.angle = angle; p.arrow.style.rotate = `${angle}deg`; }
        p.ask.show(m.reach);
        if (m.reach && p.key !== keys.alt) { p.key = keys.alt; p.ask.el.replaceChildren(keyCap(p.key)); }
        p.word.text(m.kind === 'steal' ? 'Hack' : m.name);
      });
    },
  };
}

/** Much bigger than any marker: the place itself is about to change, over there. */
export function lookWidget(): Widget {
  const arrow = h('span.look-arrow', icon('arrow')), el = h('div.look', h('div.look-in', arrow, h('b', 'Look'))), root = live(el);
  let turned = 0;
  return {
    el,
    update(d) {
      const s = d.look;
      root.show(!!s);
      if (!s) return;
      root.at(s.x, s.y);
      const angle = Math.round((s.angle * 180) / Math.PI / 3) * 3;
      // Further out at the sides, because the word is wider than it is high.
      if (turned !== angle) { turned = angle; arrow.style.rotate = `${angle}deg`; root.set('--out', `${Math.round(Math.abs(Math.sin(s.angle)) * 20) / 10}rem`); }
    },
  };
}

const HURTS = 6;
/** On foot the marks ring the crosshair. In a titan they stand on the frame round the glass, on the side the blow came from. */
function onFrame(angle: number): [x: number, y: number] {
  const x = Math.sin(angle), y = -Math.cos(angle), out = 1 / Math.max(Math.abs(x), Math.abs(y));
  return [0.5 + x * out * FRAME.x, FRAME.y + y * out * FRAME.h];
}
const FRAME = { x: 0.265, y: 0.41, h: 0.265 };

const MIDDLE: [number, number] = [0.5, 0.5];
export function hurtWidget(): Widget {
  const wedges = Array.from({ length: HURTS }, () => live(h('div.hurt', h('i'))));
  const edge = live(h('div.hurt-edge')), el = h('div.hurts', edge.el, ...wedges.map((w) => w.el));
  return {
    el,
    update(d) {
      wedges.forEach((w, i) => {
        const u = d.hurts[i];
        w.show(!!u);
        if (u) w.at(...(d.place === 'titan' ? onFrame(u.angle) : MIDDLE)).set('rotate', `${Math.round((u.angle * 180) / Math.PI / 2) * 2}deg`).set('opacity', Math.round(u.fresh * 10) / 10);
      });
      const low = d.place === 'foot' ? 1 - d.health / (d.maxHealth * 0.4) : d.place === 'dead' ? 1 : 0;
      edge.show(low > 0).set('opacity', Math.round(Math.min(1, 0.45 + low * 0.55) * 20) / 20);
    },
  };
}
