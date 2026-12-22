import { part, per } from '../../core/define';
import { add, forward, scale, vec, yawOf } from '../../core/vec';

const SECONDS = 0.75;
/** Starts a little to the left of the aim, so whatever you face is struck first. */
const LEAD = 1;
/** The chain sweeps at knee height for a titan: a pilot can jump it. */
const HEIGHT = 1.1;
const THICK = 0.6;

export default part({
  boss: 'icebreaker', slot: 'arm',
  name: 'Anchor Swing',
  text: 'Every titan you steal gets an anchor on a chain. It swings in a full circle, {radius} metres out, and hurls soldiers away. Double damage to titans.',
  values: { radius: per(10, 2, 16), damage: per(80, 25) },
  weapon: {
    trigger: 'auto', rate: 0.4, damage: 80, proc: 1,
    fire({ do: act, body, aim, v, proc }) {
      // Enough steps that nobody slips between two of them at the far end.
      const driver = body.holder, reach = v.radius + body.radius, steps = Math.ceil((Math.PI * 2 * reach) / 1.9);
      const start = yawOf(aim) + LEAD, struck = new Set<number>();
      for (let i = 0; i <= steps; i++) {
        act.after((i / steps) * SECONDS, () => {
          if (!body.alive || body.holder !== driver) return;
          const yaw = start - (i / steps) * Math.PI * 2, dir = forward(yaw);
          for (const hit of act.ray(add(body.pos, vec(0, HEIGHT, 0)), dir, { range: reach, radius: THICK, pierce: 24 })) {
            const t = hit.target;
            if (!t || struck.has(t.id)) continue;
            struck.add(t.id);
            // Thrown outwards and along with the swing.
            const push = add(add(scale(dir, 12), forward(yaw - Math.PI / 2), 9), vec(0, 8, 0));
            act.hit(t, v.damage * (t.size === 'titan' || t.size === 'boss' ? 2 : 1), { proc, at: hit.at, weak: hit.weak, push });
          }
        });
      }
    },
  },
  ai: { range: [0, 14], warn: 0.9, cooldown: 6 },
});
