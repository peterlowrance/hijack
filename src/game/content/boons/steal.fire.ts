import { boon, per } from '../../core/define';

export default boon('steal', 'fire', {
  name: 'House Warming',
  text: 'Titans you hack burn everyone close to them for {seconds} seconds.',
  values: { radius: per(7, 1.5, 13), seconds: per(8, 4, 24) },
  gives: ['burning', 'zone'],
  on: {
    steal(c, ev) {
      c.do.zone(ev.titan, { radius: c.v.radius, seconds: c.v.seconds, inside: (them) => c.do.apply(them, 'burning') });
    },
  },
});
