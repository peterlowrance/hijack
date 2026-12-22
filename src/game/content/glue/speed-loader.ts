import { glue, per } from '../../core/define';

export default glue({
  name: 'Speed Loader',
  text: 'A glory kill reloads both your guns at once, and they fire {rate%} faster for {seconds} seconds.',
  values: { rate: per(0.25, 0.15, 0.85), seconds: per(4, 1, 8) },
  on: {
    kill(c, ev) {
      if (ev.source !== 'glory') return;
      c.do.reload();
      c.do.buff('gun.fireRate', { mul: 1 + c.v.rate, seconds: c.v.seconds });
    },
  },
});
