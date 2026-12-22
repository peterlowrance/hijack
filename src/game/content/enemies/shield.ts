// A walking wall. Nothing gets through the front, but it turns slowly and has
// to drop the shield to swing it: get behind it, or stomp it. Anything that
// interrupts it, from a flinch to a freeze, lowers the shield as well.
import { enemy, volume } from '../../core/define';
import { norm, scale, sub } from '../../core/vec';
import type { Mind } from '../../enemies/mind';

const BODY = [volume('body', 0, 1.8, 0.4)];
const RAISED = [...BODY, volume('shield', 0.05, 1.8, 0.62, { z: -0.62 })];
const SPEED = 38, REACH = 2.6;
/** Radians a second. A pilot running round it at four metres turns twice as fast. */
const TURN = 1.5;

const guard = (b: Mind, up: boolean): void => { b.body.volumes = up ? RAISED : BODY; };

export default enemy({
  name: 'Shield Trooper', kind: 'trooper', hp: 60, speed: 4, cost: 2, from: 'shipyard',
  volumes: RAISED,
  weapon: {
    trigger: 'auto', rate: 3, damage: 6, proc: 1,
    fire({ do: act, find, body, muzzle, aim, damage, proc }) {
      const close = find.near(body.pos, REACH, 3);
      for (const t of close) {
        const way = norm(sub(t.pos, body.pos));
        act.hit(t, damage * 2.5, { proc, push: { ...scale(way, 11), y: 5 } });
      }
      if (!close.length) act.shoot(muzzle, aim, { speed: SPEED, seconds: 1.4, land(target, at) { if (target) act.hit(target, target.titan ? damage * 0.3 : damage, { proc, at }); } });
    },
  },
  start: 'advance',
  brain: {
    advance(b: Mind) {
      guard(b, true);
      b.walk();
      if (b.seesTarget && b.range < 18) return 'guard';
    },
    guard(b: Mind) {
      guard(b, true);
      if (b.lostFor > 1) return 'advance';
      b.face(TURN);
      if (b.range > 2.2) b.shuffle(1, 0, 0.6);
      b.show('aim');
      if (b.gap() < 2.4) { if (b.mayAttack('melee', 2)) return 'windup'; }
      else if (b.range > 5 && b.time > 1 && b.mayAttack('gun', 2)) { b.wobble(0.03, 0.8); return 'aim'; }
    },
    aim(b: Mind) {
      guard(b, true);
      b.sight(SPEED, b.rig.lead);
      b.track(TURN);
      b.show('aim');
      b.warn(0.6);
      if (b.time > 0.6) return 'fire';
    },
    fire(b: Mind) {
      b.sight(SPEED, b.rig.lead);
      b.track(TURN);
      b.show('fire', 0.6);
      b.intent.fire = b.gap() > REACH;
      if (b.time < 0.6) return;
      b.done();
      return 'guard';
    },
    /** Draws the shield back. */
    windup(b: Mind) {
      guard(b, true);
      b.face(TURN * 2);
      b.show('aim');
      b.warn(0.5, REACH, b.body.pos);
      if (b.time > 0.5) return 'bash';
    },
    bash(b: Mind) {
      b.show('fire', 0.3);
      b.intent.dash = b.gap() > 0.4;
      if (b.gap() < 1.4) { b.intent.fire = true; b.done(); return 'open'; }
      if (b.time > 0.28) { b.done(); return 'open'; }
    },
    /** Off balance with the shield down. This is the moment to shoot it from the front. */
    open(b: Mind) {
      guard(b, false);
      b.show('reload', 1.1);
      if (b.time > 1.1) return 'guard';
    },
  },
});
