import { duo, per } from '../../core/define';

export default duo('magnet', 'overdrive', {
  name: 'Return to Sender',
  text: 'After a dash, shots bounce off you for {seconds} seconds. Bullets and rockets fly back where you look, for {damage} damage, and drag in whoever is near the enemy they hit.',
  values: { seconds: per(0.6, 0.25, 1.6), damage: per(25, 12, 73), radius: per(4, 1, 8) },
  gives: ['pulled'],
  on: {
    dash(c) {
      c.do.deflect({
        seconds: c.v.seconds,
        land(target, at, weak) {
          if (!target) return;
          c.do.hit(target, c.v.damage, { at, weak });
          // A whole burst often comes back at one enemy: drag its neighbours in once, not per bullet.
          if (!c.find.has(target, 'pulled')) c.do.pull(target.pos, { radius: c.v.radius });
        },
      });
    },
  },
});
