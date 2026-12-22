import { glue, per } from '../../core/define';

export default glue({
  name: 'Rush Job',
  text: 'Empty a magazine while you are sped up by haste, and reloading is {cut%} shorter for the next {window} seconds.',
  values: { cut: per(0.5, 0.15, 0.8), window: per(3) },
  needs: ['hasted'],
  on: {
    shot(c, ev) {
      if (ev.lastInMag && c.find.has(c.body, 'hasted')) c.do.buff('gun.reload', { mul: 1 - c.v.cut, seconds: c.v.window });
    },
  },
});
