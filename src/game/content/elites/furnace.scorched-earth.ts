import { elite, per } from '../../core/define';

/** A patch every third footstep: 4.5 m, so they overlap. */
const STRIDES = 3;

export default elite({
  name: 'Scorched Earth',
  text: 'This titan leaves fire where it walks, burning for {seconds} seconds. Its ult leaves the whole area on fire.',
  trick: 'It leaves fire wherever it walks',
  values: { seconds: per(3, 1.5, 6), radius: per(2.5, 0.5, 3.5) },
  gives: ['burning', 'zone'],
  state: () => ({ strides: 0 }),
  on: {
    step(c, ev) {
      if (c.state.strides++ % STRIDES) return;
      c.do.zone(ev.at, { radius: c.v.radius, seconds: c.v.seconds, inside: (them) => c.do.apply(them, 'burning') });
    },
    ultStrike(c, ev) {
      if (ev.index === 0) c.do.zone(ev.at, { radius: ev.radius, seconds: c.v.seconds * 2, inside: (them) => c.do.apply(them, 'burning') });
    },
  },
});
