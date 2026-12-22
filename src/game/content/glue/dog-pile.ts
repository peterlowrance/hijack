import { glue, per } from '../../core/define';

export default glue({
  name: 'Dog Pile',
  text: 'Every {count} kills, the last body drags every enemy within {radius} metres onto it.',
  values: { count: per(5, -1, 3), radius: per(8, 2.5, 14) },
  gives: ['pulled'],
  state: () => ({ kills: 0 }),
  on: {
    kill(c, ev) {
      if (++c.state.kills < c.v.count) return;
      c.state.kills = 0;
      c.do.pull(ev.target.pos, { radius: c.v.radius });
    },
  },
});
