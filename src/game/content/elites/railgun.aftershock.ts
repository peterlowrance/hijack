import { elite, per } from '../../core/define';
import { add } from '../../core/vec';

/** Marks along the beam, this far apart. */
const SPACING = 6, MARKS = 8;
const FUSE = 0.8, GAP = 0.5;

export default elite({
  name: 'Aftershock Rail',
  text: 'Each shot leaves a line of marks in the air. A moment later the whole line explodes. Explosions per line: {blasts}.',
  trick: 'The line of its shot explodes a moment later',
  values: { blasts: per(1, 1, 3), radius: per(3.5, 0.25, 4), damage: per(65, 10) },
  /** One line at a time, or a fast boss arm on the same titan would bury the arena. */
  state: () => ({ ready: 0 }),
  on: {
    shot(c, ev) {
      if (c.now < c.state.ready) return;
      // The last mark sits against whatever wall stops the line.
      const marks = [], length = c.find.reach(ev.at, ev.aim, MARKS * SPACING);
      for (let far = SPACING; far < length + SPACING; far += SPACING) marks.push(add(ev.at, ev.aim, Math.min(far, length)));
      const blasts = c.v.blasts, radius = c.v.radius, last = FUSE + (blasts - 1) * GAP;
      c.state.ready = c.now + last;
      for (const at of marks) c.do.mark(at, radius, FUSE);
      for (let n = 0; n < blasts; n++) {
        c.do.after(FUSE + n * GAP, () => {
          // Neighbouring marks overlap; nobody takes one blast twice.
          const struck = [];
          for (const at of marks) struck.push(...c.do.burst(at, radius, c.v.damage, { push: 6, not: struck }));
        });
      }
    },
  },
});
