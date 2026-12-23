import { elite, per } from '../../core/define';

/** A pause this long counts as letting go of the trigger. */
const PAUSE = 0.35;

export default elite({
  name: 'Overspun Barrels',
  text: 'After {shots} shots in a row, this titan sprays {streams} streams of bullets at once.',
  trick: 'It soon fires two streams of bullets at once',
  values: { shots: per(10, -2, 6), streams: per(2, 1, 4) },
  state: () => ({ run: 0, last: 0 }),
  on: {
    shot(c) {
      const s = c.state;
      s.run = c.now - s.last > PAUSE ? 1 : s.run + 1;
      s.last = c.now;
    },
    steal(c) { c.state.run = 0; },
  },
  change: {
    shot(c, shot) { if (c.state.run >= c.v.shots && c.now - c.state.last <= PAUSE) shot.count *= c.v.streams; },
  },
});
