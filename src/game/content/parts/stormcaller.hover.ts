import { part, per } from '../../core/define';
import { DT } from '../../core/tuning';
import { copy, vec } from '../../core/vec';
import { bolt, DEEPEST } from './stormcaller.skyfall';

/** Just enough to cancel a tick of falling. */
const HOLD = 24 * DT;
/** Titans cannot jump, so the skirt lifts them first: this fast, for this long. */
const LIFT = 9;
const LIFT_SECONDS = 0.55;
/** Seconds between two bolts, and between a mark and its bolt. */
const EVERY = 0.45;
const WAIT = 0.45;
const RADIUS = 2.5;
/** How far below it can reach. */
const DEEP = 25;

export default part({
  boss: 'stormcaller', slot: 'legs',
  name: 'Storm Skirt',
  text: 'Hold jump to hover for {seconds} seconds, on foot or in a titan. Meanwhile lightning hammers the ground below you, aiming at enemies within {reach} metres.',
  values: { seconds: per(3, 1, 7), reach: per(9, 2, 17), damage: per(30, 10) },
  gives: ['shocked'],
  state: () => ({ who: 0, left: 0, lift: 0, next: 0 }),
  holdsJump: true,
  move(c, intent) {
    const { body, state: s } = c;
    // A fresh tank for every body, so you can hover straight out of an eject.
    if (s.who !== body.id) { s.who = body.id; s.left = c.v.seconds; s.lift = 0; }
    if (body.grounded && !intent.jump) { s.left = c.v.seconds; s.lift = 0; return; }
    if (!intent.jump || s.left <= 0 || c.find.has(body, 'frozen')) { s.lift = 0; return; }
    if (body.grounded) {
      if (body.size === 'pilot') return;                 // a pilot's own jump gets it off the ground
      s.lift = LIFT_SECONDS;
      body.grounded = false;
    }
    if (body.wall && body.size === 'pilot') return;       // running along it, or about to
    s.left -= DT;
    if (s.lift > 0) { s.lift -= DT; body.vel.y = Math.max(body.vel.y, LIFT); } else body.vel.y = Math.max(body.vel.y, HOLD);

    s.next -= DT;
    if (s.next > 0) return;
    s.next = EVERY;
    const { x, y, z } = body.pos, how = { radius: RADIUS, damage: c.v.damage, wait: WAIT };
    const below = c.find.near(body.pos, c.v.reach + DEEP).filter((t) => t.pos.y < y + 1 && Math.hypot(t.pos.x - x, t.pos.z - z) - t.radius < c.v.reach);
    if (below.length) { bolt(c.do, c.find, copy(below[Math.floor(c.random() * below.length)].pos), how); return; }
    // Nobody there: it hammers the empty ground instead.
    const turn = c.random() * Math.PI * 2, out = c.random() * c.v.reach * 0.6;
    const at = c.find.floor(vec(x + Math.sin(turn) * out, y + 0.5, z + Math.cos(turn) * out), DEEPEST);
    if (at) bolt(c.do, c.find, at, how);
  },
  ai: { range: [0, 40], warn: 0.5, cooldown: 9 },
});
