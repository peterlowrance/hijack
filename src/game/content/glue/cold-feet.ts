import { glue } from '../../core/define';

export default glue({
  name: 'Cold Feet',
  text: 'Frozen enemies count as airborne: land beside one, or steal a frozen titan, and your steal chain carries on.',
  values: {},
  needs: ['frozen'],
  change: {
    touch(c, touch) { if (c.find.with('frozen', touch.at, 4).length) touch.breaksChain = false; },
    steal(_, steal) { if (steal.had.includes('frozen')) steal.chain = Math.max(steal.chain, steal.lost + 1); },
  },
});
