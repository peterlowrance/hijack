import { titan, volume } from '../../core/define';
import type { Actor, HitVolume, UltUse } from '../../core/types';
import { add, dist, norm, scale, sub, turn, vec, type Vec } from '../../core/vec';
import { against, big, blast, charge } from './kit/act';

/** Fixed, so a shot always looks the same: one in the middle, then a tight ring and a loose one. */
const PELLETS = [[0, 0], ...[0, 1, 2].map((n) => [n * 2.1, 0.035]), ...[0, 1, 2, 3, 4].map((n) => [n * 1.257 + 0.5, 0.085])] as const;
const RAM = { length: 24, speed: 28 };
const DOME = { rings: 5, gap: 0.1, holds: 4 };

/** The big slab it holds up in front. Four posts side by side make the wall, and the hatch can still be reached from the side. */
const shield: HitVolume[] = [-1.2, -0.45, 0.3, 1].map((x) => volume('shield', 0.6, 6.3, 0.6, { x, z: -2.1 }));

// A wall that walks. Nothing gets through the front, for you as much as for the enemy, so flank one or go over it.
export default titan({
  name: 'Bulwark', hp: 1250, speed: 6, dashCooldown: 3.5, code: 'WDSA', eliteCode: 'WDSAWD',
  hatch: vec(0.55, 4.2, -1.3), seat: vec(0.3, 4.4, -0.7),
  volumes: [
    volume('legs', 0, 2.8, 1.5), volume('body', 2.2, 6.1, 1.65), volume('hatch', 3.5, 4.95, 0.74, { x: 0.55, z: -1.3 }),
    volume('core', 3.6, 4.6, 0.5, { x: -0.5, z: 1.4, weak: true }), ...shield,
  ],
  weapon: {
    trigger: 'auto', rate: 1.3, mag: 5, reload: 1.9, damage: 17, proc: 0.2,
    fire({ do: act, muzzle, aim, damage, proc }) {
      for (const [angle, wide] of PELLETS) {
        const dir = turn(aim, Math.cos(angle) * wide);
        dir.y += Math.sin(angle) * wide;
        for (const hit of act.ray(muzzle, dir, { range: 34, radius: 0.25 })) {
          // Full weight up close, a third of it at the far end.
          const share = Math.max(0.33, Math.min(1, 1.35 - hit.dist / 30));
          if (hit.target) act.hit(hit.target, share * (hit.target.size === 'pilot' ? 5 : damage), { proc, at: hit.at, weak: hit.weak, push: scale(norm(dir), big(hit.target) ? 0 : 1.5) });
        }
      }
    },
  },
  // Head down behind the shield, through anything in the way, and slams it into whoever is at the end.
  power: {
    cooldown: 8,
    use(u) {
      const { do: act, body } = u;
      const seconds = charge(u, u.aim, {
        length: RAM.length, speed: RAM.speed, swath: 3.2, smash: 400,
        each(t, dir) { act.hit(t, t.size === 'pilot' ? 28 : 130, { push: add(vec(0, 7, 0), dir, big(t) ? 0 : 20) }); },
        end(dir) {
          const at = add(add(body.pos, dir, 3), vec(0, 2, 0));
          for (const t of blast(u, at, 5.5, 110, 15, { proc: 0.6, push: 14 })) if (t.size === 'titan') act.launch(t, add(vec(0, 4, 0), dir, 15));
        },
      });
      act.pose('bash', seconds + 0.4);
    },
  },
  ult: { radius: 26, strike: dome },
  ai: { prefer: [8, 18], burst: 1.7, rest: 1.1 },
});

/** A dome of force swells out, throwing everything over, titans too. What is left of it holds the middle clear for a while. */
function dome(u: UltUse): void {
  const { do: act, find, at } = u, met: Actor[] = [];
  const out = (t: Actor): Vec => norm(sub(vec(t.pos.x, at.y, t.pos.z), at));
  for (let n = 1; n <= DOME.rings; n++) {
    act.after((n - 1) * DOME.gap, () => {
      const radius = (u.radius * n) / DOME.rings, amount = 460 - n * 40;
      const got = act.burst(at, radius, against(find, at, radius, amount, 45), { not: met });
      for (const t of got) {
        met.push(t);
        // Those it reaches first fly furthest, and nobody ends up much past the edge.
        const flies = Math.max(8, (u.radius - dist(t.pos, at)) * 1.1);
        if (t.size !== 'boss') act.launch(t, add(vec(0, big(t) ? 5 : 11, 0), out(t), big(t) ? flies * 0.7 : flies));
      }
    });
  }
  act.zone(at, {
    radius: u.radius * 0.45, seconds: DOME.holds, every: 0.2,
    inside(them) { for (const t of them) if (!big(t)) act.launch(t, add(vec(0, 5, 0), out(t), 15)); },
  });
}
