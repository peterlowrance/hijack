import { boon, per } from '../../core/define';

export default boon('gun', 'shock', {
  name: 'Party Line',
  text: 'Your gun hits jump as lightning to other enemies. Extra enemies hit: {jumps}, each for {share%} of the damage.',
  values: { jumps: per(1, 1, 5), share: per(0.4, 0.1, 0.8) },
  gives: ['shocked', 'arc'],
  on: {
    hit(c, ev) {
      if (ev.action === 'gun') c.do.arc(ev.target, { jumps: c.v.jumps, range: 9, amount: ev.base * c.v.share });
    },
  },
});
