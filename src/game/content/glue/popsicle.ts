import { glue, per } from '../../core/define';

export default glue({
  name: 'Popsicle',
  text: 'Every frozen enemy you break or kill gives you back {heal} health.',
  values: { heal: per(6, 4, 18) },
  needs: ['frozen'],
  on: { shatter(c) { c.do.heal(c.v.heal); } },
});
