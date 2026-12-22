// A swarm. On foot they circle and leap at you a few at a time. In a titan they
// climb the hull and chew until you shake them off, dash, or scrape them along
// a wall. They climb anything, so high ground is no escape.
import { enemy } from '../../core/define';
import { dist } from '../../core/vec';
import type { Mind } from '../../enemies/mind';

const GRAVITY = 24;

export default enemy({
  name: 'Climber', kind: 'swarm', hp: 12, speed: 8.5, cost: 0.4, from: 'shipyard',
  weapon: {
    trigger: 'auto', rate: 1.4, damage: 3, proc: 1,
    fire({ do: act, find, muzzle, damage, proc }) {
      const [target] = find.near(muzzle, 1.3, 1);
      if (target) act.hit(target, target.titan ? damage : damage * 2.5, { proc, at: muzzle });
    },
  },
  start: 'chase',
  brain: {
    chase(b: Mind) {
      const { body, target, rig } = b, gap = b.gap(), up = target.pos.y - body.pos.y;
      if (gap > 5 || !b.seesTarget) {
        b.walk();
        // Above it: straight there and up the wall, and keep going until it is over the edge. Under a bridge there is no wall to climb.
        const { x: px, y: py, z: pz } = body.pos, foot = py + 0.4;
        if (b.range < 14 + up && (body.grounded ? up > 2.5 && !b.w.solids.clear({ x: px, y: foot, z: pz }, { x: target.pos.x, y: foot, z: target.pos.z }) : up > -1)) {
          const x = target.pos.x - body.pos.x, z = target.pos.z - body.pos.z, d = Math.hypot(x, z) || 1;
          b.go(x / d, z / d);
          b.faceMove();
        }
      } else {
        b.shuffle(gap > 3.5 ? 0.5 : -0.3, rig.side, 0.8);
        b.face();
      }
      if (gap < 6 && body.grounded && b.seesTarget && b.mayAttack('leap', target.titan ? 1.6 : 2.2)) return 'crouch';
    },
    crouch(b: Mind) {
      b.face();
      b.show('aim', 0.9);
      b.warn(0.4);
      if (b.time < 0.4) return;
      const { pos, vel, height, titan } = b.target, t = Math.min(0.55, 0.25 + b.range * 0.04);
      const x = pos.x + vel.x * t * 0.5, z = pos.z + vel.z * t * 0.5;
      if (!b.floorAt(x, z)) return 'recover';
      b.spring(x, pos.y + (titan ? 1.8 : height * 0.4), z, t, GRAVITY);
      return 'leap';
    },
    leap(b: Mind) {
      const { target } = b;
      b.show('aim', 0.9);
      if (b.gap() < 0.45) {
        if (target.titan) { b.cling(); b.done(); return 'chew'; }
        b.intent.fire = true;
        b.done();
        return 'bite';
      }
      if (b.time > 0.15 && (b.body.grounded || b.time > 1.5)) { b.done(); return 'recover'; }
    },
    /** Snaps once and drops off a person. */
    bite(b: Mind) {
      b.show('fire', 0.35);
      if (b.time > 0.35) return 'recover';
    },
    chew(b: Mind) {
      if (b.rig.clingTo === null) return 'recover';
      b.show('fire');
      b.warn(0.7);
      b.intent.fire = b.time > 0.7;
    },
    recover(b: Mind) {
      if (b.time < 0.4) return;
      const { pos } = b.target;
      if (b.time < 1.1 && dist(pos, b.body.pos) < 6) { b.flee(pos, 0.9); return; }
      return 'chase';
    },
  },
});
