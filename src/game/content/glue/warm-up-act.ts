import { glue, per } from '../../core/define';

export default glue({
  name: 'Warm-up Act',
  text: 'For {seconds} seconds after a glory kill, everything you do to a titan fills its STUN bar {more%} faster.',
  values: { seconds: per(8, 2, 16), more: per(0.6, 0.4, 2) },
  on: { kill(c, ev) { if (ev.source === 'glory') c.do.buff('stun.power', { mul: 1 + c.v.more, seconds: c.v.seconds }); } },
});
