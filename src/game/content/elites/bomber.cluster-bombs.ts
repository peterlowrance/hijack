import { elite, per } from '../../core/define';
import { add, turn, vec, type Vec } from '../../core/vec';

export default elite({
  name: 'Cluster Bombs',
  text: 'Every bomb it throws comes with {bomblets} bomblets that explode where they land. Its ult rings the blast with twice as many.',
  trick: 'Its bombs scatter smaller bombs',
  values: { bomblets: per(2, 1, 4), radius: per(3, 0.5, 4), damage: per(50, 10) },
  state: () => ({ ready: 0 }),
  on: {
    shot(c, ev) {
      if (c.now < c.state.ready) return;
      c.state.ready = c.now + 0.6;
      for (let i = 0; i < c.v.bomblets; i++) {
        const dir = turn(ev.aim, (c.random() - 0.5) * 0.6);
        dir.y += c.random() * 0.15;
        lob(c, ev.at, dir, 22 + c.random() * 10);
      }
    },
    ultStrike(c, ev) {
      const n = c.v.bomblets * 2, from = add(ev.at, vec(0, 4, 0));
      for (let i = 0; i < n; i++) lob(c, from, turn(vec(0, 0.8, -1), (i / n) * Math.PI * 2), 14);
    },
  },
});

function lob(c: any, from: Vec, dir: Vec, speed: number): void {
  const radius = c.v.radius, damage = c.v.damage;
  c.do.shoot(from, dir, {
    speed, gravity: 18, seconds: 2, radius: 0.4,
    land: (_, at) => c.do.burst(at, radius, damage, { push: 6 }),
  });
}
