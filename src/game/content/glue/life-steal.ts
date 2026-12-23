import { glue, per } from '../../core/define';

export default glue({
  name: 'Life Steal', plain: true,
  text: 'Every kill heals you {heal} health.',
  values: { heal: per(2, 1, 5) },
  on: { kill(c) { c.do.heal(c.v.heal); } },
});
