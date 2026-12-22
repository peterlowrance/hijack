import { boon, per } from '../../core/define';
import { STATUS } from '../../core/status';
import { dist, lerp } from '../../core/vec';

export default boon('move', 'frost', {
  name: 'Cold Shoulder',
  text: 'Dash past enemies to freeze soldiers within {reach} metres solid for {seconds} seconds. A titan freezes after {passes} passes.',
  values: { reach: per(2.5, 0.75, 5), seconds: per(2, 0.75, 4.25), passes: per(4, -1, 2) },
  gives: ['frozen', 'shatter'],
  on: {
    dash(c, ev) {
      const passed = c.find.near(lerp(ev.from, ev.to, 0.5), dist(ev.from, ev.to) / 2 + c.body.radius + c.v.reach);
      c.do.apply(passed, 'frozen', { buildup: STATUS.frozen.need.titan / c.v.passes, seconds: c.v.seconds });
    },
  },
});
