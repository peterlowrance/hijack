import { boon, per } from '../../core/define';

export default boon('titan', 'frost', {
  name: 'Deep Freeze',
  text: 'Titan weapon hits chill enemies until they freeze solid for {seconds} seconds. Titans take many hits and thaw sooner.',
  values: { seconds: per(2.5, 0.75, 5), chill: per(1, 0.5, 2.5) },
  gives: ['frozen'],
  on: {
    hit(c, ev) {
      if (ev.action === 'titan') c.do.apply(ev.target, 'frozen', { seconds: c.v.seconds, buildup: ev.proc * c.v.chill });
    },
  },
});
