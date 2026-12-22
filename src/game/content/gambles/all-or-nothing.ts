import { gamble, per } from '../../core/define';

export default gamble({
  name: 'All or Nothing',
  text: 'Each titan in your steal chain adds {bonus%} more damage. Without a chain, before you steal or once you land, you do {penalty%} less damage.',
  values: { bonus: per(0.25, 0.1, 0.45), penalty: per(0.25, 0.1, 0.45) },
  change: { hit(c, hit) { hit.mul *= c.me.chain ? 1 + c.v.bonus * c.me.chain : 1 - c.v.penalty; } },
});
