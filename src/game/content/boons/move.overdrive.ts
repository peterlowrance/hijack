import { boon, per } from '../../core/define';

export default boon('move', 'overdrive', {
  name: 'Second Gear',
  text: 'Extra dashes on foot: {extra}. Every dash also makes you run faster for {seconds} seconds, even in a titan.',
  values: { extra: per(1, 1, 4), seconds: per(2.5, 0.75, 5) },
  gives: ['hasted'],
  stats: (v) => ({ 'dash.charges': { add: v.extra } }),
  on: {
    dash(c) {
      c.do.apply(c.body, 'hasted', { seconds: c.v.seconds });
    },
  },
});
