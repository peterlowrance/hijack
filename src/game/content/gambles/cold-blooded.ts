import { gamble, per } from '../../core/define';

export default gamble({
  name: 'Cold Blooded',
  text: 'Frozen enemies take {bonus%} more damage. You fire {slow%} slower.',
  values: { longer: per(2, 0.5, 3), bonus: per(1, 0.5, 2), slow: per(0.15, 0.05, 0.25) },
  needs: ['frozen'],
  stats: (v) => ({ 'gun.fireRate': { mul: 1 - v.slow }, 'titan.fireRate': { mul: 1 - v.slow } }),
  change: {
    hit(c, hit) { if (hit.target.status.has('frozen')) hit.mul *= 1 + c.v.bonus; },
    status(c, status) { if (status.status === 'frozen') status.seconds *= c.v.longer; },
  },
});
