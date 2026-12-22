import { boon, per } from '../../core/define';

export default boon('gun', 'frost', {
  name: 'Brain Freeze',
  text: 'Your gun hits chill enemies. About {hits} hits freeze a soldier solid for {seconds} seconds (rapid weak guns need more). Titans take far more.',
  values: { hits: per(4, -1, 2), seconds: per(2.5, 0.5, 4.5) },
  gives: ['frozen', 'shatter'],
  on: {
    hit(c, ev) {
      // A weak hit, such as a nail or a lightning copy, chills less. The sliver covers rounding, so 3 thirds make 1.
      if (ev.action === 'gun') c.do.apply(ev.target, 'frozen', { buildup: ev.proc / c.v.hits + 1e-9, seconds: c.v.seconds });
    },
  },
});
