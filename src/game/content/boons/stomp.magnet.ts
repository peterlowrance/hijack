import { boon, per } from '../../core/define';
import { copy } from '../../core/vec';

/** Seconds the drag takes, and when the second blow lands. */
const DRAG = 0.5;
const SLAM = 0.7;

export default boon('stomp', 'magnet', {
  name: 'Gather Round',
  text: 'Stomps drag soldiers within {radius} metres to your feet, then slam the whole pile.',
  values: { radius: per(10, 2.5, 18), damage: per(60, 25, 160) },
  gives: ['pulled'],
  on: {
    stomp(c, ev) {
      const at = copy(ev.at), slam = ev.radius;
      c.do.pull(at, { radius: c.v.radius, speed: c.v.radius / DRAG });
      c.do.after(SLAM, () => c.do.burst(at, slam, c.v.damage));
    },
  },
});
