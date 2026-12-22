import { boon, per } from '../../core/define';

export default boon('steal', 'magnet', {
  name: 'Long Arm',
  text: 'Your grapple reaches {reach%} farther. Hooking a titan drags soldiers within {radius} metres to its feet.',
  values: { reach: per(0.6, 0.3, 1.5), radius: per(6, 2, 14) },
  gives: ['pulled'],
  stats: (v) => ({ 'grapple.range': { mul: 1 + v.reach } }),
  on: {
    grapple(c, ev) {
      const t = ev.target;
      if (t && t.team !== c.me.team && (t.size === 'titan' || t.size === 'boss')) c.do.pull(t.pos, { radius: c.v.radius });
    },
  },
});
