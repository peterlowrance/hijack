import { boon, per } from '../../core/define';
import { STATUS } from '../../core/status';

export default boon('steal', 'frost', {
  name: 'Cold Call',
  text: 'Grappling an enemy titan freezes it for {seconds} seconds, so you can steal it without stunning it first. Soldiers within {radius} metres of it freeze too.',
  values: { seconds: per(2, 0.75, 5), radius: per(4, 2, 10) },
  gives: ['frozen'],
  on: {
    grapple(c, ev) {
      const t = ev.target;
      if (!t || t.team === c.me.team || (t.size !== 'titan' && t.size !== 'boss')) return;
      // Titans thaw early, so ask for longer: the card's seconds are what a titan really stays frozen.
      c.do.apply(t, 'frozen', { seconds: c.v.seconds / STATUS.frozen.lasts.titan });
      c.do.apply(c.find.near(t.pos, c.v.radius).filter((a) => a.size === 'infantry'), 'frozen', { seconds: c.v.seconds });
    },
  },
});
