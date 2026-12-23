import { glue, per } from '../../core/define';

export default glue({
  name: 'Trickle Charge',
  text: 'After 4 seconds unhurt, heal {heal} health a second.',
  values: { heal: per(2, 1.5, 5) },
  stats: (v) => ({ 'health.regen': { add: v.heal } }),
});
