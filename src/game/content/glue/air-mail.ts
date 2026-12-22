import { middle } from '../../collision/capsule';
import { glue, per } from '../../core/define';
import type { Actor } from '../../core/types';
import { dist, sub } from '../../core/vec';

export default glue({
  name: 'Air Mail',
  text: 'Kill an enemy while you are in the air and the shot flies on from its body into {count} more, up to {range} metres apart.',
  values: { count: per(1, 1, 4), range: per(14, 3, 24) },
  on: {
    kill(c, ev) {
      if (c.body.grounded || ev.proc <= 0 || (ev.action !== 'gun' && ev.action !== 'titan')) return;
      let from = middle(ev.target);
      const done: Actor[] = [];
      while (done.length < c.v.count) {
        const next = c.find.near(from, c.v.range, undefined, done).find((t) => c.find.sees(from, middle(t)));
        if (!next) return;
        done.push(next);
        const to = middle(next);
        // Blows land later, so the ray still passes through the bodies this shot has already been through.
        for (const hit of c.do.ray(from, sub(to, from), { range: dist(from, to) + 1, radius: 0.1, pierce: done.length })) {
          if (hit.target === next) c.do.hit(next, ev.base, { at: hit.at, weak: hit.weak });
        }
        from = to;
      }
    },
  },
});
