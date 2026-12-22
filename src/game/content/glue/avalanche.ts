import { glue, per } from '../../core/define';

export default glue({
  name: 'Avalanche',
  text: 'Breaking or killing a frozen enemy throws ice over up to {count} others within {radius} metres and freezes them. Titans take several doses.',
  values: { count: per(2, 1, 6), radius: per(6, 1, 10) },
  needs: ['frozen'], gives: ['frozen'],
  state: () => ({ ready: 0 }),
  on: {
    shatter(c, ev) {
      // One slide at a time: a whole crowd breaking at once is one avalanche, not twenty.
      if (c.now < c.state.ready) return;
      c.state.ready = c.now + 0.25;
      let left = c.v.count;
      for (const t of c.find.near(ev.at, c.v.radius)) {
        if (t === ev.target || c.find.has(t, 'frozen')) continue;
        c.do.apply(t, 'frozen', { buildup: 1 });
        if (--left <= 0) return;
      }
    },
  },
});
