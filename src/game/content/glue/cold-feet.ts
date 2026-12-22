import { glue, per } from '../../core/define';

export default glue({
  name: 'Cold Feet',
  text: 'Frozen enemies count as airborne: land within {radius} metres of one, or steal a frozen titan, and your steal chain carries on.',
  values: { radius: per(12, 4, 24) },
  needs: ['frozen'],
  change: {
    touch(c, touch) { if (c.find.with('frozen', touch.at, c.v.radius, 1).length) touch.breaksChain = false; },
    steal(_, steal) { if (steal.had.includes('frozen')) steal.chain = Math.max(steal.chain, steal.lost + 1); },
  },
});
