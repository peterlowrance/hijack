import { part, per } from '../../core/define';
import { add, vec } from '../../core/vec';
import { blast, isMachine } from './distiller.kit/kit';

const REACH = 36;
const RADIUS = 3.5;
/** Seconds the ground bubbles before it bursts, and between two geysers. */
const BUBBLES = 0.7;
const GAP = 0.3;
const THROW = 16;

export default part({
  boss: 'distiller', slot: 'core',
  name: 'Boiling Core',
  text: 'Your ults crack the ground open. {geysers} boiling geysers burst up under enemies up to 36 metres away, one after another, and throw soldiers sky-high.',
  values: { geysers: per(6, 3, 18), damage: per(50, 15) },
  on: {
    ultStrike(c, ev) {
      const done = new Set<number>();
      for (let i = 0; i < c.v.geysers; i++) {
        c.do.after(0.3 + i * GAP, () => {
          const near = c.find.near(ev.at, REACH);
          if (!near.length) return;
          // Everyone gets one before anyone gets a second.
          let t = near.find((a) => !done.has(a.id));
          if (!t) { done.clear(); t = near[0]; }
          done.add(t.id);
          // Where they stand now: whoever keeps moving gets away.
          const at = c.find.floor(add(t.pos, vec(0, 0.5, 0)));
          if (!at) return;
          c.do.mark(at, RADIUS, BUBBLES);
          c.do.after(BUBBLES, () => {
            for (const got of blast(c.do, at, RADIUS, c.v.damage)) if (!isMachine(got)) c.do.launch(got, vec(got.vel.x, THROW, got.vel.z));
          });
        });
      }
    },
  },
});
