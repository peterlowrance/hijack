import { gamble, per } from '../../core/define';

export default gamble({
  name: 'All or Nothing',
  text: '+{bonus%} damage for each titan in your chain. Without a chain, -{penalty%}.',
  values: { bonus: per(0.25, 0.1, 0.45), penalty: per(0.25, 0.1, 0.45) },
  change: { hit(c, hit) { hit.mul *= c.me.chain ? 1 + c.v.bonus * c.me.chain : 1 - c.v.penalty; } },
});
