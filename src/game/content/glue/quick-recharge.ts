import { glue, per } from '../../core/define';

export default glue({
  name: 'Quick Recharge', plain: true,
  text: 'Your titan\'s power is ready {less%} sooner.',
  values: { less: per(0.25, 0.1, 0.55) },
  stats: (v) => ({ 'titan.recharge': { mul: 1 - v.less } }),
});
