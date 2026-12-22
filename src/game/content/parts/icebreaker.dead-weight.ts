import { part, per } from '../../core/define';
import { DT } from '../../core/tuning';

const DROP = 45;
const BOUNCE = 15;
const LEAP = 17;
/** Metres of fall that double the slam. An eject easily gets there. */
const FULL_FALL = 20;
/** Seconds between two titan leaps. */
const REST = 4;

export default part({
  boss: 'icebreaker', slot: 'legs',
  name: 'Dead Weight',
  text: 'Press slide in mid-air to drop like an anchor. The slam hits {radius} metres, up to double after a long fall, and bounces you back up. Hold stomp in a titan to leap, and land the same way.',
  values: { radius: per(4, 1, 8), damage: per(40, 15) },
  state: () => ({ who: 0, top: 0, dropping: false, leaping: false, pressed: false, rest: 0 }),
  holdsJump: true,
  move(c, intent) {
    const { body, state: s } = c, big = body.size !== 'pilot', fresh = intent.slide && !s.pressed;
    s.pressed = intent.slide;
    if (s.rest > 0) s.rest -= DT;
    // Climbing into a titan halfway through a drop is not a landing.
    if (s.who !== body.id) { s.who = body.id; s.top = body.pos.y; s.dropping = s.leaping = false; s.rest = 0; }

    if (!body.grounded) {
      s.top = Math.max(s.top, body.pos.y);
      if (s.dropping && body.vel.y > 0) s.dropping = false;       // something caught it on the way down
      // However it left the ground: a boss jumps by itself.
      if (big && intent.jump && body.vel.y > 0) s.leaping = true;
      if (big ? s.leaping && body.vel.y < 0 : fresh && !body.wall) s.dropping = true;
      if (s.dropping) body.vel.y = -DROP;
      return;
    }
    if (s.dropping) {
      const far = 1 + Math.min(1, (s.top - body.pos.y) / FULL_FALL);
      c.do.burst(body.pos, c.v.radius * far * (big ? 1.5 : 1), c.v.damage * far, { push: 12 });
      // Straight back up, before the landing can end a steal chain.
      if (!big) c.do.launch(body, { x: body.vel.x, y: BOUNCE, z: body.vel.z });
    } else if (big && intent.jump && s.rest <= 0 && !c.find.has(body, 'frozen')) {
      c.do.launch(body, { x: body.vel.x + intent.moveX * 6, y: LEAP, z: body.vel.z + intent.moveZ * 6 });
      s.top = body.pos.y; s.rest = REST;
      return;
    }
    s.dropping = s.leaping = false;
    s.top = body.pos.y;
  },
  ai: { range: [0, 30], warn: 0.8, cooldown: 9 },
});
