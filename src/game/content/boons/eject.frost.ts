import { boon, per } from '../../core/define';

export default boon('eject', 'frost', {
  name: 'Flash Freeze',
  text: 'Enemies who survive your exploding titan freeze solid for {seconds} seconds, even {reach} metres past the blast. Titans thaw sooner.',
  values: { seconds: per(4, 1, 7), reach: per(3, 2, 11) },
  gives: ['frozen'],
  on: {
    crash(c, ev) {
      // Heard after the blast has landed, so only the living are found.
      c.do.apply(c.find.near(ev.at, ev.radius + c.v.reach), 'frozen', { seconds: c.v.seconds });
    },
  },
});
