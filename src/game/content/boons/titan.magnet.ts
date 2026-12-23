import { boon, per } from '../../core/define';

/** Clean hits' worth of fire between two drags. */
const EVERY = 2;

export default boon('titan', 'magnet', {
  name: 'Come Here',
  text: 'Your titan\'s shots curve toward enemies and drag in soldiers within {radius} metres.',
  values: { turn: per(3, 1.5, 9), radius: per(4, 1.5, 9) },
  gives: ['pulled'],
  // Starts full, so the first hit of a fight already drags.
  state: () => ({ charge: EVERY }),
  change: {
    shot(c, shot) {
      if (shot.action === 'titan') shot.homing += c.v.turn;
    },
  },
  on: {
    hit(c, ev) {
      if (ev.action !== 'titan') return;
      c.state.charge += ev.proc;
      if (c.state.charge < EVERY) return;
      c.state.charge = 0;
      c.do.pull(ev.target.pos, { radius: c.v.radius });
    },
  },
});
