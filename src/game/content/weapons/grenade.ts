// Arcs, bounces and clears a group. The trick is that your own blast never
// hurts you and throws you high, so the floor at your feet is a jump pad.
// A grenade fired steeply down does not bounce, or it would never be there to jump on.
import { gapTo, middle } from '../../collision/capsule';
import { gun } from '../../core/define';
import { norm, sub, vec } from '../../core/vec';

const BLAST = 4.5;
/** A grenade that hits somebody in person does this much on top, as a share of the blast. */
const DIRECT = 2 / 3;
/** The hop: close to your own blast, this fast up and away. */
const HOP_WITHIN = 3.5, HOP_UP = 13, HOP_AWAY = 9;
/** Aiming this far down (the up part of the aim) makes it go off on contact. */
const AT_YOUR_FEET = -0.75;

export default gun({
  name: 'Grenade Launcher',
  text: 'Lobs bouncing grenades that clear groups. Fire at your feet to be thrown high into the air by the blast, unharmed.',
  trigger: 'auto', rate: 1.3, mag: 4, reload: 1.7, damage: 60, proc: 0.7,
  unlock: { how: 'Beat the first boss.', when: (career) => career.deepest >= 4 },
  fire({ do: act, body, muzzle, aim, damage, proc }) {
    act.shoot(muzzle, aim, {
      speed: 32, gravity: 22, radius: 0.35, bounces: aim.y < AT_YOUR_FEET ? 0 : 5, seconds: 1.5,
      land(target, at, weak) {
        if (target) act.hit(target, damage * DIRECT, { proc, at, weak });
        act.burst(at, BLAST, damage, { proc, push: 10 });
        if (!body.alive || body.kind !== 'pilot' || body.seat || body.tow || gapTo(body, at) > HOP_WITHIN) return;
        const off = norm(sub(middle(body), at));
        act.launch(body, vec(body.vel.x + off.x * HOP_AWAY, HOP_UP, body.vel.z + off.z * HOP_AWAY));
      },
    });
  },
});
