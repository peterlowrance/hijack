import { glue, per } from '../../core/define';

export default glue({
  name: 'Chisel',
  text: 'Every {hits} weapon hits on one enemy melt its armour. Each layer makes it take 25% more damage for {seconds} seconds. Most layers: {layers}.',
  values: { hits: per(5, -1, 3), layers: per(1, 1, 3), seconds: per(6, 1.5, 10) },
  gives: ['melted'],
  state: () => ({ hits: new Map<number, number>() }),
  on: {
    hit(c, ev) {
      // Your own trigger only: arcs, blasts and other upgrades do not count.
      if (ev.cause?.depth || !ev.target.alive) return;
      const n = (c.state.hits.get(ev.target.id) ?? 0) + 1;
      c.state.hits.set(ev.target.id, n < c.v.hits ? n : 0);
      if (n >= c.v.hits && (ev.target.status.get('melted')?.stacks ?? 0) < c.v.layers) c.do.apply(ev.target, 'melted', { seconds: c.v.seconds });
    },
  },
});
