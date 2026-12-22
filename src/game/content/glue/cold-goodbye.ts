import { glue, per } from '../../core/define';

export default glue({
  name: 'Cold Goodbye',
  text: 'The last shot in a gun magazine freezes the enemy it hits and {count} more within {radius} metres of it. Titans take several.',
  values: { count: per(1, 1, 5), radius: per(4.5, 0.75, 7.5) },
  gives: ['frozen'],
  on: {
    hit(c, ev) {
      if (!ev.lastInMag) return;
      // Build-up, not a flat freeze: a titan needs several of these.
      c.do.apply(ev.target, 'frozen', { buildup: 1 });
      for (const t of c.find.near(ev.target.pos, c.v.radius, c.v.count, [ev.target])) c.do.apply(t, 'frozen', { buildup: 1 });
    },
  },
});
