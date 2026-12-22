import { middle } from '../../collision/capsule';
import { titan, volume } from '../../core/define';
import type { Actor, UltUse, Use } from '../../core/types';
import { add, dist, dot, len, norm, sub, vec } from '../../core/vec';
import { aimPoint, lob } from './kit/aim';

/** The coils pick their own target inside this range and angle. */
const COIL = { range: 26, angle: Math.cos(0.42), arc: 9 };
const PYLON = { radius: 9, seconds: 9, every: 0.6, gravity: 24 };
const STORM = { waves: 6, gap: 0.45, bolts: 5 };

// Point it roughly the right way and the lightning finds somebody by itself,
// then jumps to their friends. Superb against a crowd, weak against one titan.
export default titan({
  name: 'Tesla Walker', hp: 800, speed: 8.5, dashCooldown: 2, code: 'DWAW', eliteCode: 'DWAWDW',
  hatch: vec(0, 3.9, -1.95), seat: vec(0, 4, -1.35),
  volumes: [
    ...[-1, 1].flatMap((x) => [-1, 1].map((z) => volume('legs', 0, 3, 0.6, { x: x * 2.2, z: z * 1.9 }))),
    volume('body', 1.8, 4.9, 1.75), volume('body', 4.6, 7, 0.8),
    volume('hatch', 3.25, 4.55, 0.64, { z: -1.95 }), volume('core', 3.45, 4.5, 0.5, { z: 1.6, weak: true }),
  ],
  weapon: {
    trigger: 'auto', rate: 4.5, heat: 0.035, damage: 26, proc: 0.5,
    fire({ do: act, find, muzzle, aim, damage, proc }) {
      const dir = norm(aim);
      let target: Actor | null = null, best: number = COIL.angle;
      for (const t of find.near(muzzle, COIL.range)) {
        const m = middle(t), match = dot(norm(sub(m, muzzle)), dir);
        if (match > best && find.sees(muzzle, m)) { best = match; target = t; }
      }
      // With nobody to jump to it still spits a bolt, so the trigger never feels dead.
      const [hit] = act.ray(muzzle, target ? sub(middle(target), muzzle) : dir, { range: target ? COIL.range + 3 : 18, radius: 0.5 });
      if (!hit?.target) return;
      act.hit(hit.target, hit.target.size === 'pilot' ? 5 : damage, { proc, at: hit.at });
      act.apply(hit.target, 'shocked');
      act.arc(hit.target, { jumps: 2, range: COIL.arc, amount: damage / 2, proc: proc / 2 });
    },
  },
  power: { cooldown: 12, use: pylon },
  ult: { radius: 34, strike: storm },
  ai: { prefer: [10, 20], burst: 1.6, rest: 1.2 },
  unlock: { how: 'Beat the second boss.', when: (career) => career.deepest >= 8 },
});

/** Throws a pylon that stands where it lands, zapping whoever comes near. Walk away and it keeps working. */
function pylon({ do: act, find, muzzle, aim }: Use): void {
  const to = aimPoint(find, muzzle, aim, 30), v = lob(muzzle, to, PYLON.gravity, Math.max(0.45, dist(muzzle, to) / 30));
  let stands = false;
  act.shoot(muzzle, v, {
    speed: len(v), gravity: PYLON.gravity, seconds: 4, radius: 0.4,
    land(_, at) {
      if (stands) return;
      stands = true;
      const top = add(at, vec(0, 3, 0));
      act.zone(at, {
        radius: PYLON.radius, seconds: PYLON.seconds, every: PYLON.every,
        inside(them) {
          const zapped: Actor[] = [];
          for (const t of them.slice(0, 3)) {
            const [hit] = act.ray(top, sub(middle(t), top), { range: PYLON.radius * 2, radius: 0.3 });
            if (!hit?.target || zapped.includes(hit.target)) continue;
            zapped.push(hit.target);
            act.hit(hit.target, hit.target.size === 'pilot' ? 7 : 40, { proc: 0.4, at: hit.at });
            act.apply(hit.target, 'shocked');
          }
          if (zapped.length) act.arc(zapped[0], { jumps: 2, range: COIL.arc, amount: 15, proc: 0.2 });
        },
      });
    },
  });
}

/** Wave after wave, lightning runs from the wreck through everybody it can find a way to. */
function storm(u: UltUse): void {
  const { do: act, find } = u, top = add(u.at, vec(0, 6, 0));
  for (let n = 0; n < STORM.waves; n++) {
    act.after(n * STORM.gap, () => {
      const struck: Actor[] = [];
      for (let bolt = 0; bolt < STORM.bolts; bolt++) {
        // Each bolt starts with somebody the others have missed.
        const [first] = find.near(u.at, u.radius, 1, struck);
        if (!first) return;
        const amount = first.size === 'pilot' ? 12 : 80;
        act.ray(top, sub(middle(first), top), { range: u.radius + 8 });
        act.hit(first, amount, { proc: 0 });
        act.apply(first, 'shocked');
        struck.push(first, ...act.arc(first, { jumps: 10, range: 17, amount: 60 }));
      }
    });
  }
}
