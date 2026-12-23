import * as THREE from 'three';
import { newPose, poseOf } from '../../../game/sprint';
import { createSeededRandom } from '../../../game/random';
import { bank, bollard, gantry, pylon, PYLON, stay } from '../../kits/skycity/road';
import type { Pen } from '../../kits/pen';
import { clamp01, smooth } from '../../part';
import { changeLook } from '../look';

/** Height of the clouds the road falls into, and seconds after which there is nothing left to see of it. */
const CLOUDS = -47, GONE = 7;
/** Where the road ends afterwards, as the content file has it before it is turned round: posts with lights come up along these lines. */
const RIMS = [{ x: -14.4, z: [-4.2, -1.8, 0.6, 3, 5.4, 7.8, 10.2, 12.4] }, { x: 7.4, z: [6, 8.2, 10.4, 12.4] }];
/** The pylon the road hangs from: beside the part that goes, too far out for anybody to reach. It is what everybody sees fall, even from the far end of the road. */
const STANDS = { x: -3.5, z: 25 }, STAYS = [-11, 10, -6, 5, 0];
/** Seconds after the siren at which the first rope snaps, and between two of them. How long it takes to go over, and how far. */
const SNAPS = 0.5, EACH = 0.6, FALLS = 3, OVER = 1.75;
const SOOT = 0x15151c, FIRE = 0xff7a1a;
const DOWN = { x: 0, y: -1, z: 0 }, UP = { x: 0, y: 1, z: 0 };

export default changeLook({
  draw: { 'bank.north': bank(-1), 'bank.south': bank(1), walkway: gantry },
  // A crack is a flat mark, and this is a narrow slope: `beats` does the rest.
  lands: { sign: 'quiet' },
  extras: () => [
    ...RIMS.flatMap(({ z }) => z.map(() => ({ key: 'bollard', at: new THREE.Matrix4(), draw: bollard }))),
    { key: 'pylon', at: new THREE.Matrix4(), draw: pylon },
    ...STAYS.map((x) => ({ key: `stay${x}`, at: new THREE.Matrix4(), draw: (pen: Pen) => stay(x, STANDS.z - 12.9)(pen) })),
  ],
  beats({ change, arena, goes, pieces, extras, fx, quake }) {
    const all = change.pieces, pose = newPose(), m = new THREE.Matrix4(), n = new THREE.Matrix4(), p = new THREE.Vector3(), e = new THREE.Euler(0, 0, 0, 'YXZ'), random = createSeededRandom(8);
    const drops = all.flatMap((piece, i) => (piece.def.id.startsWith('drop') ? [{ piece, i, tip: (random() < 0.5 ? -1 : 1) * (0.5 + random() * 0.5), roll: (random() - 0.5) * 1.1, splashed: false }] : []));
    const s = all.some((q) => q.def.id === 'bank.north') ? 1 : -1, posts = RIMS.flatMap(({ x, z }) => z.map((k) => ({ x: x * s, z: k * s }))), sign = all.findIndex((q) => q.def.id === 'sign'), { at: over, yaw } = all[sign].def.from;
    const sags = change.plan.goes.flatMap((g, i) => (arena.plan.looks[g.solid] === 'floor' ? [{ i, at: arena.placeOf(g.solid) }] : []));
    const { to, size: long } = all[sign].def;
    let snaps = 0, puffAt = 0, blown = false, standing = true, crumbAt = 0, mistAt = 0, snapped = false, down = false;
    const PILLAR = posts.length, foot = new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI).setPosition(STANDS.x * s, 0, STANDS.z * s), top = new THREE.Vector3();
    for (let i = 0; i <= STAYS.length; i++) { extras.show(PILLAR + i, true); extras.put(PILLAR + i, foot); }
    /** One rope after the other snaps, it leans a little further each time, and then it goes over, away from the road. */
    const topple = (time: number, warned: number, moved: number): void => {
      if (!standing || warned < 0) return;
      const jerk = clamp01((warned - SNAPS - (snaps - 1) * EACH) / 0.25), leans = snaps ? 0.035 * (snaps - 1 + smooth(jerk)) : 0, k = clamp01(moved / FALLS);
      n.makeRotationX(leans + 0.004 * snaps * Math.sin(time * 13) * (1 - k) + (OVER - leans) * k * k).setPosition(0, -12 * k * k - 60 * Math.max(0, k - 0.45) ** 2, 0).premultiply(foot);
      top.set(0, PYLON.high, 0).applyMatrix4(n);
      while (snaps < STAYS.length && warned >= SNAPS + snaps * EACH) {
        extras.show(PILLAR + 1 + snaps, false);
        fx.sparks(top, UP, 22, 0xffc93a, 18);
        fx.explosion(p.copy(top).setY(top.y - 2), 4.5, FIRE, -60);
        fx.sparks(p.set((STANDS.x + STAYS[snaps]) * s, 0.4, 12.9 * s), UP, 14, 0xffc93a, 14);
        quake(p, 0.4, 120);
        snaps++;
      }
      for (let i = 0; i <= STAYS.length; i++) extras.put(PILLAR + i, n);
      if (moved >= 0 && !blown) {
        blown = true;
        for (const [y, z, r] of [[2, -5, 9], [4, 6, 10], [18, 0, 8]]) fx.explosion(p.set(STANDS.x * s, y, (STANDS.z + z) * s), r, FIRE, -60);
        fx.debris(p, UP, 14, 0.8, 18, -60);
        fx.flash(p, FIRE, 160, 70, 0.6);
      }
      if (time >= puffAt && blown) for (let i = 0; i < 3; i++) fx.smoke(p.set((random() - 0.5) * 5, PYLON.high * random(), 0).applyMatrix4(n), 4, 1, 2.8, SOOT);
      if (k >= 1) { standing = false; for (let i = 0; i <= STAYS.length; i++) extras.show(PILLAR + i, false); }
    };
    return {
      sync(f, warned, moved) {
        const now = f.w.tick + f.alpha;
        topple(f.time, warned, moved);
        // Smoke stands over the gap for the rest of the fight, higher than all the signs, and beside the road, so that nobody has to look through it.
        if (blown && f.time >= puffAt) { puffAt = f.time + 0.1; const high = random() ** 1.4 * 38; fx.smoke(p.set((STANDS.x - high * 0.2) * s, high - 6, STANDS.z * s), 3.2 + high * 0.13, 1, 3.6, SOOT); }
        // Grit blows up through the cracks, more and more, and the sign over it all begins to swing.
        if (warned >= 0 && moved < 1 && f.time >= crumbAt) {
          crumbAt = f.time + 0.05;
          const { def } = drops[Math.floor(random() * drops.length)].piece, { x, z } = def.from.at;
          fx.spray(p.set(x + (random() - 0.5) * def.size.x, -2.2, z + (random() - 0.5) * def.size.z), DOWN, 0.9, 2, 3);
          fx.spray(p.setY(0.1), UP, 0.7 + 0.5 * clamp01(warned / 3), 2, 5 + 2 * clamp01(warned / 3), 0.12);
          if (random() < 0.25) fx.sparks(p.set(0, 8.4, random() < 0.5 ? 11.4 : -11.4), DOWN, 10, 0xffc93a, 8);
        }
        if (warned >= 0 && moved < 0) for (let i = 0; i < sags.length; i++) { const k = clamp01(warned / 3), a = f.time * 23 + i * 1.7; goes.put(sags[i].i, n.copy(sags[i].at).multiply(m.makeRotationFromEuler(e.set(0.012 * k * Math.sin(i * 2 + 1), 0, 0.012 * k * Math.cos(i * 3))).setPosition(0, k * (0.03 * Math.sin(a) - 0.1), 0))); }
        if (warned >= 0 && moved < 0.3) { const k = clamp01(warned / 3); pieces.put(sign, m.makeRotationFromEuler(e.set(0.02 * k * Math.sin(f.time * 7), yaw, 0.09 * k * Math.sin(f.time * 4.2))).setPosition(over.x + 0.4 * k * Math.sin(f.time * 4.2), over.y - 0.35 * k, over.z)); }
        if (moved < 0) return;
        if (!down && now >= all[sign].restsAt) {
          down = true;
          for (const k of [-1, 1]) { p.set(0, 0, k * long.z * 0.46).applyMatrix4(m.makeRotationFromEuler(e.set(to.pitch, to.yaw, 0)).setPosition(to.at.x, to.at.y, to.at.z)); fx.dust(p, 1.8, 8); fx.sparks(p, UP, 14, 0xffc93a, 13); }
          quake(p, 0.7, 80);
        }
        if (moved < 2) for (let i = 0; i < posts.length; i++) { extras.show(i, moved > 0.9); extras.put(i, m.makeTranslation(posts[i].x, -0.95 * (1 - clamp01((moved - 0.9 - i * 0.05) / 0.25)), posts[i].z)); }
        // Cloud comes up in the hole, and stays below the edge.
        if (moved > 1.5 && f.time >= mistAt) { mistAt = f.time + 0.22; fx.smoke(p.set((-3.5 + (random() - 0.5) * 17) * s, -7, (7 + (random() - 0.5) * 10) * s), 2.6, 1, 2.2, 0xffffff); }
        if (moved > GONE) return;
        if (!snapped) { snapped = true; for (const d of drops) { const { x, z } = d.piece.def.from.at; fx.dustWall(p.set(x, 0.1, z), 3, 9, 1.6, 10); fx.debris(p, UP, 10, 0.35, 9, -60); } quake(p, 0.9, 120); }
        for (const d of drops) {
          const { def, movesAt } = d.piece, k = clamp01((now - movesAt) / 60 / def.seconds);
          if (k <= 0) continue;
          const { at } = poseOf(d.piece, now, pose), h = def.size.y / 2;
          // Slabs of road turn over as they fall, all the way into the clouds.
          m.makeRotationFromEuler(e.set(d.tip * k * k, 0, d.roll * k * k)).setPosition(at.x, at.y + h - 24 * k * k * k, at.z).multiply(n.makeTranslation(0, -h, 0));
          pieces.put(d.i, m);
          if (k > 0.86 && !d.splashed) { d.splashed = true; fx.dustWall(p.set(at.x, CLOUDS, at.z), 4, 22, 7, 12); fx.spray(p, UP, 5, 6, 16); }
        }
      },
    };
  },
});
