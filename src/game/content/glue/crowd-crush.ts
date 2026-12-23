import { glue, per } from '../../core/define';

export default glue({
  name: 'Crowd Crush',
  text: 'Enemies you pull crash together: {damage} damage for every other enemy pulled.',
  values: { damage: per(20, 8, 52), most: per(4, 2, 10), radius: per(3, 0.75, 6) },
  needs: ['pulled'],
  on: {
    pull(c, ev) {
      if (ev.targets.length < 2) return;
      // Long enough for the drag to bring them together.
      c.do.after(0.5, () => {
        const extra = Math.min(c.v.most, ev.targets.filter((t) => t.alive).length - 1);
        if (extra > 0) c.do.burst(ev.at, c.v.radius, c.v.damage * extra);
      });
    },
  },
});
