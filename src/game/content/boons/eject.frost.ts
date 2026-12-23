import { boon, per } from '../../core/define';

export default boon('eject', 'frost', {
  name: 'Flash Freeze',
  text: 'Enemies that survive your exploding titan freeze for {seconds} seconds.',
  values: { seconds: per(4, 1, 7), reach: per(3, 2, 9) },
  gives: ['frozen'],
  on: {
    crash(c, ev) {
      // Heard after the blast has landed, so only the living are found.
      c.do.apply(c.find.near(ev.at, ev.radius + c.v.reach), 'frozen', { seconds: c.v.seconds });
    },
  },
});
