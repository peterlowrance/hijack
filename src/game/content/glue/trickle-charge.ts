import { glue, per } from '../../core/define';

export default glue({
  name: 'Trickle Charge',
  text: 'Stay unhurt for 4 seconds, on foot or in a titan, and you get back {heal} health every second until something hurts you.',
  values: { heal: per(2, 1.5, 5) },
  stats: (v) => ({ 'health.regen': { add: v.heal } }),
});
