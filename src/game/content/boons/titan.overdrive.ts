import { boon, per } from '../../core/define';
import { arms } from '../../core/use';

/** Seconds between two notches of speed. */
const NOTCH = 0.25;

export default boon('titan', 'overdrive', {
  name: 'Spin Up',
  text: 'Keep firing and your titan weapon shoots faster and faster: {top%} faster after {seconds} seconds.',
  values: { top: per(0.6, 0.3, 1.5), seconds: per(2.5) },
  gives: ['hasted'],
  state: () => ({ spinning: false }),
  on: {
    shot(c, ev) {
      if (ev.action !== 'titan' || c.state.spinning) return;
      c.state.spinning = true;
      const notches = Math.round(c.v.seconds / NOTCH), mul = (1 + c.v.top) ** (1 / notches);
      let held = 0, idle = 0;
      const notch = (): void => {
        const body = c.me.body;
        // A charged weapon lets go of the trigger to fire, so one quiet notch is forgiven.
        idle = body.intent.fire || (body.intent.arms && arms(body).length) ? 0 : idle + 1;
        if (body.kind === 'pilot' || idle > 1) {
          c.state.spinning = false;
          return;
        }
        if (!idle) {
          c.do.buff('titan.fireRate', { mul, seconds: NOTCH * 2.5, max: notches });
          if (++held === notches) c.do.apply(body, 'hasted');
        }
        c.do.after(NOTCH, notch);
      };
      c.do.after(NOTCH, notch);
    },
  },
});
