import { enemy } from '../../core/define';
import { pitchOf, sub, yawOf } from '../../core/vec';
import { eyeOf } from '../../core/world';

export default enemy({
  name: 'Rifle Grunt', kind: 'trooper', hp: 30, speed: 5, cost: 1, from: 'shipyard',
  weapon: {
    trigger: 'auto', rate: 5, damage: 5, proc: 1,
    fire({ do: act, muzzle, aim, damage, proc }) {
      act.shoot(muzzle, aim, { speed: 45, land(target, at) { if (target) act.hit(target, damage, { proc, at }); } });
    },
  },
  start: 'advance',
  brain: {
    advance(b) {
      b.intent.moveX = b.path.x; b.intent.moveZ = b.path.z;
      if (b.seesTarget && b.range < 25) return 'aim';
    },
    aim(b) {
      const to = sub(eyeOf(b.target), eyeOf(b.body));
      b.intent.yaw = yawOf(to); b.intent.pitch = pitchOf(to);
      b.warn(0.5);
      if (b.time > 0.5) return 'fire';
    },
    fire(b) { b.intent.fire = true; if (b.time > 0.8) return 'rest'; },
    rest(b) { if (b.time > 1.2) return 'advance'; },
  },
});
