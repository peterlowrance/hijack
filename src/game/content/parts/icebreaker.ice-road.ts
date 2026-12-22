import { part, per } from '../../core/define';
import { add, forward, len, sub, vec, type Vec } from '../../core/vec';

interface Patch { at: Vec; radius: number }

const SECONDS = 5;
/** Two chills freeze a soldier, so there is a moment to jump off. */
const CHILL = 0.6;
const EVERY = 0.4;
/** Ice lies on the ground: feet higher than this are over it. */
const HIGH = 1;

export default part({
  boss: 'icebreaker', slot: 'legs',
  name: 'Ice Road',
  text: 'Dashing shoots a road of ice {length} metres ahead, on foot or in a titan. You run {boost%} faster on it. Enemies who stand on it freeze.',
  values: { length: per(20, 6, 38), boost: per(0.4, 0.1, 0.8) },
  gives: ['frozen'],
  unlock: { how: 'Destroy Icebreaker twice.', when: (career) => (career.bossKills.icebreaker ?? 0) >= 2 },
  state: (): { road: Patch[] } => ({ road: [] }),
  on: {
    dash(c, ev) {
      const { road } = c.state, radius = c.body.size === 'pilot' ? 3.5 : 5, stride = radius * 1.4;
      const line = sub(ev.to, ev.from), flat = vec(line.x, 0, line.z), far = len(flat);
      const dir = far > 0.1 ? vec(flat.x / far, 0, flat.z / far) : forward(c.body.intent.yaw);
      let from = add(ev.to, vec(0, HIGH, 0));
      for (let i = 0; i * stride < c.v.length; i++) {
        const next = add(from, dir, i ? stride : 0);
        if (i && !c.find.sees(from, next)) return;
        from = next;
        const at = c.find.floor(next);
        if (!at) continue;
        // Races away from you, one patch after another.
        c.do.after(i * 0.07, () => {
          road.push({ at, radius });
          c.do.after(SECONDS, () => { road.shift(); });
          c.do.zone(at, {
            radius, seconds: SECONDS, every: EVERY,
            inside(them) { c.do.apply(them.filter((t) => t.pos.y - at.y < HIGH), 'frozen', { buildup: CHILL }); },
          });
        });
      }
    },
    step(c, ev) {
      const on = c.state.road.some((p) => Math.abs(ev.at.y - p.at.y) < HIGH && Math.hypot(ev.at.x - p.at.x, ev.at.z - p.at.z) < p.radius);
      if (on) c.do.buff('move.speed', { mul: 1 + c.v.boost, seconds: 0.5 });
    },
  },
  ai: { range: [8, 40], warn: 0.6, cooldown: 8 },
});
