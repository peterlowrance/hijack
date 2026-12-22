// Circles overhead, stops, screams, and dives where you are standing. Keep
// moving and it hits the ground, where it lies stunned and easy to finish.
import { enemy } from '../../core/define';
import type { Mind } from '../../enemies/mind';

const DIVE_SPEED = 25, WINDUP = 0.75, HIT = 0.9;

export default enemy({
  name: 'Melee Drone', kind: 'drone', hp: 35, speed: 9, cost: 2, from: 'refinery',
  weapon: {
    trigger: 'auto', rate: 2, damage: 16, proc: 1,
    fire({ do: act, find, muzzle, aim, damage, proc }) {
      const [target] = find.near(muzzle, HIT + 0.8, 1);
      if (target) act.hit(target, damage, { proc, at: muzzle, push: { x: aim.x * 7, y: 3, z: aim.z * 7 } });
    },
  },
  start: 'chase',
  brain: {
    chase(b: Mind) {
      b.rig.height = 3.6 + (b.body.id % 4) * 0.5;
      b.walk();
      if (b.seesTarget && b.range < 15) return 'circle';
    },
    circle(b: Mind) {
      const { rig, body } = b;
      if (b.lostFor > 1 || b.range > 22) return 'chase';
      if (body.wall) rig.side *= -1;
      rig.height = (b.target.titan ? 5.5 : 3.6) + Math.sin(b.time * 2 + body.id) * 0.7;
      // Off the ground there are no edges to mind, so this does not ask the map.
      const dx = (b.target.pos.x - body.pos.x) / b.range, dz = (b.target.pos.z - body.pos.z) / b.range, near = b.range < 8 ? -0.8 : b.range > 12 ? 0.8 : 0;
      const x = dx * near - dz * rig.side, z = dz * near + dx * rig.side, l = Math.hypot(x, z) || 1;
      b.go(x / l, z / l, 0.75);
      b.face();
      if (b.seesTarget && b.time > 1 && b.range < 18 && b.mayAttack('dive', 3)) return 'aim';
    },
    aim(b: Mind) {
      const { target, body, rig } = b;
      rig.height = Math.min(rig.height, body.pos.y - target.pos.y) + 0.02;
      // Locks on a moment before it goes: that is when to move.
      if (b.time < WINDUP - 0.2) { b.sight(DIVE_SPEED, 0.35); b.track(9); }
      b.show('aim');
      b.warn(WINDUP, 1.3, target.pos);
      if (b.time > WINDUP) return 'dive';
    },
    dive(b: Mind) {
      const { body } = b;
      b.show('fire');
      b.intent.dash = true;
      if (b.gap() < HIT) { b.intent.fire = true; b.done(); return 'climb'; }
      if (b.time > 0.05 && (body.grounded || body.wall)) { b.done(); return 'stunned'; }
      if (b.time > 1.1) { b.done(); return 'climb'; }
    },
    /** Bounced off its target: back up out of reach. */
    climb(b: Mind) {
      b.rig.height = 5;
      b.shuffle(-1, b.rig.side * 0.5);
      if (b.time > 1.2) return 'circle';
    },
    /** Nose down in the floor. */
    stunned(b: Mind) {
      b.rig.height = 0.1;
      b.show('hit', 1.6);
      if (b.time > 1.6) return 'climb';
    },
    hit(b: Mind) {
      if (b.time > 0.4) return 'climb';
    },
  },
});
