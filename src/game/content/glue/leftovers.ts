import { glue, per } from '../../core/define';
import type { StatusId } from '../../core/vocab';

export default glue({
  name: 'Leftovers',
  text: 'Kill an enemy that is burning, frozen, shocked, pulled or melted and your next {count} weapon hits pass that on.',
  values: { count: per(2, 2, 10) },
  needsAny: ['burning', 'frozen', 'shocked', 'pulled', 'melted'],
  state: () => ({ carried: [] as StatusId[], left: 0 }),
  on: {
    kill(c, ev) {
      const carried = ev.had.filter((s) => s !== 'hasted');
      if (!carried.length) return;
      c.state.carried = carried;
      c.state.left = c.v.count;
    },
    hit(c, ev) {
      if (c.state.left <= 0 || ev.cause?.depth || !ev.target.alive) return;
      c.state.left--;
      for (const id of c.state.carried) c.do.apply(ev.target, id, { buildup: 1 });
    },
  },
});
