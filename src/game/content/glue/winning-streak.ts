import { glue, per } from '../../core/define';

export default glue({
  name: 'Winning Streak',
  text: 'Hack a second titan before you land and it fires {extra} extra shots at once.',
  values: { extra: per(1, 1, 3) },
  change: {
    shot(c, shot) {
      if (shot.action === 'titan' && c.me.chain >= 2) shot.count += c.v.extra;
    },
  },
});
