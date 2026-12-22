// Enemy titans: a name over each, and over the one you look at how close it is
// to kneeling and to blowing up. And, until the first steal, what to do about it.
import { h, live, play, type Live } from '../dom';
import { icon } from '../icons';
import { goalWords } from './goal';
import type { Widget } from './pilot';

interface Tag { root: Live; name: Live; stun: Live; stunWord: Live; hull: Live; doom: Live; was: string }

function makeTag(): Tag {
  const name = live(h('b.tag-name')), stunWord = live(h('span')), doom = live(h('div.tag-doom'));
  const stun = live(h('div.tag-row.tag-stun', stunWord.el, h('div.bar', h('i')))), hull = live(h('div.tag-row.tag-hull', h('span', 'Hull'), h('div.bar', h('i'))));
  const root = live(h('div.tag', h('div.tag-in', name.el, doom.el, stun.el, hull.el)));
  return { root, name, stun, stunWord, hull, doom, was: '' };
}

export function titanWidget(): Widget {
  const el = h('div.tags'), pool: Tag[] = [];
  return {
    el,
    update(d) {
      while (pool.length < d.titans.length) { const tag = makeTag(); pool.push(tag); el.append(tag.root.el); }
      pool.forEach((p, i) => {
        const t = d.titans[i];
        p.root.show(!!t);
        if (!t) return;
        const down = t.kneel !== null, going = t.doom !== null, state = `${t.id}${down}`;
        // On the roof the style sheet has its place.
        p.root.at(t.roof ? 0.5 : t.x, t.roof ? 0 : t.y).flag('faced', t.faced).flag('roof', t.roof).flag('down', down);
        p.name.text(t.name);
        p.doom.show(going);
        if (going) p.doom.text(`Explodes in ${Math.ceil(t.doom)}`);
        p.stun.show(t.faced && !going && (t.stun !== null || down)).amount('--v', down ? t.kneel : t.stun ?? 0);
        p.stunWord.text(down ? 'Stunned' : 'Stun');
        p.hull.show(t.faced && !going).amount('--v', t.hull);
        if (p.was !== state) { if (down && p.was === `${t.id}false`) play(p.stun.el, [{ transform: 'scale(1.25)' }, { transform: 'none' }], 320); p.was = state; }
      });
    },
  };
}

export function goalWidget(): Widget {
  const el = h('div.goal.slab.cut-d', icon('steal', 'goal-icon'), h('div', h('strong', 'Goal: steal a titan'), h('span', 'Shoot it until it kneels, grapple on, rip the hatch off'))), root = live(el);
  return { el, update(d) { root.show(d.goal); } };
}

/** One small line that never leaves during a fight: what ends the room, and how far along that is. */
export function roomWidget(): Widget {
  const far = live(h('span.room-far')), el = h('div.room', h('b', 'Clear the area'), far.el, h('div.bar.room-bar', h('i'))), root = live(el);
  let said = '';
  return {
    el,
    update(d) {
      root.show(!!d.room && d.place !== 'dead');
      if (!d.room) { said = ''; return; }
      const words = goalWords(d.room);
      far.text(words);
      root.amount('--v', d.room.done).flag('ending', d.room.left !== null);
      if (words !== said && said) play(far.el, [{ transform: 'scale(1.5)' }, { transform: 'none' }], 320);
      said = words;
    },
  };
}
