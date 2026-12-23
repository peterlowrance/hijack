import { glue, per } from '../../core/define';

export default glue({
  name: 'Popsicle',
  text: 'Killing a frozen enemy heals you {heal} health.',
  values: { heal: per(6, 4, 18) },
  needs: ['frozen'],
  on: { shatter(c) { c.do.heal(c.v.heal); } },
});
