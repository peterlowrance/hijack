import { gamble, per } from '../../core/define';

export default gamble({
  name: 'Pyromaniac',
  text: '+{bonus%} damage to burning enemies, -{penalty%} to all others.',
  values: { longer: per(1.5, 0.5, 2.5), bonus: per(0.6, 0.3, 1.2), penalty: per(0.3, 0.05, 0.4) },
  needs: ['burning'],
  change: {
    hit(c, hit) { hit.mul *= hit.target.status.has('burning') ? 1 + c.v.bonus : 1 - c.v.penalty; },
    status(c, status) { if (status.status === 'burning') status.seconds *= c.v.longer; },
  },
});
