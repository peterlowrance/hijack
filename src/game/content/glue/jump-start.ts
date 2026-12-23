import { glue, per } from '../../core/define';

export default glue({
  name: 'Jump Start',
  text: 'Kill a shocked enemy to dash again and run faster for {seconds} seconds.',
  values: { seconds: per(3, 1.5, 8), boost: per(2, 1, 5) },
  needs: ['shocked'], gives: ['hasted'],
  on: {
    kill(c, ev) {
      if (!ev.had.includes('shocked')) return;
      c.do.refillDash();
      for (let i = 0; i < c.v.boost; i++) c.do.apply(c.body, 'hasted', { seconds: c.v.seconds });
    },
  },
});
