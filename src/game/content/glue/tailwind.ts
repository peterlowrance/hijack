import { glue, per } from '../../core/define';

export default glue({
  name: 'Tailwind',
  text: 'Every {metres} metres of wall-running or sliding adds a stack of haste, which makes you run faster, up to 5. It lasts {seconds} seconds.',
  values: { metres: per(6, -1.5, 3), seconds: per(4, 1, 7) },
  gives: ['hasted'],
  state: () => ({ covered: 0 }),
  on: {
    step(c, ev) {
      if (ev.mode !== 'wallrun' && ev.mode !== 'slide') return;
      // One fact is 1.5 m.
      c.state.covered += 1.5;
      if (c.state.covered < c.v.metres) return;
      c.state.covered = 0;
      c.do.apply(c.body, 'hasted', { seconds: c.v.seconds });
    },
  },
});
