import { part, per } from '../../core/define';
import { forward, len, norm, sub, vec } from '../../core/vec';
import { blast } from './distiller.kit/kit';

/** Already going up faster than this, as after an eject, a jump adds no height. */
const LAUNCH = 14;
/** A titan's leap. */
const UP = 17, AHEAD = 16;
const BIG = 2;

export default part({
  boss: 'distiller', slot: 'legs',
  name: 'Kettle Legs',
  text: 'Your jumps blast off on steam: {higher%} higher, scalding enemies within {radius} metres below. In a titan, every dash ends in a flying leap that comes down boiling.',
  values: { higher: per(0.8, 0.3, 2), radius: per(3.5, 0.75, 6.5), damage: per(30, 12) },
  /** The titan now in the middle of a leap. */
  state: () => ({ leaping: 0 }),
  on: {
    jump(c) {
      const { body } = c, { vel } = body;
      if (vel.y < LAUNCH) c.do.launch(body, vec(vel.x, vel.y * Math.sqrt(1 + c.v.higher), vel.z));
      blast(c.do, body.pos, c.v.radius, c.v.damage, { push: 6 });
    },
    dash(c, ev) {
      const { body } = c;
      if (body.size === 'pilot' || c.state.leaping === body.id) return;
      const line = sub(ev.to, ev.from);
      line.y = 0;
      const way = len(line) > 0.1 ? norm(line) : forward(body.intent.yaw);
      blast(c.do, body.pos, c.v.radius, c.v.damage, { push: 6 });
      c.do.launch(body, vec(way.x * AHEAD, UP, way.z * AHEAD));
      c.state.leaping = body.id;
    },
    land(c, ev) {
      const leapt = c.state.leaping === c.body.id;
      c.state.leaping = 0;
      if (!leapt) return;
      blast(c.do, ev.at, c.v.radius * BIG, c.v.damage * 1.5, { push: 11 });
    },
  },
  ai: { range: [12, 32], warn: 0.7, cooldown: 8 },
});
