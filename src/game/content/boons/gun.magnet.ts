import { boon, per } from '../../core/define';

export default boon('gun', 'magnet', {
  name: 'Last Call',
  text: 'The last shot in your magazine drags every soldier within {radius} metres of whatever it hits into one pile.',
  values: { radius: per(6, 2, 12) },
  gives: ['pulled'],
  // One pile per last shot, however many pellets or bodies it hits.
  state: () => ({ armed: false }),
  on: {
    shot(c, ev) {
      if (ev.action === 'gun' && ev.lastInMag) c.state.armed = true;
    },
    hit(c, ev) {
      if (ev.action !== 'gun' || !ev.lastInMag || !c.state.armed) return;
      c.state.armed = false;
      c.do.pull(ev.target.pos, { radius: c.v.radius, speed: 18 });
    },
  },
});
