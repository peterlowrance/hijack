import { boon, per } from '../../core/define';

export default boon('titan', 'frost', {
  name: 'Deep Freeze',
  text: 'Your titan\'s shots freeze soldiers for {seconds} seconds. Titans take many more hits.',
  values: { seconds: per(2.5, 0.75, 5), chill: per(1, 0.5, 2.5) },
  gives: ['frozen'],
  on: {
    hit(c, ev) {
      if (ev.action === 'titan') c.do.apply(ev.target, 'frozen', { seconds: c.v.seconds, buildup: ev.proc * c.v.chill });
    },
  },
});
