import { boon, per } from '../../core/define';

export default boon('move', 'fire', {
  name: 'Skid Mark',
  text: 'Sliding leaves a trail of fire {radius} metres to each side that burns for {seconds} seconds. Enemies standing in it catch fire.',
  values: { radius: per(1.5, 0.5, 3.5), seconds: per(3, 1, 6) },
  gives: ['burning', 'zone'],
  on: {
    step(c, ev) {
      if (ev.mode !== 'slide') return;
      c.do.zone(ev.at, { radius: c.v.radius, seconds: c.v.seconds, every: 0.5, inside: (them) => c.do.apply(them, 'burning') });
    },
  },
});
