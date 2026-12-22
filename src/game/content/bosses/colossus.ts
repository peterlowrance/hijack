import { boss, volume } from '../../core/define';
import { add, copy, forward, turn, vec } from '../../core/vec';
import type { HitVolume } from '../../core/types';

/** Shells in one barrage, and the golden angle that spreads them evenly round you. */
const SHELLS = 11, SPIRAL = 2.4;
const plate = (x: number): HitVolume => ({ part: 'shield', a: vec(x, 11.5, -8), b: vec(x, 11.5, 8), r: 3.6 });
/** The tower on its bridge: a wide foot and a narrow top. */
const TOWER: HitVolume[] = [{ part: 'shield', a: vec(0, 19.8, 0), b: vec(0, 20.8, 0), r: 3.2 }, { part: 'shield', a: vec(0, 23, 0.9), b: vec(0, 28.8, 1.5), r: 2 }];
const leg = (x: number, z: number): HitVolume => volume('legs', 0, 9, 1.3, { x, z });
const knee = (x: number, z: number): HitVolume => volume('legs', 4, 7.6, 1.8, { x, z, weak: true });
/** Out in the open only while it lies down, so these are where they are then. */
const battery = (x: number, z: number): HitVolume => volume('core', 7.1, 9.3, 1, { x, z, weak: true });

export default boss({
  name: 'The Colossus', biome: 'graveyard', hp: 21000, speed: 2.8, parts: 3,
  volumes: [
    // Nothing gets through the hull while it stands. The legs hold no plates.
    plate(-2.6), plate(2.6), ...TOWER,
    leg(8.5, -8), leg(-8.5, 8), leg(-8.5, -8), leg(8.5, 8),
    knee(8.5, -8), knee(-8.5, 8), knee(-8.5, -8), knee(8.5, 8),
    // Four batteries in the order they open, then the reactor: one opening in the bow, one on top of the bridge.
    battery(-3.6, -4), battery(3.6, -4), battery(-3.6, 4), battery(3.6, 8),
    volume('core', 2.6, 7, 2, { z: -11, weak: true }), volume('core', 9.8, 12, 1.1, { weak: true }),
    // The guns bolted to its flanks and bow, where they are while it stands.
    volume('arm', 10, 14, 1.4, { x: 6.6, z: -5, weak: true }), volume('arm', 10, 14, 1.4, { x: -6.6, z: 5, weak: true }),
    volume('arm', 11, 14, 1.3, { z: -12, weak: true }), volume('arm', 11, 14, 1.3, { z: 12, weak: true }),
  ],
  // Four autocannons sweeping together: two streams either side of you, two that close in.
  weapon: {
    trigger: 'auto', rate: 5, damage: 20, proc: 0.5,
    fire({ do: act, muzzle, aim, damage, proc }) {
      for (const yaw of [-0.09, -0.03, 0.03, 0.09]) {
        act.shoot(muzzle, turn(aim, yaw), { speed: 42, radius: 0.4, land(target, at) { if (target) act.hit(target, damage, { proc, at }); } });
      }
    },
  },
  ai: { range: [0, 90], warn: 0.7, cooldown: 4 },
  // A barrage on wherever you are standing. Every shell marks its spot first: keep running.
  ult: {
    radius: 90,
    windup: () => 1.2,
    strike(u) {
      const [target] = u.find.near(u.at, 200, 1);
      if (!target) return;
      for (let i = 0; i < SHELLS; i++) {
        u.do.after(i * 0.14, () => {
          // Aims where you are when it is fired, then a little further out each time.
          const at = add(copy(target.pos), forward(i * SPIRAL + u.index), i ? 1.5 + Math.sqrt(i) * 2.4 : 0);
          u.do.mark(at, 3.6, 0.95);
          u.do.after(0.95, () => u.do.burst(at, 3.6, 60, { push: 9 }));
        });
      }
    },
  },
  ultCooldown: 17,
  phases: [
    { below: 1, speed: 1, rest: 1.6 },
    { below: 0.66, speed: 1, rest: 1.1, reinforce: { grunt: 4, shield: 2 } },
    { below: 0.35, speed: 1, rest: 0.7, reinforce: { grunt: 4, rocket: 2 } },
  ],
});
