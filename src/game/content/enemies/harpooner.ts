// Ties your titan down. Plants its feet, points a harpoon gun as long as it is
// tall, and a moment later there is a cable in your hull: you are slow and
// cannot dash. Shoot it, get far enough away or put something solid between
// you, and you are free. On foot it is only a slow shot with a tug to it.
import { enemy } from '../../core/define';
import { norm, scale, sub } from '../../core/vec';
import { drag, harpoonedBy } from '../../enemies/cable';
import type { Mind } from '../../enemies/mind';

const SPEED = 32, WINDUP = 1.4;
/** It stops following you for this long before the shot: change direction then and it misses. */
const LOCK = 0.35;
/** Metres it fires from at a titan and at a person, and at which the cable snaps. */
const REACH = 32, NEAR = 20, SNAPS = 42;
/** Seconds the cable holds, seconds out of sight that break it, and seconds until the next harpoon is in. */
const HOLD = 4.5, BROKEN = 0.4, RELOAD = 4;
/** Longest a harpoon flies. */
const FLIGHT = 1.3;
/** Metres per second it jerks you towards it: somebody on foot, and a titan. */
const TUG = 7, JERK = 4;

export default enemy({
  name: 'Harpooner', kind: 'trooper', hp: 45, speed: 4.4, cost: 3, from: 'shipyard', veteran: true,
  weapon: {
    trigger: 'auto', rate: 1, damage: 12, proc: 1,
    fire({ do: act, body, muzzle, aim, damage, proc }) {
      act.shoot(muzzle, aim, {
        speed: SPEED, seconds: FLIGHT, radius: 0.3,
        land(target, at) {
          if (!target) return;
          // It goes deep into armour. Not many land, so the one that does has to count.
          act.hit(target, target.titan ? damage * 10 : damage, { proc, at, push: scale(norm(sub(body.pos, target.pos)), (target.titan ? JERK : TUG) * target.mass) });
          if (target.titan) body.troop.hooked = target.id;
        },
      });
    },
  },
  start: 'advance',
  brain: {
    advance(b: Mind) {
      b.walk();
      if (b.seesTarget && b.range < (b.target.titan ? REACH - 4 : NEAR - 3)) return 'ready';
    },
    ready(b: Mind) {
      if (b.lostFor > 0.6 || b.range > REACH) return 'advance';
      b.shuffle(b.range < 12 ? -1 : 0, b.rig.side * 0.5, 0.6);
      b.face();
      b.show('aim');
      // One cable at a time, so there is only one man to look for.
      if (b.seesTarget && !harpoonedBy(b.w, b.target.id) && b.mayAttack('heavy', WINDUP + FLIGHT)) { b.wobble(0.01); b.rig.lead = 0.5 + b.random() * 0.5; return 'aim'; }
      if (b.time > 4) { b.rig.side *= -1; return 'advance'; }
    },
    aim(b: Mind) {
      if (b.lostFor > 0.4 || harpoonedBy(b.w, b.target.id)) { b.done(); return 'advance'; }
      b.sight(SPEED, b.rig.lead);
      if (b.time < WINDUP - LOCK) b.track(b.time < 0.4 ? 6 : 2.2);
      b.show('aim');
      b.warn(WINDUP);
      b.rig.hooked = null;
      if (b.time > WINDUP) return 'fire';
    },
    /** Stands there until it knows whether it caught anything. */
    fire(b: Mind) {
      b.show('fire', 0.5);
      b.intent.fire = b.time < 0.1;
      if (b.rig.hooked === null && b.time < FLIGHT) return;
      b.done();
      return b.rig.hooked === b.target.id ? 'haul' : 'reload';
    },
    haul(b: Mind) {
      const { target, rig } = b;
      if (rig.hooked !== target.id || b.time > HOLD || b.lostFor > BROKEN || b.range > SNAPS) return 'reload';
      b.face(6);
      b.show('aim');
      drag(b.w, target);
    },
    reload(b: Mind) {
      b.show('reload', RELOAD);
      if (b.time > RELOAD) return 'advance';
    },
  },
});
