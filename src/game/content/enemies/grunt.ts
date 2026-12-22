// Easy health and constant light pressure. Fires a short burst from mid range,
// moves between bursts, hides when hurt, and goes round the side in a squad.
import { enemy } from '../../core/define';
import type { Mind } from '../../enemies/mind';

const SPEED = 45;

export default enemy({
  name: 'Rifle Grunt', kind: 'trooper', hp: 30, speed: 5.5, cost: 1, from: 'shipyard',
  weapon: {
    // Rifle rounds barely mark a titan.
    trigger: 'auto', rate: 6, damage: 4, proc: 1,
    fire({ do: act, muzzle, aim, damage, proc }) {
      act.shoot(muzzle, aim, { speed: SPEED, seconds: 1.6, land(target, at) { if (target) act.hit(target, target.titan ? damage * 0.3 : damage, { proc, at }); } });
    },
  },
  start: 'advance',
  brain: {
    advance(b: Mind) {
      b.walk();
      if (b.seesTarget && b.range < (b.rig.flanking ? 17 : 24)) return 'ready';
    },
    /** In range and in the open: keep moving until it is this one's turn. */
    ready(b: Mind) {
      const { rig } = b;
      if (b.lostFor > 0.7 || b.range > 32) return 'advance';
      b.shuffle(b.range < 8 ? -1 : b.range > 20 ? 0.6 : 0, rig.side * (Math.sin(b.time * 1.7 + rig.side) > -0.2 ? 0.6 : 0), 0.55);
      b.face();
      b.show('aim');
      if (b.seesTarget && b.mayAttack('gun', 2.4)) {
        b.wobble(0.065, 0.65);
        return 'aim';
      }
      if (b.time > 3.5) { rig.side *= -1; return 'move'; }
    },
    aim(b: Mind) {
      b.sight(SPEED, b.rig.lead);
      b.track(8);
      b.show('aim');
      b.warn(0.5);
      if (b.time > 0.5) return 'fire';
    },
    fire(b: Mind) {
      // Follows slowly, so running sideways gets you out from in front of it.
      b.sight(SPEED, b.rig.lead);
      b.track(1.1);
      b.show('fire', 0.75);
      b.intent.fire = true;
      if (b.time < 0.75) return;
      b.done();
      return b.random() < (b.body.hp < b.body.maxHp ? 0.8 : 0.35) ? 'hide' : 'move';
    },
    move(b: Mind) {
      b.shuffle(b.range > 14 ? 0.8 : -0.2, b.rig.side);
      b.face();
      if (b.time > 0.9 + (b.body.id % 5) * 0.15) return 'ready';
    },
    hide(b: Mind) {
      if (b.takeCover()) return 'dash';
      b.shuffle(0, b.rig.side);
      b.face();
      if (b.time > 0.3) return 'move';
    },
    dash(b: Mind) {
      if (b.follow(1.15) || b.time > 4) return 'wait';
    },
    wait(b: Mind) {
      b.face();
      b.show('reload', 1.5);
      if (b.time < 1.5) return;
      b.leaveSpot();
      return 'advance';
    },
  },
});
