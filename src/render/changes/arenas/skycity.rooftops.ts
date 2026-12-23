import * as THREE from 'three';
import type { Pose } from '../../../game/core/types';
import { createSeededRandom } from '../../../game/random';
import { newPose, poseOf } from '../../../game/sprint';
import * as ship from '../../kits/skycity/airship';
import type { Pen } from '../../kits/pen';
import { clamp01, smooth } from '../../part';
import { changeLook, flat } from '../look';

/** The bag: how long, how thick, and how far over the hull's back its middle is. */
const BAG = { long: 58, r: 7.4, up: 3.2 };
/** Where it ends up: torn off, on its nose in the gap behind the wreck, higher than all the signs. `seconds` after the crash it is there. */
const ENDS = { y: 20, z: -47, lean: 1.08, seconds: 1.2 };
/** Hoops of it that are left standing: where along the hull, how much of each, and how far it leans. */
const HOOPS = [{ x: -9.5, share: 0.64, lean: -0.2 }, { x: 0.5, share: 1, lean: 0.06 }, { x: 9.5, share: 0.5, lean: 0.28 }];
/** Seconds before it hits at which its back begins to break, and for how long it shudders after. */
const BREAKS = 0.35, SETTLES = 2;
const FIRE = 0xff7a1a, SOOT = 0x15151c, GOLD = 0xba8a3c;
const UP = { x: 0, y: 1, z: 0 }, X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
/** Extras, in the order they are made. */
const BAGS = 0, PROPS = 1, REST = 5;

const still = new THREE.Matrix4(), turn = new THREE.Euler(0, 0, 0, 'YXZ');
const matrixOf = ({ at, yaw, pitch, roll }: Pose, m: THREE.Matrix4): THREE.Matrix4 => m.makeRotationFromEuler(turn.set(pitch, yaw, roll)).setPosition(at.x, at.y, at.z);

export default changeLook({
  draw: { hull: ship.hull, nose: flat(ship.nose, 1), tail: flat(ship.tail, 1), platform: ship.engine, wallrun: ship.fin },
  extras: () => [
    { key: 'bag', at: still, draw: (pen: Pen) => ship.bag(pen, BAG.long, BAG.r) },
    ...[0, 1, 2, 3].map(() => ({ key: 'propeller', at: still, draw: ship.propeller })),
    ...HOOPS.map((h, i) => ({ key: `hoop${i}`, at: still, draw: (pen: Pen) => ship.hoop(pen, 9.2, 9.6 - i, h.share, createSeededRandom(17 + i)) })),
    ...[1, 2].map((i) => ({ key: `furrow${i}`, at: still, draw: (pen: Pen) => ship.furrow(pen, 8, createSeededRandom(i)) })),
  ],
  beats({ change, pieces, extras, fx, quake }) {
    const all = change.pieces, find = (id: string): number => all.findIndex((q) => q.def.id === id), body = all[find('hull')], { size, to, seconds } = body.def, deck = to.at.y + size.y;
    const pose = newPose(), at = new THREE.Matrix4(), m = new THREE.Matrix4(), n = new THREE.Matrix4(), p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), one = new THREE.Vector3(), q = new THREE.Quaternion(), r = new THREE.Quaternion();
    // The fins sweep back from whichever end is the nose.
    const s = Math.sign(all[find('nose')].def.to.at.x), swept = (look: string, k: THREE.Matrix4): THREE.Matrix4 => (look === 'wallrun' && s > 0 ? k.multiply(m.makeRotationY(Math.PI)) : k);
    const home = matrixOf(body.def.from, new THREE.Matrix4()).invert(), parts = all.map(({ def }) => ({ whole: swept(def.look, home.clone().multiply(matrixOf(def.from, m))), rests: swept(def.look, matrixOf(def.to, new THREE.Matrix4())) }));
    const engines = ['engine.south', 'engine.north'].map(find), random = createSeededRandom(5);
    HOOPS.forEach((h, i) => extras.put(REST + i, m.makeRotationZ(-h.lean).setPosition(h.x, deck - 0.8, to.at.z)));
    [1, -1].forEach((k, i) => extras.put(REST + HOOPS.length + i, m.makeRotationY((-k * Math.PI) / 2).setPosition(k * 26.8, 0, to.at.z)));
    const whole = (on: boolean): void => { for (let i = 0; i < REST + HOOPS.length + 2; i++) extras.show(i, i < REST ? on : !on); };
    whole(true);
    const balloon = new THREE.Matrix4(), loose = new THREE.Vector3(), way = new THREE.Quaternion(), rest = new THREE.Vector3(0, ENDS.y, ENDS.z), lies = new THREE.Quaternion().setFromAxisAngle(Z, -s * ENDS.lean);
    let hit = false, blown = 0, puffAt = 0, spin = 0;

    /** Where on the ship an engine is, at its top. */
    const engine = (i: number): THREE.Vector3 => p.setFromMatrixPosition(parts[engines[i]].whole).setY(p.y + 1.5).applyMatrix4(at);
    /** One ship, not nine boxes: it rides the air, lists as it burns, and comes down nose first. */
    const fly = (time: number, now: number, ill: number, falls: number): void => {
      const back = 1 - smooth(clamp01(falls * 1.12 - 0.12)), roll = (0.015 * Math.sin(time * 0.7) + 0.2 * ill + 0.02 * ill * Math.sin(time * 9)) * back, tip = -s * (0.13 * ill + 0.1 * Math.sin(falls * Math.PI)) * back;
      matrixOf(poseOf(body, now, pose), at);
      at.multiply(m.makeTranslation(0, size.y / 2 + (0.35 * Math.sin(time * 0.9) - 1.6 * ill) * back, 0)).multiply(m.makeRotationFromQuaternion(q.setFromAxisAngle(Z, tip).multiply(r.setFromAxisAngle(X, roll)))).multiply(m.makeTranslation(0, -size.y / 2, 0));
      const breaks = smooth(clamp01(1 - ((1 - falls) * seconds) / BREAKS));
      for (let i = 0; i < all.length; i++) {
        m.multiplyMatrices(at, parts[i].whole);
        if (breaks > 0) { m.decompose(a, q, one); parts[i].rests.decompose(b, r, one); m.compose(a.lerp(b, breaks), q.slerp(r, breaks), one); }
        pieces.put(i, m);
      }
      extras.put(BAGS, balloon.multiplyMatrices(at, m.makeTranslation(0, size.y + BAG.up, 0)));
      for (let i = 0; i < 4; i++) {
        const g = engines[i >> 1], { x, y } = all[g].def.size;
        extras.put(PROPS + i, n.multiplyMatrices(at, parts[g].whole).multiply(m.makeRotationX(spin * (i % 2 ? 1 : -1)).setPosition((i % 2 ? 1 : -1) * (x / 2 + 0.8), y * 0.48, 0)));
      }
    };
    /** Balls of fire, and the bag tears off. */
    const crash = (): void => {
      hit = true;
      whole(false);
      extras.show(BAGS, true);
      balloon.decompose(loose, way, one);
      // No wider than the hull: a mark on the ground does not bend over an edge.
      fx.scorch(p.set(0, deck, to.at.z), 3.4);
      for (let i = -1; i <= 1; i++) { p.set(i * 13, deck + 8, to.at.z); fx.explosion(p, i ? 6 : 8, FIRE, deck); fx.debris(p, UP, 9, 0.5, 13, 0, GOLD); }
      for (const k of [-1, 1]) { p.set(k * 26, 0.4, to.at.z); fx.debris(p, a.set(k * 0.7, 0.8, 0), 12, 0.4, 12, 0); fx.sparks(p, a.set(k, 0.6, 0), 16, 0xffc93a, 16); }
      fx.flash(p.set(0, deck + 3, to.at.z), FIRE, 160, 60, 0.7);
      quake(p, 1, 140);
    };
    return {
      sync(f, warned, moved) {
        const ill = warned < 0 ? 0 : smooth(clamp01(warned / 2.4)), falls = clamp01(moved / seconds), puff = warned >= 0 && f.time >= puffAt;
        if (puff) puffAt = f.time + (hit ? 0.13 : 0.07);
        if (falls < 1) {
          spin += f.gameDt * (18 - 12 * ill);
          fly(f.time, f.w.tick + f.alpha, ill, falls);
          // Its engines blow one after the other, and from then on it burns.
          if (blown < 2 && warned > 0.25 + blown * 1.1) { fx.explosion(engine(blown), 4.5, FIRE, -50); quake(p, 0.6, 120); blown++; }
          if (!puff) return;
          for (let i = 0; i < blown; i++) { fx.smoke(engine(i), 2.2, 1, 2.6, SOOT); fx.smoke(p, 1.3, 1, 0.5, FIRE); }
          if (moved > 0) { fx.smoke(p.set((random() - 0.5) * 40, 17, 0).applyMatrix4(at), 3.4, 1, 2.2, SOOT); fx.smoke(p.set((random() - 0.5) * 40, 14, 5).applyMatrix4(at), 2, 1, 0.5, FIRE); }
          return;
        }
        if (!hit) crash();
        const since = moved - seconds;
        if (since < SETTLES) for (let i = 0; i < all.length; i++) pieces.put(i, n.copy(parts[i].rests).premultiply(m.makeTranslation(0, 0.3 * Math.abs(Math.sin(since * 9)) * Math.exp(-5 * since), 0)));
        // The bag rolls off the far side and stays standing on its nose, where everybody can see what came down here.
        const over = clamp01(since / ENDS.seconds), k = over * over * (3 - 2 * over);
        extras.put(BAGS, m.compose(a.lerpVectors(loose, rest, k).setY(a.y + 5 * Math.sin(Math.PI * k) + 0.25 * Math.sin(f.time * 0.8) * over), q.slerpQuaternions(way, lies, k), one.set(1, 1, 1)));
        // A column of smoke off its far side, higher than all the signs, so that everybody finds it.
        if (puff) for (let i = 0; i < 2; i++) { const high = (i + random()) * 11; fx.smoke(p.set(-5 - high * 0.3, deck - 2 + high, to.at.z - 9), 2.2 + high * 0.2, 1, 3.4, SOOT); }
      },
    };
  },
});
