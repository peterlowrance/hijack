import * as THREE from 'three';
import { newPose, poseOf } from '../../../game/sprint';
import { createSeededRandom } from '../../../game/random';
import { arc, roots, slab } from '../../kits/skycity/halo';
import { breakables } from '../../kits/skycity/street';
import { platform } from '../../kits/skycity/city';
import type { Pen } from '../../kits/pen';
import { clamp01, smooth } from '../../part';
import { changeLook } from '../look';

/** The great ring over the island: how wide, how high, in how many pieces. It is what holds everything down, until it breaks. */
const RING = { r: 17, y: 23, parts: 4, turns: 0.22 };
/** Where each piece of it drifts: metres out, metres up, and how it tumbles. */
const DRIFT = [{ out: 9, up: 5, x: 0.5, z: 0.35 }, { out: 6, up: -1, x: -0.35, z: -0.3 }, { out: 11, up: 8, x: 0.3, z: -0.6 }, { out: 7, up: 1.5, x: -0.6, z: 0.4 }];
/** What floats up off the streets, all round the outside: what it is, its size, how far out and how high it ends. */
const FLOATS = [
  { look: 'car', size: [4.4, 1.5, 2], at: 0.4, out: 60, high: 9 }, { look: 'truck', size: [7, 3.2, 2.6], at: 1.3, out: 66, high: 15 }, { look: 'planter', size: [3.4, 1.2, 0.8], at: 2, out: 58, high: 6 },
  { look: 'car', size: [4.4, 1.5, 2], at: 2.7, out: 62, high: 13 }, { look: 'cooler', size: [4, 2.4, 3], at: 3.5, out: 59, high: 8 }, { look: 'truck', size: [7, 3.2, 2.6], at: 4.3, out: 68, high: 12 },
  { look: 'car', size: [4.4, 1.5, 2], at: 5, out: 60, high: 16 }, { look: 'cooler', size: [4, 2.4, 3], at: 5.8, out: 63, high: 7 },
] as const;
const GLOW = 0xfff4dc, UP = { x: 0, y: 1, z: 0 };
const still = new THREE.Matrix4();

export default changeLook({
  // Nothing floats before things stop weighing much.
  hidden: ['high.1', 'high.-1'],
  draw: { platform: (pen, box) => (box.h > 3 ? platform : slab)(pen, box) },
  extras: () => [
    ...Array.from({ length: RING.parts }, (_, i) => ({ key: `arc${i}`, at: still, draw: (pen: Pen) => arc(pen, RING.r, (Math.PI * 2) / RING.parts - 0.03, createSeededRandom(30 + i)) })),
    { key: 'roots', at: still, draw: (pen: Pen) => roots(pen, 5.6, createSeededRandom(9)) },
    ...FLOATS.map(({ look, size: [w, h, d] }) => ({ key: look, at: still, draw: (pen: Pen) => breakables[look].draw(pen, { w, h, d, rnd: createSeededRandom(12), atlas: pen.atlas, occupied: () => false }) })),
  ],
  beats({ change, pieces, extras, fx, quake }) {
    const all = change.pieces, heart = all.findIndex((q) => q.def.id === 'heart'), slabs = all.flatMap((piece, i) => (i === heart ? [] : [{ piece, i, tip: i % 2 ? 0.5 : -0.4, roll: i % 3 ? -0.35 : 0.45 }]));
    const pose = newPose(), m = new THREE.Matrix4(), n = new THREE.Matrix4(), e = new THREE.Euler(), p = new THREE.Vector3(), random = createSeededRandom(6), ROOTS = RING.parts, FLOAT = ROOTS + 1, quarter = (Math.PI * 2) / RING.parts;
    let turn = 0, sparkAt = 0, broken = false, shown = false;
    for (let i = 0; i < RING.parts; i++) extras.show(i, true);

    /** Where two pieces of the ring meet. */
    const joint = (i: number): THREE.Vector3 => { const a = turn + (i + 0.5) * quarter; return p.set(Math.cos(a) * RING.r, RING.y, -Math.sin(a) * RING.r); };
    const ring = (time: number, ill: number, moved: number): void => {
      const gone = moved <= 0 ? 0 : 1 - Math.exp(-1.5 * moved), slow = Math.max(0, moved) * 0.05;
      for (let i = 0; i < RING.parts; i++) {
        const d = DRIFT[i], a = turn + i * quarter, bob = 0.5 * Math.sin(time * 0.5 + i * 2) * gone;
        // About its own middle once it is loose.
        n.makeTranslation(RING.r + d.out * gone, d.up * gone + bob, 0).multiply(m.makeRotationFromEuler(e.set((d.x + Math.sign(d.x) * slow) * gone, 0, d.z * gone))).multiply(m.makeTranslation(-RING.r, 0, 0));
        n.premultiply(m.makeRotationY(a));
        // Until then it swings like a coin about to fall.
        n.premultiply(m.makeRotationFromEuler(e.set(0.03 * Math.sin(time * 0.6) + 0.17 * ill * Math.sin(time * 5.2), 0, 0.17 * ill * Math.cos(time * 5.2))));
        n.premultiply(m.makeTranslation(0, RING.y - 1.2 * ill * (1 - gone), 0));
        extras.put(i, n);
      }
    };
    return {
      sync(f, warned, moved) {
        const now = f.w.tick + f.alpha, ill = warned < 0 ? 0 : smooth(clamp01(warned / 2.6));
        if (!broken) turn += f.gameDt * RING.turns * (1 + 7 * ill);
        ring(f.time, broken ? 0 : ill, moved);
        if (warned >= 0 && !broken && f.time >= sparkAt) { sparkAt = f.time + 0.16 - 0.1 * ill; fx.sparks(joint(Math.floor(random() * 4)), { x: 0, y: -1, z: 0 }, 10, GLOW, 12); }
        if (moved < 0) return;
        if (!broken) {
          broken = true;
          for (let i = 0; i < 4; i++) { fx.explosion(joint(i), 3.6, GLOW, -60); fx.debris(p, UP, 8, 0.4, 8, -60); }
          // It goes through the whole place, and from then on nothing weighs much.
          for (const [y, r, t] of [[RING.y, 46, 0.8], [5.1, 30, 0.7], [0.15, 75, 1.3]]) fx.shockwave(p.set(0, y, 0), r, GLOW, t);
          fx.flash(p.set(0, RING.y - 4, 0), GLOW, 160, 70, 0.6);
          quake(p, 0.9, 160);
        }
        if (!shown) { shown = true; for (let i = ROOTS; i < FLOAT + FLOATS.length; i++) extras.show(i, true); }
        const { at } = poseOf(all[heart], now, pose);
        extras.put(ROOTS, m.makeTranslation(at.x, at.y + 0.05, at.z));
        for (const s of slabs) {
          const { def, movesAt, restsAt } = s.piece;
          if (now > restsAt + 5) continue;
          // Tumbling, until it finds its level.
          const k = 1 - smooth(clamp01((now - movesAt) / (restsAt - movesAt) * 1.08)), o = poseOf(s.piece, now, pose).at;
          pieces.put(s.i, n.makeRotationFromEuler(e.set(s.tip * k, 0, s.roll * k)).setPosition(o.x, o.y + def.size.y, o.z).multiply(m.makeTranslation(0, -def.size.y, 0)));
        }
        const up = 1 - Math.exp(-0.5 * moved);
        for (let i = 0; i < FLOATS.length; i++) {
          const q = FLOATS[i], a = q.at + moved * 0.004, t = f.time * 0.12 + i;
          extras.put(FLOAT + i, n.makeRotationFromEuler(e.set(0.5 * Math.sin(t), q.at * 2 + t * 0.6, 0.45 * Math.cos(t * 0.8))).setPosition(Math.cos(a) * q.out, -14 + (14 + q.high) * up + 0.6 * Math.sin(f.time * 0.4 + i), Math.sin(a) * q.out));
        }
      },
    };
  },
});
