import { glue, per } from '../../core/define';

export default glue({
  name: 'Tough Titans', plain: true,
  text: 'Your titans take {less%} less damage.',
  values: { less: per(0.2, 0.1, 0.4) },
  stats: (v) => ({ 'titan.armour': { mul: 1 / (1 - v.less) } }),
});
