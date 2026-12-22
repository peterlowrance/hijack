import { titan, volume } from '../../core/define';
import type { UltUse, Use } from '../../core/types';
import { add, dist, len, vec } from '../../core/vec';
import { blast, ignite, leap, sameDriver } from './kit/act';
import { aimPoint, flat, landing, lob, looking } from './kit/aim';

const RANGE = 36, GRAVITY = 28;
const HOP = { range: 36, height: 13, up: 0.5, hang: 0.08, down: 0.45, bombs: 5 };
const METEOR = { range: 45, height: 26, up: 0.55, hang: 0.55, down: 0.4 };

// Heavy bombs thrown by hand and jets to be somewhere else when they go off. Never in one place, never subtle.
export default titan({
  name: 'Bomber', hp: 750, speed: 8, dashCooldown: 2, code: 'SWWS', eliteCode: 'SWWSAD',
  hatch: vec(0, 4.4, -1.4), seat: vec(0, 4.6, -0.8),
  volumes: [
    volume('legs', 0, 2.9, 1.3), volume('body', 2.6, 5.8, 1.45), volume('hatch', 3.7, 5.1, 0.69, { z: -1.4 }),
    // The jets cover its back, so they are the way in.
    volume('core', 3.7, 7, 0.85, { x: -0.95, z: 1.4, weak: true }), volume('core', 3.7, 7, 0.85, { x: 0.95, z: 1.4, weak: true }),
  ],
  weapon: {
    trigger: 'auto', rate: 1.5, mag: 4, reload: 1.6, damage: 150, proc: 0.8,
    fire(u) {
      const { do: act, muzzle, aim, damage, proc } = u, to = aimPoint(u.find, muzzle, aim, RANGE);
      const v = lob(muzzle, to, GRAVITY, Math.min(1.3, Math.max(0.45, dist(muzzle, to) / 28)));
      act.shoot(muzzle, v, { speed: len(v), gravity: GRAVITY, seconds: 4, radius: 0.5, land: (_, at) => blast(u, at, 6, damage, 26, { proc, push: 11 }) });
    },
  },
  power: { cooldown: 7, use: hop },
  // Straight up, a moment to choose, and down on them as a meteor.
  ult: {
    radius: 22,
    windup(u) {
      const seconds = leap(u, { ...METEOR, land: () => landing(u.find, u.body, looking(u.body), METEOR.range) });
      u.do.pose('leap', seconds);
      return seconds;
    },
    strike: impact,
  },
  ai: { prefer: [12, 28], burst: 1.4, rest: 0.8 },
  unlock: { how: 'Steal four titans in a row without touching the ground.', when: (career) => career.bestChain >= 4 },
});

/** Over their heads to where you are looking, dropping a string of bombs on the way. */
function hop(u: Use): void {
  const { do: act, find, body } = u, to = landing(find, body, u.aim, HOP.range), way = flat(u.aim), mine = sameDriver(body);
  const seconds = leap(u, {
    ...HOP, toward: to, land: () => to,
    end() { blast(u, body.pos, 7, 130, 22, { proc: 0.8, push: 14 }); },
  });
  act.pose('leap', seconds);
  for (let n = 0; n < HOP.bombs; n++) {
    act.after(0.25 + n * 0.11, () => {
      if (!mine()) return;
      act.shoot(body.pos, add(vec(0, -1, 0), way, 0.5), { speed: 12, gravity: GRAVITY, seconds: 3, radius: 0.5, land: (_, at) => blast(u, at, 4.5, 90, 14, { proc: 0.4, push: 9 }) });
    });
  }
}

/** The meteor lands. The ground breaks up in a ring round it, and the crater burns. */
function impact(u: UltUse): void {
  const { do: act, find, at } = u, turned = u.index * 0.4;
  blast(u, at, u.radius, 520, 65, { push: 20 });
  for (let n = 0; n < 12; n++) {
    const angle = turned + (n * Math.PI) / 6, far = u.radius * (n % 2 ? 1.1 : 0.7), spot = add(at, vec(Math.cos(angle) * far, 0.5, Math.sin(angle) * far));
    act.after(n % 2 ? 0.45 : 0.2, () => blast(u, spot, u.radius * 0.25, 120, 18, { push: 12 }));
  }
  act.zone(at, {
    radius: u.radius * 0.5, seconds: 6,
    inside(them) {
      for (const t of them) act.hit(t, t.size === 'pilot' ? 4 : 16, { proc: 0 });
      ignite({ do: act, find }, them);
    },
  });
}
