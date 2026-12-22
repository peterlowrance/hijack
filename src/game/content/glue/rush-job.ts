import { glue, per } from '../../core/define';

export default glue({
  name: 'Rush Job',
  text: 'Empty a magazine while you are sped up by haste and the reload is {cut%} shorter.',
  values: { cut: per(0.5, 0.15, 0.8) },
  needs: ['hasted'],
  on: {
    shot(c, ev) {
      // Only has to last until the reload starts, on the next tick.
      if (ev.lastInMag && c.find.has(c.body, 'hasted')) c.do.buff('gun.reload', { mul: 1 - c.v.cut, seconds: 0.25 });
    },
  },
});
