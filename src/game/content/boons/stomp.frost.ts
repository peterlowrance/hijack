import { boon, per } from '../../core/define';

export default boon('stomp', 'frost', {
  name: 'Cold Snap',
  text: 'Stomping a frozen enemy shatters it, spraying sharp ice over everything within {radius} metres.',
  values: { radius: per(5, 1, 9), damage: per(60, 25, 160) },
  needs: ['frozen'], gives: ['shatter'],
  on: {
    stomp(c, ev) {
      const frozen = ev.struck.filter((t) => c.find.has(t, 'frozen'));
      // The ones the stomp itself killed have shattered already; they still spray.
      c.do.shatter(frozen.filter((t) => t.alive), c.v.damage * 2);
      for (const t of frozen) c.do.burst(t.pos, c.v.radius, c.v.damage, { not: [t] });
    },
  },
});
