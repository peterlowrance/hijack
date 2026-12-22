import { boon, per } from '../../core/define';
import type { Vec } from '../../core/vec';

/** Enough to carpet a fight, few enough to leave the zone limit to everything else. */
const PATCHES = 12;

export default boon('titan', 'fire', {
  name: 'Napalm Rounds',
  text: 'Titan weapon hits leave patches of fire {radius} metres wide on the ground for {seconds} seconds.',
  values: { radius: per(3, 1, 6), seconds: per(3, 1, 6) },
  gives: ['burning', 'zone'],
  state: () => ({ patches: [] as Vec[] }),
  on: {
    hit(c, ev) {
      if (ev.action !== 'titan') return;
      const { x, y, z } = ev.target.pos, { patches } = c.state, radius = c.v.radius / 2;
      // Ground that already burns is left alone, or one stream of bullets would stack dozens on a spot.
      if (patches.length >= PATCHES || patches.some((p) => Math.hypot(p.x - x, p.y - y, p.z - z) < radius)) return;
      const at = { x, y, z };
      patches.push(at);
      c.do.zone(at, { radius, seconds: c.v.seconds, inside: (them) => c.do.apply(them, 'burning') });
      c.do.after(c.v.seconds, () => patches.splice(patches.indexOf(at), 1));
    },
  },
});
