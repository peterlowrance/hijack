import { boon, per } from '../../core/define';
import { copy } from '../../core/vec';

export default boon('eject', 'fire', {
  name: 'Burn Notice',
  text: 'Your exploding titan leaves a crater that burns for {seconds} seconds, setting fire to anyone within {radius} metres.',
  values: { seconds: per(6, 3, 15), radius: per(8, 2, 14) },
  gives: ['burning', 'zone'],
  on: {
    crash(c, ev) {
      // Each half second inside adds another flame, so standing in it gets worse fast.
      c.do.zone(copy(ev.at), {
        radius: c.v.radius, seconds: c.v.seconds, every: 0.5,
        inside: (them) => c.do.apply(them, 'burning'),
      });
    },
  },
});
