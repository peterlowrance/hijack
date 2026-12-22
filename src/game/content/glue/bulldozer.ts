import { middle } from '../../collision/capsule';
import { glue, per } from '../../core/define';
import { norm, scale, sub } from '../../core/vec';

export default glue({
  name: 'Bulldozer',
  text: 'While you are sped up by haste, running past an enemy within {radius} metres hurts it and throws it out of your way.',
  values: { radius: per(2, 0.75, 4), damage: per(35, 15, 80), shove: per(9, 3, 18) },
  needs: ['hasted'],
  state: () => ({ struck: new Set<number>() }),
  on: {
    step(c, ev) {
      if (!c.find.has(c.body, 'hasted')) return;
      for (const t of c.find.near(ev.at, c.v.radius, 6)) {
        if (c.state.struck.has(t.id)) continue;
        c.state.struck.add(t.id);
        c.do.after(1, () => c.state.struck.delete(t.id));
        const away = norm(sub(middle(t), ev.at));
        away.y = 0.4;
        // A shove, not a weapon hit: it sets off nothing that answers `hit`.
        c.do.hit(t, c.v.damage, { proc: 0, push: scale(away, c.v.shove) });
      }
    },
  },
});
