import { glue, per } from '../../core/define';

export default glue({
  name: 'Siren Song',
  text: 'When your titan loses the last of its hull, it drags every enemy within {radius} metres to its feet and holds together {longer%} longer. Now enter the code.',
  values: { radius: per(12, 4, 20), longer: per(0.2, 0.2, 0.6) },
  gives: ['pulled'],
  stats: (v) => ({ 'titan.doomTime': { mul: 1 + v.longer } }),
  state: () => ({ sung: 0 }),
  on: {
    // The blow that empties the hull is heard after the titan is marked as doomed.
    hurt(c) {
      const { body } = c;
      if (!body.titan || body.doomAt === null || c.state.sung === body.id) return;
      c.state.sung = body.id;
      c.do.pull(body.pos, { radius: c.v.radius, speed: 22 });
    },
  },
});
