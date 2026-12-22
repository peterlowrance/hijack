// Undoes your work. Runs to the nearest titan that is hurt or stunned and hooks
// a repair beam to it: the hull fills up again, and a stun wears off twice as
// fast. The beam needs a clear line and an engineer on their feet, so kill,
// stagger or frighten the engineer first. With nothing to repair, a poor shot.
import { repair } from '../../core/damage';
import { enemy } from '../../core/define';
import type { Mind } from '../../enemies/mind';

const SPEED = 42;
/** Metres the beam reaches, and how near the engineer likes to stand. */
const BEAM = 17, NEAR = 12;
/** Seconds of getting the beam going, in the open and with a warning. */
const HOOK_UP = 0.7;
/** Share of a whole hull a second. */
const HULL = 0.035;
/** Seconds the beam holds before it has to be hooked up again. */
const HOLD = 4;

export default enemy({
  name: 'Repair Engineer', kind: 'trooper', hp: 45, speed: 6, cost: 3, from: 'graveyard',
  weapon: {
    trigger: 'auto', rate: 3, damage: 4, proc: 1,
    fire({ do: act, muzzle, aim, damage, proc }) {
      act.shoot(muzzle, aim, { speed: SPEED, seconds: 1.4, land(target, at) { if (target) act.hit(target, target.titan ? damage * 0.3 : damage, { proc, at }); } });
    },
  },
  start: 'look',
  brain: {
    look(b: Mind) {
      if (b.patient(BEAM)) return 'hook';
      // A search of the map, so not every tick.
      if ((b.w.tick + b.body.id) % 20 < 2) {
        const t = b.patient(Infinity);
        if (t && b.findNear(t, NEAR)) return 'run';
      }
      if (b.range > 20 || !b.seesTarget) b.walk();
      else { b.shuffle(b.range < 12 ? -1 : 0, b.rig.side * 0.6, 0.6); b.face(); b.show('aim'); }
      if (b.time > 1.2) return b.seesTarget && b.range < 26 && b.mayAttack('gun', 1.6) ? 'aim' : undefined;
    },
    run(b: Mind) {
      if (b.patient(NEAR + 1)) { b.leaveSpot(); return 'hook'; }
      if (b.follow(1.15) || b.time > 5) { b.leaveSpot(); return 'look'; }
    },
    hook(b: Mind) {
      const t = b.patient(BEAM);
      if (!t) return 'look';
      b.lookAt(t);
      b.show('aim');
      b.warn(HOOK_UP + HOLD);
      if (b.time > HOOK_UP) return 'mend';
    },
    mend(b: Mind) {
      const t = b.patient(BEAM + 2);
      if (!t || b.time > HOLD) return 'look';
      b.lookAt(t);
      b.show('aim');
      repair(b.w, b.body, t, t.maxHp * HULL * b.dt, b.dt);
    },
    aim(b: Mind) {
      b.sight(SPEED, b.rig.lead);
      b.track(6);
      b.show('aim');
      b.warn(0.6);
      if (b.time > 0.6) { b.wobble(0.09, 0.3); return 'fire'; }
    },
    fire(b: Mind) {
      b.sight(SPEED, b.rig.lead);
      b.track(1.1);
      b.show('fire', 0.7);
      b.intent.fire = true;
      if (b.time < 0.7) return;
      b.done();
      return 'look';
    },
  },
});
