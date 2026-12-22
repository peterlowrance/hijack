import { titan, volume } from '../../core/define';
import type { UltUse, Use } from '../../core/types';
import { add, dist, forward, scale, sub, vec, yawOf } from '../../core/vec';
import { against, big, blast, ignite } from './kit/act';
import { aimPoint, flat } from './kit/aim';

const WALL = { patches: 7, apart: 3.4, radius: 2.4, seconds: 7 };
/** The ult: a tornado that walks about by itself. */
const TORNADO = { seconds: 6, step: 0.25, speed: 7, sees: 45, turn: 0.5 };

// Two flamethrowers. Useless at a distance, hopeless to stand in front of.
export default titan({
  name: 'Furnace', hp: 1000, speed: 6.5, dashCooldown: 2.8, code: 'ADAD', eliteCode: 'ADADWW',
  hatch: vec(0, 4, -1.95), seat: vec(0, 4.2, -1.25),
  volumes: [
    volume('legs', 0, 2.7, 1.5), volume('body', 1.8, 5.6, 1.8), volume('hatch', 3.25, 4.75, 0.75, { z: -1.95 }),
    volume('core', 3.7, 4.7, 0.5, { z: 1.65, weak: true }),
    volume('core', 4.2, 7.4, 0.85, { x: -1.12, z: 1.13, weak: true }), volume('core', 4.2, 7.4, 0.85, { x: 1.12, z: 1.13, weak: true }),
  ],
  weapon: {
    trigger: 'auto', rate: 10, heat: 0.022, damage: 20, proc: 0.4,
    fire(u) {
      const range = 17;
      ignite(u, u.do.cone(u.muzzle, u.aim, { range, angle: 0.33, amount: against(u.find, u.muzzle, range, u.damage, 4), proc: u.proc }));
    },
  },
  // A wall of fire across the way you are looking. Nothing crosses it without burning.
  power: { cooldown: 11, use: wall },
  ult: { radius: 14, strike: tornado },
  ai: { prefer: [6, 13], burst: 1.6, rest: 1 },
});

function wall({ do: act, find, muzzle, aim }: Use): void {
  const spot = aimPoint(find, muzzle, aim, 16), way = flat(aim), side = vec(-way.z, 0, way.x);
  const near = Math.max(5, dist(vec(spot.x, 0, spot.z), vec(muzzle.x, 0, muzzle.z))), middle = add(vec(muzzle.x, 0, muzzle.z), way, near);
  for (let n = 0; n < WALL.patches; n++) {
    // From the middle outwards: 0, 1, -1, 2, -2.
    const place = Math.ceil(n / 2) * (n % 2 ? 1 : -1);
    act.after(Math.ceil(n / 2) * 0.09, () => {
      const at = add(middle, side, place * WALL.apart), floor = find.floor(vec(at.x, muzzle.y + 1, at.z), 14);
      if (!floor) return;
      act.zone(floor, {
        radius: WALL.radius, seconds: WALL.seconds, every: 0.4,
        inside(them) {
          for (const t of them) act.hit(t, t.size === 'pilot' ? 6 : 9, { proc: 0 });
          ignite({ do: act, find }, them);
        },
      });
    });
  }
}

/**
 * It goes after the nearest titan, or whoever it has not caught yet, whirling
 * soldiers round and up and leaving the floor alight. The funnel is one zone
 * that drifts; what burns behind it are others.
 */
function tornado(u: UltUse): void {
  const { do: act, find } = u;
  let yaw = yawOf(u.aim) + u.index * 2.1;
  blast(u, u.at, u.radius * 0.7, 220, 50, { push: 6 });
  const funnel = act.zone(u.at, { radius: u.radius * 0.8, seconds: TORNADO.seconds, every: TORNADO.step, drift: vec(), inside: (them) => ignite(u, them) }), { at } = funnel;
  const steps = TORNADO.seconds / TORNADO.step;
  for (let n = 0; n < steps; n++) act.after(n * TORNADO.step, () => {
    const seen = find.near(at, TORNADO.sees);
    const prey = seen.find((t) => big(t)) ?? seen.find((t) => dist(t.pos, at) > u.radius * 0.6);
    if (prey) {
      const want = yawOf(sub(prey.pos, at)) - yaw, off = Math.atan2(Math.sin(want), Math.cos(want));
      yaw += Math.max(-TORNADO.turn, Math.min(TORNADO.turn, off));
    }
    funnel.drift = vec();
    // It stops on top of a titan and stays there.
    if (!prey || dist(prey.pos, at) > 2) {
      const next = add(at, forward(yaw), TORNADO.speed * TORNADO.step), up = vec(0, 2.5, 0);
      const floor = find.sees(add(at, up), add(next, up)) ? find.floor(add(next, up), 7) : null;
      if (floor) funnel.drift = scale(sub(floor, at), 1 / TORNADO.step); else yaw += 1.3;
    }
    for (const t of seen) {
      const to = sub(at, t.pos), far = Math.hypot(to.x, to.z) || 1;
      if (far > u.radius) continue;
      if (!big(t)) {
        const x = to.x / far, z = to.z / far, inward = (far - 3) * 2.5;
        act.launch(t, vec(x * inward - z * 13, t.pos.y - at.y < 9 ? 10 : 1, z * inward + x * 13));
      }
      if (far < u.radius * 0.55 + t.radius) act.hit(t, t.size === 'pilot' ? 8 : 48, { proc: 0 });
    }
    if (n % 2 === 0) act.zone(at, { radius: u.radius * 0.3, seconds: 3, inside: (them) => ignite(u, them) });
  });
  act.after(TORNADO.seconds, () => blast(u, add(at, vec(0, 1, 0)), u.radius * 0.8, 260, 40, { push: 20 }));
}
