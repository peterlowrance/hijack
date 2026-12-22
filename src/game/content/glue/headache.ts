import { glue, per } from '../../core/define';

export default glue({
  name: 'Headache',
  text: 'Everything you do to an enemy titan fills its STUN bar {more%} faster, and it stays stunned {longer} seconds longer.',
  values: { more: per(0.4, 0.3, 1.5), longer: per(1.5, 1, 5) },
  stats: (v) => ({ 'stun.power': { mul: 1 + v.more }, 'stun.seconds': { add: v.longer } }),
});
