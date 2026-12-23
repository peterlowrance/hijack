import { glue, per } from '../../core/define';

export default glue({
  name: 'Headache', plain: true,
  text: 'Stun titans {more%} faster, and for longer.',
  values: { more: per(0.4, 0.3, 1.5), longer: per(1.5, 1, 5) },
  stats: (v) => ({ 'stun.power': { mul: 1 + v.more }, 'stun.seconds': { add: v.longer } }),
});
