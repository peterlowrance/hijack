import { glue, per } from '../../core/define';

export default glue({
  name: 'Fast Feet', plain: true,
  text: 'Run {more%} faster.',
  values: { more: per(0.15, 0.1, 0.35) },
  stats: (v) => ({ 'move.speed': { mul: 1 + v.more } }),
});
