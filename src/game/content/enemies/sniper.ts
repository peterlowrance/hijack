// Lights you up with a laser from far away, then fires along it. Break its line
// of sight and it has to start again. Useless up close, so it keeps moving away.
import { enemy } from '../../core/define';
import type { Mind } from '../../enemies/mind';

const CHARGE = 1.7;
/** The laser stops following you for this long before the shot. */
const LOCK = 0.3;
const REACH = 140;

const laser = (b: Mind, charge: number): void => {
  const { rig, body, intent, w } = b, c = Math.cos(intent.pitch), from = { x: body.pos.x, y: body.pos.y + body.eye, z: body.pos.z };
  const aim = { x: -Math.sin(intent.yaw) * c, y: Math.sin(intent.pitch), z: -Math.cos(intent.yaw) * c }, far = w.solids.ray(from, aim, REACH)?.dist ?? REACH;
  rig.charge = Math.max(0.01, Math.min(1, charge));
  rig.laserEnd.x = from.x + aim.x * far; rig.laserEnd.y = from.y + aim.y * far; rig.laserEnd.z = from.z + aim.z * far;
};

export default enemy({
  name: 'Sniper', kind: 'trooper', hp: 30, speed: 4.5, cost: 3, from: 'skycity',
  weapon: {
    trigger: 'auto', rate: 1, damage: 40, proc: 1,
    fire({ do: act, muzzle, aim, damage, proc }) {
      for (const hit of act.ray(muzzle, aim, { range: REACH, radius: 0.08 })) {
        if (hit.target) act.hit(hit.target, hit.target.titan ? damage * 1.25 : damage, { proc, at: hit.at, weak: hit.weak });
      }
    },
  },
  start: 'watch',
  brain: {
    watch(b: Mind) {
      b.face(5);
      b.show('aim');
      if (b.range < 13) return 'leave';
      if (b.lostFor > 1.5 || (!b.seesTarget && b.time > 1.5)) return 'leave';
      if (b.seesTarget && b.mayAttack('snipe', 3.5)) return 'aim';
    },
    aim(b: Mind) {
      const { rig } = b;
      if (b.lostFor > 0.3) { b.done(); return 'lost'; }
      if (b.time < CHARGE - LOCK) { b.sight(Infinity, 0); b.track(b.time < 0.4 ? 5 : 0.9); }
      b.show('aim');
      b.warn(CHARGE);
      laser(b, b.time / CHARGE);
      if (b.time > CHARGE) return 'fire';
    },
    fire(b: Mind) {
      b.show('fire', 0.6);
      b.intent.fire = b.time < 0.1;
      if (b.time < 0.6) return;
      b.done();
      return 'reload';
    },
    reload(b: Mind) {
      b.show('reload', 2);
      if (b.time > 2) return b.random() < 0.4 ? 'leave' : 'watch';
    },
    /** The laser went out. It looks for you again before charging from nothing. */
    lost(b: Mind) {
      b.face(5);
      b.show('aim');
      if (b.time > 0.8) return b.seesTarget ? 'watch' : 'leave';
    },
    /** Looks for another spot with a view. */
    leave(b: Mind) {
      if (b.findView(24, 75)) return 'run';
      if (b.range < 13) { b.flee(b.target.pos, 1.2); b.show('run'); }
      if (b.time > 1.2) return 'close';
    },
    run(b: Mind) {
      if (!b.follow(1.2) && b.time < 9) return;
      b.leaveSpot();
      return 'watch';
    },
    /** Nowhere better in reach: come towards the target until it is in sight. */
    close(b: Mind) {
      if (b.seesTarget && b.range > 15) return 'watch';
      // Hidden from you it is no use to anyone, however near it is.
      if (b.range > 13 || !b.seesTarget) b.walk();
      else b.flee(b.target.pos, 1.2);
      if (b.time > 4) return 'leave';
    },
  },
});
