import { boon, per } from '../../core/define';

export default boon('titan', 'shock', {
  name: 'Daisy Chain',
  text: 'Titan weapon hits throw lightning that jumps to {jumps} more enemies.',
  values: { jumps: per(2, 1, 6), share: per(0.5, 0.1, 0.9) },
  gives: ['shocked', 'arc'],
  state: () => ({ charge: 0, stored: 0 }),
  on: {
    hit(c, ev) {
      if (ev.action !== 'titan') return;
      // Fast, light weapons save hits up into one fat bolt, so a crowd is not buried in thin ones.
      c.state.charge += ev.proc;
      c.state.stored += ev.base;
      if (c.state.charge < 1) return;
      c.do.apply(ev.target, 'shocked');
      c.do.arc(ev.target, { jumps: c.v.jumps, range: 10, amount: c.state.stored * c.v.share });
      c.state.charge = c.state.stored = 0;
    },
  },
});
