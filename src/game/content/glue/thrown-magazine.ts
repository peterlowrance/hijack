import { glue, per } from '../../core/define';

export default glue({
  name: 'Thrown Magazine',
  text: 'The last shot in a gun magazine throws the empty magazine too. It cuts through every enemy in its way for {damage} damage and bounces off walls. Bounces: {bounces}.',
  values: { bounces: per(2, 1, 6), damage: per(45, 20, 125) },
  on: {
    shot(c, ev) {
      if (ev.action !== 'gun' || !ev.lastInMag) return;
      c.do.shoot(ev.at, ev.aim, {
        speed: 42, gravity: 5, radius: 0.5, seconds: 2.5, pierce: 99, bounces: c.v.bounces,
        land(target, at, weak) { if (target) c.do.hit(target, c.v.damage, { at, weak }); },
      });
    },
  },
});
