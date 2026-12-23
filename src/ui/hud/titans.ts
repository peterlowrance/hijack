// Enemy titans: a name over each, and over the one you look at how close it is
// to kneeling and to blowing up. And, until the first steal, what to do about it.
import { h, live, play, type Live } from '../dom';
import { icon } from '../icons';
import { goalWords } from './goal';
import type { Widget } from './pilot';

/** What marks an elite: a gold star with a lock in it. */
const star = (): HTMLElement => h('span.tag-star', icon('elite'), icon('lock'));

interface Tag { root: Live; name: Live; stun: Live; stunWord: Live; hull: Live; doom: Live; was: string }

function makeTag(): Tag {
  const name = live(h('b.tag-name')), stunWord = live(h('span')), doom = live(h('div.tag-doom'));
  const stun = live(h('div.tag-row.tag-stun', stunWord.el, h('div.bar', h('i')))), hull = live(h('div.tag-row.tag-hull', h('span', 'Hull'), h('div.bar', h('i'))));
  const root = live(h('div.tag', h('div.tag-in', star(), name.el, doom.el, stun.el, hull.el)));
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
        p.root.at(t.roof ? 0.5 : t.x, t.roof ? 0 : t.y).flag('faced', t.faced).flag('roof', t.roof).flag('down', down).flag('clear', t.clear).flag('elite', t.elite).flag('star', t.star);
        if (t.star) return;
        p.name.text(t.name);
        p.doom.show(going);
        if (going) p.doom.text(`Explodes in ${Math.ceil(t.doom)}`);
        p.stun.show(t.faced && (down || !going)).amount('--v', down ? t.kneel : t.stun);
        p.stunWord.text(down ? 'Stunned' : 'Stun');
        p.hull.show(t.faced && !going).amount('--v', t.hull);
        if (p.was !== state) { if (down && p.was === `${t.id}false`) play(p.stun.el, [{ transform: 'scale(1.25)' }, { transform: 'none' }], 320); p.was = state; }
      });
    },
  };
}

export function goalWidget(): Widget {
  const what = live(h('strong')), el = h('div.goal.slab.cut-d', icon('hatch', 'goal-icon'), h('div', what.el, h('span', 'Shoot it until it is stunned, grapple on, rip the hatch off'))), root = live(el);
  return { el, update({ goal }) { root.show(!!goal); if (goal) what.text(goal === 'here' ? 'Goal: hack a titan' : 'Titan incoming. Hack it!'); } };
}

/** One small line that never leaves while there is something to do: what ends the room, or what to run for, and how far along that is. */
export function roomWidget(): Widget {
  const goal = live(h('b')), far = live(h('span.room-far')), el = h('div.room', goal.el, far.el, h('div.bar.room-bar', h('i'), h('i.gone'))), root = live(el);
  let said = '';
  return {
    el,
    update(d) {
      root.show(!!(d.room || d.way) && d.place !== 'dead');
      far.show(!!d.room);
      if (d.way) { goal.text(d.way.goal); root.amount('--v', d.way.done).flag('ending', false); }
      root.amount('--gone', d.way?.gone ?? 0);
      if (!d.room) { said = ''; return; }
      goal.text('Clear the area');
      const words = goalWords(d.room);
      far.text(words);
      root.amount('--v', d.room.done).flag('ending', d.room.left !== null);
      if (words !== said && said) play(far.el, [{ color: 'var(--mint)' }, { color: 'var(--mint)', offset: 0.6 }, {}], 1200);
      said = words;
    },
  };
}
