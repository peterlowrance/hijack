// The one that kills titans. Slow, fragile and loud: it plants its feet for a
// full second before every shot, so shoot it first or break its line of sight.
import { enemy } from '../../core/define';
import type { Mind } from '../../enemies/mind';

const SPEED = 30, WINDUP = 1.1, BLAST = 3;

export default enemy({
  name: 'Rocket Trooper', kind: 'trooper', hp: 45, speed: 4.2, cost: 3, from: 'refinery',
  weapon: {
    trigger: 'auto', rate: 1, damage: 26, proc: 1,
    fire({ do: act, muzzle, aim, damage, proc }) {
      act.shoot(muzzle, aim, {
        speed: SPEED, seconds: 3, radius: 0.3,
        land(target, at) {
          // The warhead is made for armour: a direct hit does far more to something big.
          if (target?.titan) act.hit(target, damage * 2, { proc, at });
          act.burst(at, BLAST, damage, { push: 9 });
        },
      });
    },
  },
  start: 'advance',
  brain: {
    advance(b: Mind) {
      b.walk();
      if (b.seesTarget && b.range < (b.target.titan ? 45 : 28)) return 'ready';
    },
    ready(b: Mind) {
      if (b.lostFor > 0.6) return 'advance';
      b.shuffle(b.range < 12 ? -1 : 0, b.rig.side * 0.5, 0.6);
      b.face();
      b.show('aim');
      // Point blank it would only blow itself up, so it backs off first.
      if (b.seesTarget && b.range > 5 && b.mayAttack('heavy', 2.2)) { b.wobble(0.015, 0.9); return 'aim'; }
      if (b.time > 4) { b.rig.side *= -1; return 'hide'; }
    },
    aim(b: Mind) {
      const { target, rig } = b;
      if (b.lostFor > 0.4) { b.done(); return 'advance'; }
      b.sight(SPEED, rig.lead, !target.titan);
      // Settles on its aim just before firing. Change direction then and it misses.
      if (b.time < WINDUP - 0.25) b.track(4);
      b.show('aim');
      b.warn(WINDUP, BLAST, { x: b.body.pos.x + rig.aimX, y: target.pos.y, z: b.body.pos.z + rig.aimZ });
      if (b.time > WINDUP) return 'fire';
    },
    fire(b: Mind) {
      b.show('fire', 0.5);
      b.intent.fire = b.time < 0.1;
      if (b.time < 0.5) return;
      b.done();
      return 'hide';
    },
    hide(b: Mind) {
      if (b.takeCover()) return 'dash';
      if (b.time > 0.3) return 'reload';
    },
    dash(b: Mind) {
      if (b.follow() || b.time > 3.5) return 'reload';
    },
    reload(b: Mind) {
      b.show('reload', 2.4);
      if (b.time < 2.4) return;
      b.leaveSpot();
      return 'advance';
    },
  },
});
