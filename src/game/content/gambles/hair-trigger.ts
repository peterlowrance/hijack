import { gamble, per } from '../../core/define';

export default gamble({
  name: 'Hair Trigger',
  text: 'Your guns and titan weapons fire {rate%} faster. Reloading takes {reload%} longer.',
  values: { rate: per(0.4, 0.2, 0.8), reload: per(0.6, 0.3, 1.2) },
  stats: (v) => ({
    'gun.fireRate': { mul: 1 + v.rate }, 'titan.fireRate': { mul: 1 + v.rate }, 'gun.reload': { mul: 1 + v.reload },
  }),
});
