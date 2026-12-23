import { glue, per } from '../../core/define';

export default glue({
  name: 'Big Explosions', plain: true,
  text: 'All your explosions are {more%} bigger.',
  values: { more: per(0.25, 0.15, 0.7) },
  stats: (v) => ({ 'blast.radius': { mul: 1 + v.more } }),
});
