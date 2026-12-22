import { middle } from '../../collision/capsule';
import { titan, volume } from '../../core/define';
import type { Actor, UltUse, Use } from '../../core/types';
import { add, dist, dot, len, norm, sub, vec, type Vec } from '../../core/vec';
import { blast, sameDriver } from './kit/act';
import { aimPoint, flat, lob } from './kit/aim';

const RANGE = 75, GRAVITY = 22;
const SALVO = { missiles: 12, targets: 6, range: 75, rise: 0.5, speed: 62 };
const RAIN = { missiles: 54, seconds: 6, from: 48, speed: 60, ahead: 14 };

// Lobs rockets over walls onto whatever is under the crosshair. Slow, and it
// has nothing for anyone who runs in underneath.
export default titan({
  name: 'Artillery', hp: 850, speed: 5.5, dashCooldown: 3.5, code: 'WWWS', eliteCode: 'WWWSSS',
  hatch: vec(0, 4.3, -1.4), seat: vec(0, 4.45, -0.7),
  volumes: [
    volume('legs', 0, 2.8, 1.6), volume('body', 2.2, 5.7, 1.6), volume('hatch', 3.55, 5.05, 0.74, { z: -1.4 }),
    volume('core', 3.6, 4.6, 0.5, { z: 1.3, weak: true }),
    // Full of explosives, and as big as a car.
    volume('arm', 5.2, 7.5, 1, { x: -2.08, z: 0.2, weak: true }), volume('arm', 5.2, 7.5, 1, { x: 2.08, z: 0.2, weak: true }),
  ],
  weapon: {
    trigger: 'auto', rate: 3.5, mag: 6, reload: 2, damage: 85, proc: 0.6,
    fire(u) {
      const { do: act, body, muzzle, aim, damage, proc } = u, spot = aimPoint(u.find, muzzle, aim, RANGE);
      // The rounds of one rack land around the mark, not in the same hole.
      const turnOf = body.titan.weapon.ammo * 2.4, wide = body.titan.weapon.ammo % 3;
      const to = add(spot, vec(Math.cos(turnOf) * wide, 0, Math.sin(turnOf) * wide));
      const v = lob(muzzle, to, GRAVITY, Math.min(2.1, Math.max(0.8, dist(muzzle, to) / 32)));
      act.shoot(muzzle, v, { speed: len(v), gravity: GRAVITY, seconds: 5, radius: 0.35, land: (_, at) => blast(u, at, 4.5, damage, 16, { proc, push: 7 }) });
    },
  },
  power: { cooldown: 12, use: salvo },
  ult: { radius: 28, strike: rain },
  ai: { prefer: [24, 50], burst: 1.5, rest: 1.3 },
});

/** Locks on to up to six enemies in view. The missiles go straight up, turn over and dive on them, wherever they have run to. */
function salvo(u: Use): void {
  const { do: act, find, body, muzzle, aim } = u, dir = norm(aim), mine = sameDriver(body), spot = aimPoint(find, muzzle, aim, SALVO.range);
  const ahead = (t: Actor): number => dot(norm(sub(middle(t), muzzle)), dir);
  const locked = find.near(muzzle, SALVO.range).filter((t) => ahead(t) > 0.4).sort((a, b) => ahead(b) - ahead(a) || a.id - b.id).slice(0, SALVO.targets);
  act.pose('salvo', SALVO.missiles * 0.06 + 0.4);
  for (let n = 0; n < SALVO.missiles; n++) {
    act.after(n * 0.06, () => {
      if (!mine()) return;
      const turnOf = n * 2.4, from = add(body.pos, vec(0, body.eye + 1.5, 0)), target = locked[n % locked.length];
      const dive = (_: Actor | null, top: Vec): void => {
        const wide = 0.4 + (n % 4) * 0.7, off = vec(Math.cos(turnOf) * wide, 0, Math.sin(turnOf) * wide);
        let to = spot;
        if (target?.alive) {
          to = target.size === 'infantry' ? target.pos : middle(target);
          to = add(to, target.vel, dist(top, to) / SALVO.speed);
        }
        act.shoot(top, sub(add(to, off), top), { speed: SALVO.speed, seconds: 2.5, radius: 0.35, land: (_t, at) => blast(u, at, 3.5, 60, 9, { proc: 0.4, push: 6 }) });
      };
      act.shoot(from, vec(Math.cos(turnOf) * 0.35, 1, Math.sin(turnOf) * 0.35), { speed: 30, seconds: SALVO.rise, radius: 0.1, land: dive });
    });
  }
}

/** Missile rain: half of it carpets the ground in front, half falls on whoever is still standing there. */
function rain(u: UltUse): void {
  const { do: act, find } = u, middleOf = add(u.at, flat(u.aim), RAIN.ahead);
  blast(u, u.at, 9, 200, 50, { push: 10 });
  for (let n = 0; n < RAIN.missiles; n++) {
    act.after(0.3 + (n / RAIN.missiles) * RAIN.seconds, () => {
      const spin = n * 2.39996 + u.index, wide = u.radius * Math.sqrt(((n * 29) % RAIN.missiles) / RAIN.missiles);
      let at = add(middleOf, vec(Math.cos(spin) * wide, 0, Math.sin(spin) * wide));
      if (n % 2) {
        const there = find.near(middleOf, u.radius);
        // Titans first: they are what the rain is for.
        there.sort((a, b) => b.mass - a.mass || a.id - b.id);
        const t = there[((n - 1) / 2) % Math.min(6, there.length)];
        if (t) at = add(t.pos, t.vel, RAIN.from / RAIN.speed);
      }
      act.shoot(add(at, vec(4, RAIN.from, 3)), vec(-4, -RAIN.from, -3), {
        speed: RAIN.speed, seconds: 2, radius: 0.6, land: (_, hit) => blast(u, hit, 5.5, 150, 20, { push: 9 }),
      });
    });
  }
}
