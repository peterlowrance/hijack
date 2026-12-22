import { glue, per } from '../../core/define';

export default glue({
  name: 'Road Runner',
  text: 'Keep moving faster than {speed} metres a second, by sliding or dashing, and touching the ground does not end your steal chain.',
  values: { speed: per(12.5, -1, 10.5) },
  change: {
    touch(c, touch) {
      if (c.find.speed() >= c.v.speed) touch.breaksChain = false;
    },
  },
});
