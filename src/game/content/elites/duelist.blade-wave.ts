import { elite, per } from '../../core/define';
import { turn } from '../../core/vec';

/** Radians between two waves. */
const FAN = 0.22;

export default elite({
  name: 'Blade Wave',
  text: 'Swinging this titan\'s blade also throws flying cuts that slice through every enemy in their path. Cuts per swing: {waves}.',
  trick: 'Its blade throws flying cuts',
  values: { waves: per(1, 1, 3), damage: per(75, 15) },
  state: () => ({ ready: 0 }),
  on: {
    shot(c, ev) {
      if (c.now < c.state.ready) return;
      c.state.ready = c.now + 0.4;
      const waves = c.v.waves, damage = c.v.damage;
      for (let i = 0; i < waves; i++) {
        c.do.shoot(ev.at, turn(ev.aim, (i - (waves - 1) / 2) * FAN), {
          speed: 38, radius: 1.8, seconds: 0.9, pierce: 12,
          land(target, at, weak) { if (target) c.do.hit(target, damage, { at, weak }); },
        });
      }
    },
  },
});
