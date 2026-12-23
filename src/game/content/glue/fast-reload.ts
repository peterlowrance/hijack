import { glue, per } from '../../core/define';

export default glue({
  name: 'Fast Reload', plain: true,
  text: 'Reload {less%} faster.',
  values: { less: per(0.3, 0.15, 0.6) },
  stats: (v) => ({ 'gun.reload': { mul: 1 - v.less } }),
});
