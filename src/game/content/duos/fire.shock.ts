import { duo, per } from '../../core/define';
import type { Actor, Ctx } from '../../core/types';

type C = Ctx<any, { told: Set<number>; ready: number }>;
/** Seconds between two spreads. Twenty enemies dying at once pass their flames on once, not twenty times. */
const PAUSE = 0.15;

/** Lightning leaves the body and lights everyone it reaches just as brightly. */
function spread(c: C, from: Actor, links: number): void {
  const { state } = c;
  if (c.now < state.ready || state.told.has(from.id)) return;
  state.told.add(from.id);
  state.ready = c.now + PAUSE;
  const flames = from.status.get('burning').stacks;
  for (const t of c.do.arc(from, { jumps: c.v.targets, range: 12, amount: c.v.damage })) {
    for (let i = 0; i < flames; i++) c.do.apply(t, 'burning');
    if (links) watch(c, t, links);
  }
}
/** An upgrade never hears about kills it caused, so follow the flames it passed on. `links` is what makes this end. */
function watch(c: C, t: Actor, links: number): void {
  c.do.after(0.2, () => {
    if (!c.find.has(t, 'burning')) return;
    if (t.alive) watch(c, t, links);
    else spread(c, t, links - 1);
  });
}

export default duo('fire', 'shock', {
  name: 'Hot Gossip',
  text: 'When a burning enemy dies, lightning carries its flames to {targets} more. Burn one of those to death and it spreads again. Extra spreads: {links}.',
  values: { targets: per(2, 1, 5), links: per(1, 1, 4), damage: per(12, 4, 24) },
  needs: ['burning'], gives: ['burning', 'shocked', 'arc'],
  state: () => ({ told: new Set<number>(), ready: 0 }),
  on: { kill(c, ev) { if (c.find.has(ev.target, 'burning')) spread(c, ev.target, c.v.links); } },
});
