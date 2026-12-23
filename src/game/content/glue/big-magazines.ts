import { glue, per } from '../../core/define';

export default glue({
  name: 'Big Magazines', plain: true,
  text: 'Your guns hold {more%} more ammo.',
  values: { more: per(0.5, 0.5, 2) },
  stats: (v) => ({ 'gun.mag': { mul: 1 + v.more } }),
});
