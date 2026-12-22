import { boon, per } from '../../core/define';
import { dist, lerp } from '../../core/vec';

/** How often the drag takes hold again, so they keep following as you run on. */
const REGRIP = 0.2;

export default boon('move', 'magnet', {
  name: 'Tow Truck',
  text: 'Dash past enemies to hook everyone within {reach} metres. Hooked soldiers are dragged along behind you for {seconds} seconds.',
  values: { reach: per(3.5, 1, 6), seconds: per(1, 0.4, 2.2) },
  gives: ['pulled'],
  on: {
    dash(c, ev) {
      const near = c.find.near(lerp(ev.from, ev.to, 0.5), dist(ev.from, ev.to) / 2 + c.body.radius + c.v.reach);
      // Marks them all as pulled; only soldiers are light enough to follow.
      const hooked = c.do.pull(ev.to, { radius: c.v.reach, only: near }).filter((t) => t.size === 'infantry');
      if (!hooked.length) return;
      const drag = (): void => {
        // `me.body`, not `body`: you may have climbed into a titan since.
        for (const t of hooked) if (t.alive) c.do.reel(t, c.me.body, { speed: 22, stopAt: 2.5, seconds: REGRIP });
      };
      drag();
      for (let at = REGRIP; at < c.v.seconds - 1e-6; at += REGRIP) c.do.after(at, drag);
    },
  },
});
