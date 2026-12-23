import { boon, per } from '../../core/define';

export default boon('gun', 'frost', {
  name: 'Brain Freeze',
  text: 'A few hits from your gun freeze a soldier for {seconds} seconds.',
  values: { hits: per(4, -1, 2), seconds: per(2.5, 0.5, 4.5) },
  gives: ['frozen', 'shatter'],
  on: {
    hit(c, ev) {
      // A weak hit, such as one of the Machine Gun's or a lightning copy, chills less. The sliver covers rounding, so 3 thirds make 1.
      if (ev.action === 'gun') c.do.apply(ev.target, 'frozen', { buildup: ev.proc / c.v.hits + 1e-9, seconds: c.v.seconds });
    },
  },
});
