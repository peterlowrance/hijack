import { glue, per } from '../../core/define';

export default glue({
  name: 'Fast Trigger', plain: true,
  text: 'Your guns fire {more%} faster.',
  values: { more: per(0.2, 0.15, 0.5) },
  stats: (v) => ({ 'gun.fireRate': { mul: 1 + v.more } }),
});
