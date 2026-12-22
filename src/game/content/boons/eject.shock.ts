import { boon, per } from '../../core/define';
import { copy } from '../../core/vec';

/** Seconds between volleys, and how far one bolt splashes. */
const EVERY = 0.5;
const SPLASH = 2.5;

export default boon('eject', 'shock', {
  name: 'Storm Front',
  text: 'Where your titan blows up, a lightning storm hangs for {seconds} seconds, striking {bolts} enemies at a time.',
  values: { seconds: per(4, 1, 7), bolts: per(2, 1, 5), radius: per(12, 2, 18), damage: per(45, 15, 90) },
  gives: ['shocked', 'zone'],
  on: {
    crash(c, ev) {
      c.do.zone(copy(ev.at), {
        radius: c.v.radius, seconds: c.v.seconds, every: EVERY,
        inside(them) {
          for (let i = 0; i < c.v.bolts && them.length; i++) {
            const [t] = them.splice(Math.floor(c.random() * them.length), 1);
            c.do.apply(c.do.burst(t.pos, SPLASH, c.v.damage), 'shocked');
          }
        },
      });
    },
  },
});
