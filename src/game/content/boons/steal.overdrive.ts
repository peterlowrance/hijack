import { boon, per } from '../../core/define';

export default boon('steal', 'overdrive', {
  name: 'Hot Wire',
  text: 'Hatches rip off instantly. For {seconds} seconds after a steal, your new titan walks faster and fires {rate%} faster.',
  values: { seconds: per(6, 2, 12), rate: per(0.3, 0.2, 0.9), haste: per(2, 1, 5) },
  gives: ['hasted'],
  stats: () => ({ 'rip.time': { mul: 0 } }),
  on: {
    steal(c, ev) {
      // Each stack of haste is a little more walking speed.
      for (let i = 0; i < c.v.haste; i++) c.do.apply(ev.titan, 'hasted', { seconds: c.v.seconds });
      c.do.buff('titan.fireRate', { mul: 1 + c.v.rate, seconds: c.v.seconds });
    },
  },
});
