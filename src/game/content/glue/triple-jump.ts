import { glue, per } from '../../core/define';

export default glue({
  name: 'Triple Jump', plain: true,
  text: 'Extra jumps in the air: {extra}.',
  values: { extra: per(1, 1, 2) },
  stats: (v) => ({ 'jump.air': { add: v.extra } }),
});
