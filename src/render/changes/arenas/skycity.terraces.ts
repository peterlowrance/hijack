import * as THREE from 'three';
import { newPose, poseOf } from '../../../game/sprint';
import { createSeededRandom } from '../../../game/random';
import { flag, platform } from '../../kits/skycity/city';
import { drawer, sail } from '../../kits/skycity/stairs';
import { clamp01, smooth } from '../../part';
import { changeLook } from '../look';

/** Seconds after the siren at which the steps jerk loose, and how far out each jerk brings them. */
const JERKS = [0.9, 1.9], FAR = 0.45;
const UP = { x: 0, y: 1, z: 0 }, OUT = { x: -1, y: 0.35, z: 0 };

export default changeLook({
  draw: { platform: (pen, box) => (box.w > 10 ? drawer : platform)(pen, box), wallrun: sail },
  extras: () => [{ key: 'flag', at: new THREE.Matrix4(), draw: (pen) => flag(pen, { rnd: createSeededRandom(2) }) }],
  beats({ change, pieces, extras, fx, quake }) {
    const all = change.pieces, pose = newPose(), m = new THREE.Matrix4(), p = new THREE.Vector3(), random = createSeededRandom(4);
    const sails = all.flatMap((piece) => (piece.def.look === 'wallrun' ? [{ piece, up: false }] : [])), steps = all.flatMap((piece, i) => (piece.def.size.x > 10 ? [{ piece, i, home: false }] : [])), tower = all.find((q) => q.def.id === 'lookout');
    let jerks = 0, sparkAt = 0, steamAt = 0;
    /** Sparks and dirt out of the slot a step comes from, at a place along it. */
    const scrape = (s: (typeof steps)[number], t: number, big: number): void => {
      const { from, size } = s.piece.def;
      p.set(from.at.x - size.x / 2 - 0.2, from.at.y + size.y, from.at.z + (t - 0.5) * size.z);
      fx.sparks(p, OUT, 4 + big * 6, 0xffc93a, 9);
      fx.spray(p, OUT, 0.5 + big * 0.5, 1, 4);
    };
    extras.show(0, true);
    return {
      sync(f, warned, moved) {
        const now = f.w.tick + f.alpha;
        { const { at } = poseOf(tower, now, pose); extras.put(0, m.makeTranslation(at.x + 2, at.y + tower.def.size.y, at.z)); }
        if (warned < 0) return;
        while (jerks < JERKS.length && warned >= JERKS[jerks]) {
          jerks++;
          for (const s of steps) for (let i = 0; i < 6; i++) scrape(s, (i + 0.5) / 6, 1);
          quake(p, 0.5, 120);
        }
        // The signs come up through the clouds in a burst of steam, and lock.
        for (const { piece: q } of sails) if (moved >= q.def.wait && now < q.restsAt && f.time >= steamAt) {
          const { at } = q.def.to;
          fx.smoke(p.set(at.x + (random() - 0.5) * 15, at.y - 1 + random() * 5, at.z + (random() - 0.5) * 3), 2.6, 1, 1.8, 0xffffff);
        }
        if (f.time >= steamAt) steamAt = f.time + 0.05;
        for (const q of sails) if (!q.up && q.piece.restsAt !== null && now >= q.piece.restsAt) {
          q.up = true;
          const { at } = q.piece.def.to, high = q.piece.def.size.y;
          for (const k of [-6, 0, 6]) { fx.sparks(p.set(at.x + k, at.y + 0.3, at.z), UP, 14, 0xffc93a, 12); fx.sparks(p.setY(at.y + high), UP, 10, 0xfff4dc, 14); }
          quake(p, 0.8, 130);
        }
        let running = false;
        for (const s of steps) {
          const { def, restsAt } = s.piece, { at } = poseOf(s.piece, now, pose), k = moved < 0 ? 0 : clamp01(1 - (restsAt - now) / 60 / def.seconds);
          let loose = 0;
          for (let i = 0; i < jerks; i++) loose += FAR * smooth(clamp01((warned - JERKS[i]) / 0.12));
          if (k >= 1) { if (!s.home) { s.home = true; fx.dustWall(p.set(def.to.at.x - def.size.x / 2, def.to.at.y + 0.2, def.to.at.z), 2, 9, 1.2, 8, Math.PI / 2, 0.8); } continue; }
          if (k > 0) running = true;
          pieces.put(s.i, m.makeTranslation(at.x - loose * (1 - k), at.y + (k > 0 ? 0.03 * Math.sin(f.time * 60) : 0), at.z));
        }
        if (running && f.time >= sparkAt) { sparkAt = f.time + 0.04; scrape(steps[Math.floor(random() * steps.length)], random(), 0.5); }
      },
    };
  },
});
