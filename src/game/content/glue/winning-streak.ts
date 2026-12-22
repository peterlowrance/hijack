import { glue, per } from '../../core/define';

export default glue({
  name: 'Winning Streak',
  text: 'Steal a second titan without touching the ground and your titan fires extra bullets and rockets side by side, for as long as that steal chain lasts. Extra shots: {extra}.',
  values: { extra: per(1, 1, 3) },
  change: {
    shot(c, shot) {
      if (shot.action === 'titan' && c.me.chain >= 2) shot.count += c.v.extra;
    },
  },
});
